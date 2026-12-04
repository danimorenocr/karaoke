// Corre DENTRO del contenedor de Cloudflare. Baja un video de YouTube con yt-dlp y lo deja listo para que el Worker lo suba a R2.
//   POST   /start  {videoId}   -> empieza (idempotente)
//   GET    /status             -> { status: idle|running|done|error, percent, reason }
//   GET    /file               -> el mp4 (con Content-Length)
//   DELETE /file               -> borra el archivo del disco
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const DIR = '/tmp/dl';
const VIDEO_ID = /^[\w-]{11}$/;
const COOKIES = '/tmp/cookies.txt';
fs.mkdirSync(DIR, { recursive: true });
if (process.env.YT_COOKIES) fs.writeFileSync(COOKIES, process.env.YT_COOKIES.replace(/\\n/g, '\n'));

const job = { videoId: '', status: 'idle', percent: 0, reason: '', file: '' };

function run(args, { onLine, timeout = 12 * 60_000 } = {}) {
  return new Promise((resolve) => {
    let out = '';
    let err = '';
    const p = spawn('yt-dlp', args, { env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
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

async function start(videoId) {
  const file = path.join(DIR, `${videoId}.mp4`);
  Object.assign(job, { videoId, status: 'running', percent: 0, reason: '', file });
  fs.rmSync(file, { force: true });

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

  // yt-dlp baja video y audio por separado y los une con ffmpeg: video 0-85 %, audio 85-97 %, union el resto
  const streams = new Map();
  const onLine = (line) => {
    const m = /^PRG\|(\w+)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)$/.exec(line.trim());
    if (!m) return;
    const [, st, got, total, est, fmt] = m;
    const size = Number(total) || Number(est) || 0;
    streams.set(fmt, st === 'finished' ? 1 : size ? Math.min(1, (Number(got) || 0) / size) : 0);
    const list = [...streams.values()];
    const weights = list.length >= 2 ? [85, 12] : [97];
    const next = Math.round(list.reduce((a, f, i) => a + f * (weights[i] ?? 0), 0));
    if (next > job.percent) job.percent = next;
  };

  let r = await run(args, { onLine });
  // YouTube cambia a menudo: si fallo la extraccion, se actualiza yt-dlp y se reintenta una vez
  if (r.code !== 0 && /unable to extract|HTTP Error 403|nsig|signature/i.test(r.err)) {
    await run(['-U'], { timeout: 2 * 60_000 });
    streams.clear();
    job.percent = 0;
    r = await run(args, { onLine });
  }
  if (r.code === 0 && fs.existsSync(file) && fs.statSync(file).size > 0) {
    job.percent = 100;
    job.status = 'done';
    return;
  }
  const lines = r.err.trim().split(/\r?\n/).filter((l) => l && !l.startsWith('PRG|'));
  job.reason = (lines.filter((l) => /error/i.test(l)).pop() || lines.pop() || `yt-dlp termino con codigo ${r.code}`).slice(0, 300);
  job.status = 'error';
}

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/start' && req.method === 'POST') {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      let videoId = '';
      try { videoId = JSON.parse(b || '{}').videoId; } catch { /* */ }
      if (typeof videoId !== 'string' || !VIDEO_ID.test(videoId)) return json(res, 400, { error: 'videoId invalido' });
      // Ya hay un trabajo de ese video en curso o terminado: no se repite
      if (job.videoId === videoId && (job.status === 'running' || job.status === 'done')) return json(res, 200, { status: job.status });
      if (job.status === 'running') return json(res, 409, { error: 'ocupado con otro video' });
      start(videoId).catch((e) => { job.status = 'error'; job.reason = String(e.message).slice(0, 300); });
      json(res, 202, { status: 'running' });
    });
    return;
  }
  if (url.pathname === '/status' && req.method === 'GET') {
    return json(res, 200, { videoId: job.videoId, status: job.status, percent: job.percent, reason: job.reason });
  }
  if (url.pathname === '/file' && req.method === 'GET') {
    if (job.status !== 'done' || !fs.existsSync(job.file)) return json(res, 404, { error: 'sin archivo' });
    const size = fs.statSync(job.file).size;
    res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': size });
    const s = fs.createReadStream(job.file);
    s.on('error', () => res.destroy());
    res.on('close', () => s.destroy());
    return s.pipe(res);
  }
  if (url.pathname === '/file' && req.method === 'DELETE') {
    if (job.file) fs.rmSync(job.file, { force: true });
    Object.assign(job, { videoId: '', status: 'idle', percent: 0, reason: '', file: '' });
    return json(res, 200, { ok: true });
  }
  json(res, 404, { error: 'no encontrado' });
}).listen(Number(process.env.PORT) || 8080, '0.0.0.0', () => console.log('downloader listo'));
