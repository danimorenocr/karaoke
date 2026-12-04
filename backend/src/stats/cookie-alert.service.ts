import { Injectable, Logger } from '@nestjs/common';
import { Mailer } from '../auth/mailer';
import { PrismaService } from '../prisma/prisma.service';
import { DownloadStatsService } from './downloads.service';

/**
 * Correo al super admin cuando YouTube empieza a rechazar las descargas (cookies vencidas o inexistentes).
 * Uno por incidente: no se repite hasta que haya una descarga correcta y vuelva a fallar.
 * Destinatarios: ALERT_EMAIL (separados por coma) o, si no esta, los usuarios super admin activos.
 */
@Injectable()
export class CookieAlertService {
  private log = new Logger('CookieAlert');
  private open = false; // ya se atendio este incidente
  private retry = false; // el correo no salio: se intenta con el siguiente fallo

  constructor(private prisma: PrismaService, private mailer: Mailer, private downloads: DownloadStatsService) {}

  /**
   * Se llama con cada resultado de la nube ANTES de guardar su evento (asi se sabe si la alerta ya venia de antes,
   * aunque el servidor se haya reiniciado). `bot` = YouTube la rechazo por "confirma que no eres un bot".
   */
  async check(result: { ok: boolean; bot: boolean; cached: boolean }) {
    if (result.cached) return; // ya estaba en R2: no dice nada de las cookies
    if (result.ok) { this.open = false; this.retry = false; return; }
    if (!result.bot || (this.open && !this.retry)) return;
    const retry = this.retry;
    this.open = true; // antes de cualquier espera: dos fallos a la vez no mandan dos correos
    this.retry = false;
    if (!retry && (await this.downloads.cookieAlert()).active) return;
    void this.send().catch((e) => { this.retry = true; this.log.warn(`No se pudo enviar el correo de cookies: ${e.message}`); });
  }

  private async send() {
    const configured = (process.env.ALERT_EMAIL ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const to = configured.length
      ? configured
      : (await this.prisma.user.findMany({ where: { role: 'SUPER_ADMIN', active: true }, select: { email: true } })).map((u) => u.email);
    if (!to.length) return this.log.warn('Alerta de cookies sin destinatarios');
    const text = [
      'YouTube esta rechazando las descargas en la nube de TONO: las cookies dejaron de funcionar (o faltan).',
      '',
      'Que hacer: exporta cookies nuevas, actualiza YT_COOKIES_B64 en el servicio downloader de Railway y aplica los cambios.',
      'Mientras tanto, las canciones que YouTube bloquea no se pueden descargar en la nube.',
    ].join('\n');
    const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;background:#05060a;color:#f5ecdc;border-radius:16px">
      <h2 style="margin:0 0 12px">⚠ Las cookies de YouTube dejaron de funcionar</h2>
      <p style="color:#cbd5e1">YouTube está rechazando las descargas en la nube. Mientras tanto, las canciones que bloquea no se pueden recuperar por esa vía.</p>
      <p style="color:#cbd5e1">Exporta cookies nuevas, actualiza <b>YT_COOKIES_B64</b> en el servicio <i>downloader</i> de Railway y aplica los cambios.</p></div>`;
    await this.mailer.send(to.join(', '), 'TONO: las cookies de YouTube dejaron de funcionar', text, html);
    this.log.log('Correo de cookies enviado');
  }
}
