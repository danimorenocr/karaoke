import { Global, Injectable, Logger, Module } from '@nestjs/common';

export type CloudStatus = { status: 'running' | 'ready' | 'failed'; percent?: number; reason?: string };

/**
 * Cliente del servicio de descargas desplegado en Cloudflare (Worker + Container con yt-dlp + R2).
 * Los videos bajados quedan en R2 y se borran solos a las 24 h. Se activa con DOWNLOADER_URL y DOWNLOADER_KEY.
 */
@Injectable()
export class CloudDownloaderService {
  private log = new Logger('CloudDownloader');
  private base = (process.env.DOWNLOADER_URL ?? '').trim().replace(/\/+$/, '');
  private key = (process.env.DOWNLOADER_KEY ?? '').trim();

  get enabled() { return !!this.base && !!this.key; }

  /** URL publica desde la que la TV reproduce el video (el Worker sirve R2 con soporte de Range). */
  urlFor(videoId: string) { return `${this.base}/v/${encodeURIComponent(videoId)}.mp4`; }

  private async call(path: string, init?: RequestInit): Promise<CloudStatus> {
    const r = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await r.json().catch(() => ({}))) as CloudStatus & { error?: string };
    if (!r.ok && r.status !== 202 && !body.status) throw new Error(body.error ?? `HTTP ${r.status}`);
    return body;
  }

  /** Pide bajar el video (si ya esta en R2 responde "ready" al instante). */
  start(videoId: string) { return this.call('/jobs', { method: 'POST', body: JSON.stringify({ videoId }) }); }

  /** Consulta el avance; al terminar, el Worker pasa el archivo a R2 antes de responder "ready". */
  status(videoId: string) { return this.call(`/jobs/${encodeURIComponent(videoId)}`); }

  warnIfMisconfigured() {
    if (!!this.base !== !!this.key) this.log.warn('Faltan DOWNLOADER_URL o DOWNLOADER_KEY: la descarga en la nube queda desactivada');
  }
}

@Global()
@Module({ providers: [CloudDownloaderService], exports: [CloudDownloaderService] })
export class DownloaderModule {}
