import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

/**
 * Envio de correos. Usa el primero que este configurado:
 *   1. BREVO_API_KEY  (API web de Brevo; gratis 300 correos/dia; basta verificar el correo remitente)
 *   2. RESEND_API_KEY (API web de Resend; pide verificar un dominio propio)
 *   3. SMTP: SMTP_HOST (ej. smtp.gmail.com), SMTP_PORT (465 por defecto), SMTP_USER, SMTP_PASS.
 *      OJO: Render (plan gratis) bloquea los puertos SMTP: ahi el correo se queda en "Connection timeout". Usa 1 o 2.
 *   MAIL_FROM: remitente, ej. "TONO <tucorreo@gmail.com>" (en Brevo debe ser un remitente verificado).
 */
const SEND_TIMEOUT_MS = 15_000;

@Injectable()
export class Mailer {
  private log = new Logger('Mailer');
  private brevoKey = process.env.BREVO_API_KEY?.trim();
  private resendKey = process.env.RESEND_API_KEY?.trim();
  private tx = process.env.SMTP_USER && process.env.SMTP_PASS
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT || 465),
        secure: Number(process.env.SMTP_PORT || 465) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        // Sin esto nodemailer espera ~2 min si el puerto esta bloqueado y la pantalla se queda en "Enviando…"
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      })
    : null;

  get configured() { return !!(this.brevoKey || this.resendKey || this.tx); }

  /**
   * Remitente a partir de MAIL_FROM, escrito como sea: "TONO <a@b.com>", "TONO a@b.com", "a@b.com" o con comillas.
   * Devuelve { raw: 'TONO <a@b.com>', name: 'TONO', email: 'a@b.com' }.
   */
  private from() {
    const value = (process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim() || '').replace(/^["']|["']$/g, '');
    const email = value.match(/[^\s<>"']+@[^\s<>"']+\.[^\s<>"']+/)?.[0] ?? '';
    const name = value.replace(email, '').replace(/[<>"']/g, '').trim() || 'TONO';
    return { raw: email ? `${name} <${email}>` : '', name, email };
  }

  private async post(url: string, headers: Record<string, string>, body: unknown) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
  }

  async send(to: string, subject: string, text: string, html: string) {
    if (!this.configured) {
      // Solo en desarrollo: sin proveedor se imprime el correo en la consola del servidor
      if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('El envio de correos no esta configurado');
      this.log.warn(`Correo sin configurar. Correo para ${to}: ${subject}\n${text}`);
      return;
    }
    const f = this.from();
    if ((this.brevoKey || this.resendKey) && !/^[^\s@]+@[^\s@]+$/.test(f.email)) {
      this.log.error('Falta MAIL_FROM (ej. "TONO <tucorreo@gmail.com>"): con Brevo debe ser un remitente verificado en tu cuenta');
      throw new ServiceUnavailableException('No pudimos enviar el correo en este momento. Intenta de nuevo en unos minutos o escríbenos por WhatsApp.');
    }
    try {
      if (this.brevoKey) {
        await this.post('https://api.brevo.com/v3/smtp/email', { 'api-key': this.brevoKey }, { sender: { name: f.name, email: f.email }, to: [{ email: to }], subject, textContent: text, htmlContent: html });
      } else if (this.resendKey) {
        await this.post('https://api.resend.com/emails', { authorization: `Bearer ${this.resendKey}` }, { from: f.raw, to: [to], subject, text, html });
      } else {
        await this.tx!.sendMail({ from: f.raw, to, subject, text, html });
      }
    } catch (e: any) {
      this.log.error(`No se pudo enviar el correo (${this.brevoKey ? 'Brevo' : this.resendKey ? 'Resend' : 'SMTP'}): ${e.message}`);
      throw new ServiceUnavailableException('No pudimos enviar el correo en este momento. Intenta de nuevo en unos minutos o escríbenos por WhatsApp.');
    }
  }

  verifyEmail(code: string) {
    const text = `Tu codigo para verificar tu correo y empezar tu prueba gratis de TONO es ${code}. Vence en 10 minutos.`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;background:#0a0710;color:#f5f3f7;border-radius:16px">
      <h2 style="margin:0 0 8px">Verifica tu correo</h2>
      <p style="color:#9aa3b2">Usa este código para empezar tu prueba gratis de TONO. Vence en 10 minutos.</p>
      <p style="font-size:36px;letter-spacing:10px;font-weight:800;color:#c0f447;margin:18px 0">${code}</p>
      <p style="color:#9aa3b2;font-size:12px">Si no lo pediste, ignora este correo.</p></div>`;
    return { subject: `${code} es tu código de TONO`, text, html };
  }

  otpEmail(code: string) {
    const text = `Tu codigo para recuperar tu contrasena de TONO es ${code}. Vence en 10 minutos. Si no lo pediste, ignora este correo.`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;background:#05060a;color:#f5ecdc;border-radius:16px">
      <h2 style="margin:0 0 8px">Recupera tu contraseña</h2>
      <p style="color:#9aa3b2">Usa este código en TONO. Vence en 10 minutos.</p>
      <p style="font-size:36px;letter-spacing:10px;font-weight:800;color:#a9b8ff;margin:18px 0">${code}</p>
      <p style="color:#9aa3b2;font-size:12px">Si no lo pediste, ignora este correo: tu contraseña no cambia.</p></div>`;
    return { subject: `${code} es tu código de TONO`, text, html };
  }
}
