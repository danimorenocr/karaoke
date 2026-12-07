// Servicio de descargas (Railway): baja con yt-dlp los videos que YouTube no deja incrustar, los guarda en R2 y se borran a los 7 dias.
//   POST /jobs {videoId}  -> empieza (idempotente)                        (Authorization: Bearer API_KEY)
//   GET  /jobs/:id        -> { status: running|ready|failed, percent }    (Authorization: Bearer API_KEY)
//   GET  /v/:id.mp4       -> 302 a una URL firmada de R2 (publico)
//   GET  /health
import { DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const need = (name) => {
  const v = (process.env[name] ?? '').trim();
  if (!v) { console.error(`Falta la variable ${name}`); process.exit(1); }
  return v;
};
const API_KEY = need('API_KEY');
const BUCKET = need('R2_BUCKET');
const s3 = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT || `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: need('R2_ACCESS_KEY_ID'), secretAccessKey: need('R2_SECRET_ACCESS_KEY') },
  forcePathStyle: true,
});

const TTL_MS = (Number(process.env.TTL_HOURS) || 168) * 3600_000; // 168 h = 7 dias
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT) || 2;
const MAX_QUEUE = 30;
const VIDEO_ID = /^[\w-]{11}$/;
const keyOf = (videoId) => `videos/${videoId}.mp4`;
const DIR = path.join(os.tmpdir(), 'karaoke-dl');
const COOKIES = path.join(DIR, 'cookies.txt');
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
// Cookies de una cuenta de YouTube (cookies.txt). En base64 se conservan los tabuladores al pegarlo en un panel web
const cookies = process.env.YT_COOKIES_B64
  ? Buffer.from(process.env.YT_COOKIES_B64.trim(), 'base64').toString('utf8')
  : (process.env.YT_COOKIES ?? '').replace(/\\n/g, '\n');
// 7 campos separados por tabuladores = una cookie en formato Netscape
const cookieCount = cookies.split(/\r?\n/).filter((l) => l.split('\t').length === 7).length;
if (cookieCount) fs.writeFileSync(COOKIES, cookies.startsWith('# ') ? cookies : `# Netscape HTTP Cookie File\n${cookies}`);
console.log(`Cookies de YouTube: ${cookieCount ? `${cookieCount} cargadas` : cookies ? 'formato invalido, se ignoran' : 'no configuradas'}`);

/** Entorno minimo para yt-dlp (y deno/ffmpeg, que lanza el): sin secretos del servicio. */
const CHILD_ENV = Object.fromEntries(
  ['PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'DENO_DIR', 'XDG_CACHE_HOME', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy']
    .filter((k) => process.env[k])
    .map((k) => [k, process.env[k]]),
);
CHILD_ENV.PYTHONIOENCODING = 'utf-8';
CHILD_ENV.HOME ??= os.tmpdir();

/** Trabajos en curso, en espera o fallados (los terminados se leen de R2). */
const jobs = new Map(); // videoId -> { status: 'queued'|'running'|'failed', percent, reason }
const queue = [];
let active = 0;

async function inR2(videoId) {
  try {
    const h = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: keyOf(videoId) }));
    return Date.now() - h.LastModified.getTime() < TTL_MS;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404) return false;
    throw e;
  }
}

function run(args, { onLine, timeout = 9 * 60_000 } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    // yt-dlp no recibe las claves de R2 ni API_KEY: solo lo que necesita para correr
    const p = spawn('yt-dlp', args, { env: CHILD_ENV });
    const t = setTimeout(() => p.kill('SIGKILL'), timeout);
    const feed = (store) => {
      let buf = '';
      return (d) => {
        d = String(d);
        store(d);
        if (!onLine) return;
        buf += d;
        const parts = buf.split(/\r?\n|\r/);
        buf = parts.pop();
        parts.forEach(onLine);
      };
    };
    p.stdout.on('data', feed((d) => (out += d)));
    p.stderr.on('data', feed((d) => (err += d)));
    p.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code, out, err }); });
  });
}

