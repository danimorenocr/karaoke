import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

export const PASSWORD_MIN = 8;
/** bcrypt solo usa los primeros 72 bytes; limitamos para que toda la contrasena cuente. */
export const PASSWORD_MAX = 72;
const BCRYPT_COST = 12;

const COMMON = [
  'password', 'contrasena', 'contraseña', 'qwerty', 'qwertyuiop', 'asdfgh', 'zxcvbn', 'abc123', 'iloveyou', 'te amo',
  'teamo', 'admin', 'administrador', 'letmein', 'welcome', 'bienvenido', 'karaoke', 'monkey', 'dragon', 'football',
  'futbol', 'colombia', 'mexico', 'argentina', 'princesa', 'superman', 'passw0rd', 'p4ssword', 'changeme', '123456',
  '12345678', '123456789', '1234567890', '000000', '111111', '121212', '654321', 'master', 'login', 'secret',
];

/** Devuelve el motivo por el que la contrasena es debil, o null si cumple la politica. */
export function passwordProblem(pw: string, related: Array<string | null | undefined> = []): string | null {
  if (typeof pw !== 'string' || pw.length < PASSWORD_MIN) return `Debe tener al menos ${PASSWORD_MIN} caracteres`;
  if (Buffer.byteLength(pw) > PASSWORD_MAX) return `Debe tener como maximo ${PASSWORD_MAX} caracteres`;
  if (!/[a-z]/.test(pw)) return 'Debe incluir una minuscula';
  if (!/[A-Z]/.test(pw)) return 'Debe incluir una mayuscula';
  if (!/[0-9]/.test(pw)) return 'Debe incluir un numero';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Debe incluir un simbolo (por ejemplo ! ? # $ %)';
  if (/\s/.test(pw)) return 'No debe tener espacios';
  if (/(.)\1{2,}/.test(pw)) return 'No repitas el mismo caracter 3 veces seguidas';
  const flat = pw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (hasSequence(flat)) return 'Evita secuencias como abcd o 1234';
  for (const w of COMMON) if (flat.includes(w.normalize('NFD').replace(/[̀-ͯ]/g, ''))) return 'Es una contrasena muy comun, elige otra';
  for (const r of related) {
    for (const part of String(r ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/)) {
      if (part.length >= 4 && flat.includes(part)) return 'No uses tu nombre, correo ni el nombre del establecimiento';
    }
  }
  return null;
}

/** Detecta 4 caracteres consecutivos ascendentes o descendentes (abcd, 4321...). */
function hasSequence(s: string): boolean {
  let up = 1, down = 1;
  for (let i = 1; i < s.length; i++) {
    const d = s.charCodeAt(i) - s.charCodeAt(i - 1);
    up = d === 1 ? up + 1 : 1;
    down = d === -1 ? down + 1 : 1;
    if (up >= 4 || down >= 4) return true;
  }
  return false;
}

export function assertStrongPassword(pw: string, ...related: Array<string | null | undefined>) {
  const why = passwordProblem(pw, related);
  if (why) throw new BadRequestException(`Contrasena insegura: ${why}`);
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, BCRYPT_COST);
