import { Global, Injectable, Logger, Module } from '@nestjs/common';

export type CloudStatus = { status: 'running' | 'ready' | 'failed'; percent?: number; reason?: string };

/**
 * Cliente del servicio de descargas (carpeta downloader/, desplegado en Railway: yt-dlp + Cloudflare R2).
 * Los videos bajados quedan en R2 y se borran solos a los 7 dias. Se activa con DOWNLOADER_URL y DOWNLOADER_KEY.
 */
@Injectable()
export class CloudDownloaderService {
  private log = new Logger('CloudDownloader');
  private base = (process.env.DOWNLOADER_URL ?? '').trim().replace(/\/+$/, '');
  private key = (process.env.DOWNLOADER_KEY ?? '').trim();

  get enabled() { return !!this.base && !!this.key; }

  /** URL publica desde la que la TV reproduce el video (el servicio redirige a una URL firmada de R2). */
  urlFor(videoId: string) { return `${this.base}/v/${encodeURIComponent(videoId)}.mp4`; }

  private async call(path: string, init?: RequestInit, timeout = 60_000): Promise<CloudStatus> {
    const r = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(timeout),
    });
    const body = (await r.json().catch(() => ({}))) as CloudStatus & { error?: string };
    if (!r.ok && r.status !== 202 && !body.status) throw new Error(body.error ?? `HTTP ${r.status}`);
    return body;
  }

  /** Pide bajar el video (si ya esta en R2 responde "ready" al instante). */
  start(videoId: string) { return this.call('/jobs', { method: 'POST', body: JSON.stringify({ videoId }) }); }

  /** Consulta el avance; "ready" significa que ya esta en R2. */
  status(videoId: string) { return this.call(`/jobs/${encodeURIComponent(videoId)}`); }

  private known = new Map<string, { until: number; ok: boolean }>();

  /** true si el video esta en R2 ahora mismo. Se recuerda un rato (la busqueda se llama mucho) y nunca lanza. */
  async has(videoId: string) {
    if (!this.enabled) return false;
    const hit = this.known.get(videoId);
    if (hit && Date.now() < hit.until) return hit.ok;
    const ok = await this.call(`/jobs/${encodeURIComponent(videoId)}`, undefined, 4000).then((r) => r.status === 'ready', () => false);
    this.known.set(videoId, { ok, until: Date.now() + (ok ? 5 * 60_000 : 60_000) });
    if (this.known.size > 1000) this.known.delete(this.known.keys().next().value!);
    return ok;
  }

  warnIfMisconfigured() {
    if (!!this.base !== !!this.key) this.log.warn('Faltan DOWNLOADER_URL o DOWNLOADER_KEY: la descarga en la nube queda desactivada');
  }
}

@Global()
@Module({ providers: [CloudDownloaderService], exports: [CloudDownloaderService] })
export class DownloaderModule {}