/** Baja el video a disco, lo sube a R2 y borra el archivo local. Lanza con el motivo si falla. */
async function download(videoId, job) {
  const file = path.join(DIR, `${videoId}.mp4`);
  const args = [
    '--no-playlist', '--no-warnings',
    '-f', 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b[height<=720]/b',
    '--merge-output-format', 'mp4',
    '-o', path.join(DIR, '%(id)s.%(ext)s'),
    '--newline', '--progress',
    '--progress-template', 'download:PRG|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(info.format_id)s',
    '--js-runtimes', 'deno',
    ...(fs.existsSync(COOKIES) ? ['--cookies', COOKIES] : []),
    ...(process.env.YTDLP_PROXY ? ['--proxy', process.env.YTDLP_PROXY] : []),
    `https://www.youtube.com/watch?v=${videoId}`,
  ];

  // yt-dlp baja video y audio por separado y los une con ffmpeg: video 0-85 %, audio 85-95 %, union y subida el resto
  const streams = new Map();
  const onLine = (line) => {
    const m = /^PRG\|(\w+)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)$/.exec(line.trim());
    if (!m) return;
    const [, st, got, total, est, fmt] = m;
    const size = Number(total) || Number(est) || 0;
    streams.set(fmt, st === 'finished' ? 1 : size ? Math.min(1, (Number(got) || 0) / size) : 0);
    const list = [...streams.values()];
    const weights = list.length >= 2 ? [85, 10] : [95];
    const next = Math.round(list.reduce((a, f, i) => a + f * (weights[i] ?? 0), 0));
    if (next > job.percent) job.percent = next;
  };

  try {
    let r = await run(args, { onLine });
    // YouTube cambia a menudo: si fallo la extraccion, se actualiza yt-dlp y se reintenta una vez
    if (r.code !== 0 && /unable to extract|HTTP Error 403|nsig|signature/i.test(r.err)) {
      await run(['-U'], { timeout: 2 * 60_000 });
      streams.clear();
      job.percent = 0;
      r = await run(args, { onLine });
    }
    if (r.code !== 0 || !fs.existsSync(file) || !fs.statSync(file).size) {
      const lines = r.err.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('PRG|'));
      throw new Error(lines.filter((l) => /error/i.test(l)).pop() || lines.pop() || `yt-dlp termino con codigo ${r.code}`);
    }
    job.percent = 97;
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: keyOf(videoId), Body: fs.createReadStream(file), ContentLength: fs.statSync(file).size, ContentType: 'video/mp4' }));
  } finally {
    // Tambien los trozos que deja una descarga fallida
    for (const f of fs.readdirSync(DIR)) if (f.startsWith(`${videoId}.`)) fs.rmSync(path.join(DIR, f), { force: true });
  }
}

function pump() {
  while (active < MAX_CONCURRENT && queue.length) {
    const videoId = queue.shift();
    const job = jobs.get(videoId);
    active++;
    job.status = 'running';
    console.log(`Descargando ${videoId}`);
    download(videoId, job)
      .then(() => { jobs.delete(videoId); console.log(`Listo ${videoId}`); })
      .catch((e) => {
        job.status = 'failed';
        job.reason = String(e.message).slice(0, 300);
        console.warn(`Fallo ${videoId}: ${job.reason}`);
      })
      .finally(() => { active--; pump(); });
  }
}

/** Borra de R2 lo subido hace mas de TTL_HOURS. */
async function cleanup() {
  let token;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: 'videos/', ContinuationToken: token }));
    const old = (page.Contents ?? []).filter((o) => Date.now() - o.LastModified.getTime() >= TTL_MS).map((o) => ({ Key: o.Key }));
    if (old.length) {
      await s3.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: old } }));
      console.log(`Borrados ${old.length} videos vencidos`);
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}
const safeCleanup = () => cleanup().catch((e) => console.warn(`Limpieza R2: ${e.name} ${e.message}`));

const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

function authorized(req) {
  const got = Buffer.from(req.headers.authorization ?? '');
  const want = Buffer.from(`Bearer ${API_KEY}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

const readJson = (req) =>
  new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 10_000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b) ?? {}); } catch { resolve({}); } });
  });

const view = (job) => (job.status === 'failed' ? { status: 'failed', reason: job.reason } : { status: 'running', percent: job.percent });

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/' || url.pathname === '/health') return send(res, 200, { ok: true, service: 'karaoke-downloader' });

  const v = /^\/v\/([\w-]{11})\.mp4$/.exec(url.pathname);
  if (v && (req.method === 'GET' || req.method === 'HEAD')) {
    // El <video> sigue el redirect y pide los rangos directo a R2: el video no pasa por Railway
    if (!(await inR2(v[1]))) return send(res, 404, { error: 'no encontrado' });
    const signed = await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: keyOf(v[1]) }), { expiresIn: 6 * 3600 });
    res.writeHead(302, { location: signed, 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    return res.end();
  }

  if (!authorized(req)) return send(res, 401, { error: 'no autorizado' });

  if (url.pathname === '/jobs' && req.method === 'POST') {
    const { videoId } = await readJson(req);
    if (typeof videoId !== 'string' || !VIDEO_ID.test(videoId)) return send(res, 400, { error: 'videoId invalido' });
    if (await inR2(videoId)) return send(res, 200, { status: 'ready', percent: 100 });
    const current = jobs.get(videoId);
    if (current && current.status !== 'failed') return send(res, 202, view(current));
    if (queue.length >= MAX_QUEUE) return send(res, 503, { error: 'demasiadas descargas en espera' });
    jobs.set(videoId, { status: 'queued', percent: 0, reason: '' });
    queue.push(videoId);
    pump();
    return send(res, 202, { status: 'running', percent: 0 });
  }

  const j = /^\/jobs\/([\w-]{11})$/.exec(url.pathname);
  if (j && req.method === 'GET') {
    const job = jobs.get(j[1]);
    if (job) return send(res, 200, view(job));
    if (await inR2(j[1])) return send(res, 200, { status: 'ready', percent: 100 });
    return send(res, 200, { status: 'failed', reason: 'descarga desconocida (el servicio se reinicio?)' });
  }
  send(res, 404, { error: 'no encontrado' });
}

http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(`${req.method} ${req.url}: ${e.name} ${e.message}`);
    // El detalle (errores de R2/S3) solo para el backend autenticado; la ruta publica /v/ no lo expone
    if (!res.headersSent) send(res, 500, { error: authorized(req) ? `${e.name}: ${e.message}` : 'error interno' });
  });
}).listen(Number(process.env.PORT) || 8080, () => {
  console.log('downloader listo');
  safeCleanup();
  setInterval(safeCleanup, 3600_000).unref();
});
