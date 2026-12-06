/** Politica de contraseñas (espejo de backend/src/auth/password.ts). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export interface PwRule { ok: boolean; label: string }

export function passwordRules(pw: string): PwRule[] {
  return [
    { ok: pw.length >= PASSWORD_MIN, label: `Mínimo ${PASSWORD_MIN} caracteres` },
    { ok: /[a-z]/.test(pw), label: 'Una minúscula' },
    { ok: /[A-Z]/.test(pw), label: 'Una mayúscula' },
    { ok: /[0-9]/.test(pw), label: 'Un número' },
    { ok: /[^A-Za-z0-9\s]/.test(pw), label: 'Un símbolo (! ? # $ %)' },
    { ok: !/\s/.test(pw) && !/(.)\1{2,}/.test(pw), label: 'Sin espacios ni 3 caracteres iguales seguidos' },
  ];
}

export const passwordOk = (pw: string) => passwordRules(pw).every((r) => r.ok);
