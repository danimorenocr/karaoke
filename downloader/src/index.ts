import { Container, getContainer } from '@cloudflare/containers';

interface Env {
  BUCKET: R2Bucket;
  DOWNLOADER: DurableObjectNamespace<Downloader>;
  API_KEY: string;
  TTL_HOURS?: string;
  YT_COOKIES?: string;
  YTDLP_PROXY?: string;
}

const VIDEO_ID = /^[\w-]{11}$/;
const keyOf = (videoId: string) => `videos/${videoId}.mp4`;

/** Contenedor (yt-dlp + ffmpeg). Una instancia por video; se apaga solo cuando nadie la usa. */
export class Downloader extends Container<Env> {
  defaultPort = 8080;
  sleepAfter = '3m';
  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env);
    this.envVars = { YT_COOKIES: env.YT_COOKIES ?? '', YTDLP_PROXY: env.YTDLP_PROXY ?? '' };
  }
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'range',
  'access-control-expose-headers': 'content-range, content-length, accept-ranges',
};

function authorized(req: Request, env: Env) {
  const got = req.headers.get('authorization') ?? '';
  const want = `Bearer ${env.API_KEY}`;
  if (!env.API_KEY || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/** Video de R2 con soporte de Range (adelantar / retomar a mitad de cancion). Publico: solo se puede leer. */
async function serveVideo(req: Request, env: Env, videoId: string) {
  const hasRange = req.headers.has('range');
  if (req.method === 'HEAD') {
    const h = await env.BUCKET.head(keyOf(videoId));
    if (!h) return new Response(null, { status: 404, headers: CORS });
    return new Response(null, { headers: { ...CORS, 'content-type': 'video/mp4', 'content-length': String(h.size), 'accept-ranges': 'bytes' } });
  }
  const obj = await env.BUCKET.get(keyOf(videoId), hasRange ? { range: req.headers } : undefined);
  if (!obj) return new Response('no encontrado', { status: 404, headers: CORS });
  const headers = new Headers({ ...CORS, 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=3600', etag: obj.httpEtag });
  if (hasRange && obj.range && 'offset' in obj.range) {
    const { offset, length } = obj.range as { offset: number; length: number };
    const len = length ?? obj.size - offset;
    headers.set('content-range', `bytes ${offset}-${offset + len - 1}/${obj.size}`);
    headers.set('content-length', String(len));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set('content-length', String(obj.size));
  return new Response(obj.body, { headers });
}

/** Pasa el mp4 del contenedor a R2 (el contenedor no tiene credenciales de R2: el Worker lo hace con su binding). */
async function moveToR2(env: Env, videoId: string) {
  const box = getContainer(env.DOWNLOADER, videoId);
  const res = await box.fetch('http://c/file');
  const len = Number(res.headers.get('content-length'));
  if (!res.ok || !res.body || !len) throw new Error('el contenedor no entrego el archivo');
  const { readable, writable } = new FixedLengthStream(len);
  const pipe = res.body.pipeTo(writable);
  await env.BUCKET.put(keyOf(videoId), readable, { httpMetadata: { contentType: 'video/mp4' } });
  await pipe;
  await box.fetch('http://c/file', { method: 'DELETE' }).catch(() => {});
}

/**
 * POST /jobs        {videoId}  -> empieza la descarga (o dice "ready" si ya esta en R2)
 * GET  /jobs/:id               -> { status: running|ready|failed, percent, reason }
 * GET  /v/:id.mp4              -> el video (publico, con Range)
 * Las dos primeras exigen `Authorization: Bearer <API_KEY>`.
 */
async function handle(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (url.pathname === '/' || url.pathname === '/health') return json({ ok: true, service: 'karaoke-downloader' });

  const v = /^\/v\/([\w-]{11})\.mp4$/.exec(url.pathname);
  if (v && (req.method === 'GET' || req.method === 'HEAD')) return serveVideo(req, env, v[1]);

  if (!authorized(req, env)) return json({ error: 'no autorizado' }, 401);

  if (url.pathname === '/jobs' && req.method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as { videoId?: unknown };
    const videoId = body.videoId;
    if (typeof videoId !== 'string' || !VIDEO_ID.test(videoId)) return json({ error: 'videoId invalido' }, 400);
    if (await env.BUCKET.head(keyOf(videoId))) return json({ status: 'ready', percent: 100 });
    const r = await getContainer(env.DOWNLOADER, videoId).fetch('http://c/start', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ videoId }),
    });
    if (!r.ok && r.status !== 202) return json({ status: 'failed', reason: `contenedor respondio ${r.status}` }, 502);
    return json({ status: 'running', percent: 0 }, 202);
  }

  const j = /^\/jobs\/([\w-]{11})$/.exec(url.pathname);
  if (j && req.method === 'GET') {
    const videoId = j[1];
    if (await env.BUCKET.head(keyOf(videoId))) return json({ status: 'ready', percent: 100 });
    const r = await getContainer(env.DOWNLOADER, videoId).fetch('http://c/status');
    const st = (await r.json().catch(() => ({}))) as { videoId?: string; status?: string; percent?: number; reason?: string };
    if (st.videoId !== videoId) return json({ status: 'failed', reason: 'el contenedor se reinicio y perdio la descarga' });
    if (st.status === 'running') return json({ status: 'running', percent: st.percent ?? 0 });
    if (st.status === 'error') return json({ status: 'failed', reason: st.reason ?? 'fallo la descarga' });
    if (st.status === 'done') {
      try {
        await moveToR2(env, videoId);
        return json({ status: 'ready', percent: 100 });
      } catch (e) {
        return json({ status: 'failed', reason: `no se pudo guardar en R2: ${(e as Error).message}` });
      }
    }
    return json({ status: 'failed', reason: 'descarga desconocida' });
  }
  return json({ error: 'no encontrado' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await handle(req, env);
    } catch (e) {
      return json({ error: (e as Error).message }, 500);
    }
  },

  /** Cron horario: borra de R2 lo subido hace mas de TTL_HOURS (24 por defecto). */
  async scheduled(_event: ScheduledController, env: Env) {
    const maxAge = (Number(env.TTL_HOURS) || 24) * 3600_000;
    let cursor: string | undefined;
    do {
      const page = await env.BUCKET.list({ prefix: 'videos/', cursor });
      const old = page.objects.filter((o) => Date.now() - o.uploaded.getTime() > maxAge).map((o) => o.key);
      if (old.length) await env.BUCKET.delete(old);
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  },
};
