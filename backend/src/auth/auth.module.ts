import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Global, Injectable, Module, OnModuleDestroy, OnModuleInit, Post, ServiceUnavailableException, UnauthorizedException, UseGuards } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AllowSuspended, AuthGuard, AuthUser, CurrentUser, isSuspended, sessionPayload } from './auth';
import { Mailer } from './mailer';
import { SiteService } from '../stats/site.service';
import { getPaymentInfo } from '../payments/payment-settings';
import { RealtimeService } from '../realtime/realtime.gateway';
import { assertStrongPassword, hashPassword, PASSWORD_MAX, PASSWORD_MIN } from './password';

class LoginDto {
  @IsEmail() email: string;
  @IsString() @MinLength(1) password: string;
}

class ForgotDto {
  @IsEmail() email: string;
}

class ResetDto {
  @IsEmail() email: string;
  @IsString() @Matches(/^[0-9]{6}$/, { message: 'El codigo tiene 6 digitos' }) code: string;
  @IsString() @MinLength(PASSWORD_MIN) @MaxLength(PASSWORD_MAX) password: string;
}

const OTP_TTL_MS = 10 * 60_000;
const OTP_RESEND_MS = 60_000;
const OTP_MAX_ATTEMPTS = 5;
// Codigos de recuperacion por cuenta en 24 h: con 5 intentos cada uno, como maximo 25 intentos al dia por cuenta
const OTP_MAX_PER_DAY = 5;
const DAY_MS = 86_400_000;
// Codigo de verificacion de la prueba gratis: intentos fallidos por correo antes de bloquearlo 20 min
const VERIFY_MAX_FAILS = 5;
const otpHash = (code: string, userId: string) => createHash('sha256').update(`${code}:${userId}:${process.env.JWT_SECRET}`).digest('hex');

class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(80) businessName: string;
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsEmail() email: string;
  @IsString() @MinLength(PASSWORD_MIN) @MaxLength(PASSWORD_MAX) password: string;
  @IsString() @Matches(/^\+?[0-9 ()-]{7,18}$/, { message: 'Numero de WhatsApp invalido' }) phone: string;
  @IsString() @MaxLength(80) plan: string;
  // Karaoke (pausa de 8 s entre canciones) o bar (sin pausa: 0 s)
  @IsOptional() @IsIn(['KARAOKE', 'BAR']) venueType?: 'KARAOKE' | 'BAR';
  // Entra por la prueba gratis: se activa de inmediato por TRIAL_DAYS y luego se cobra
  @IsOptional() @IsBoolean() trial?: boolean;
  // Codigo de 6 digitos enviado al correo (obligatorio en la prueba gratis)
  @IsOptional() @IsString() @Matches(/^[0-9]{6}$/, { message: 'El codigo tiene 6 digitos' }) code?: string;
  // Id anonimo del navegador (el mismo de la landing): une la visita con la cuenta creada en las estadisticas
  @IsOptional() @IsString() @MaxLength(40) visitorId?: string;
}

class VerifyEmailDto {
  @IsEmail() email: string;
  // Si llega, se revisa antes de enviar el codigo que ese WhatsApp no tenga ya una cuenta
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
}

/** Codigo de verificacion sin guardar nada: HMAC del correo y de la ventana de 10 min en que se pidio (vale la actual y la anterior). */
const verifyBucket = (t = Date.now()) => Math.floor(t / OTP_TTL_MS);
const verifyCodeFor = (email: string, bucket: number) => {
  const n = createHmac('sha256', String(process.env.JWT_SECRET)).update(`verify:${email}:${bucket}`).digest().readUInt32BE(0) % 1_000_000;
  return String(n).padStart(6, '0');
};
const verifyCodeOk = (email: string, code: string) => [verifyBucket(), verifyBucket() - 1].some((b) => {
  const a = Buffer.from(verifyCodeFor(email, b));
  const c = Buffer.from(code);
  return a.length === c.length && timingSafeEqual(a, c);
});

const TRIAL_DAYS = 7;

/** Solo los digitos del WhatsApp, sin el indicativo: "+57 300 123 4567", "(300) 123-4567" y "3001234567" son el mismo numero. */
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

const slugify = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'bar';

@Controller('auth')
class AuthController {
  constructor(private prisma: PrismaService, private jwt: JwtService, private mailer: Mailer, private site: SiteService) {}

  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body() dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { business: true },
    });
    if (!user || !user.active || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Credenciales invalidas');
    }
    if (user.business?.status === 'PENDING_PAYMENT') throw new ForbiddenException('PAGO_PENDIENTE');
    if (user.business?.status === 'PAYMENT_REVIEW') throw new ForbiddenException('PAGO_REVISION');
    if (user.business?.status === 'ACTIVE' && user.business.paidUntil && user.business.paidUntil < new Date()) {
      await this.prisma.business.update({ where: { id: user.business.id }, data: { status: 'SUSPENDED' } });
    }
    // Suspendido o vencido: entra igual, pero el frontend lo deja solo en la pantalla de pago
    // (el AuthGuard rechaza todo lo demas hasta que se confirme el pago)
    const token = await this.jwt.signAsync(sessionPayload(user));
    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        businessId: user.businessId,
        businessName: user.business?.name ?? null,
        suspended: isSuspended(user.business),
      },
    };
  }

  /** Intentos fallidos del codigo de la prueba gratis por correo (en memoria): frena la fuerza bruta del codigo de 6 digitos. */
  private verifyFails = new Map<string, { n: number; until: number }>();

  private checkVerifyCode(email: string, code?: string) {
    const now = Date.now();
    const f = this.verifyFails.get(email);
    if (f && now < f.until && f.n >= VERIFY_MAX_FAILS) {
      throw new BadRequestException('Demasiados intentos con el código. Espera 20 minutos y pide uno nuevo.');
    }
    if (code && verifyCodeOk(email, code)) { this.verifyFails.delete(email); return; }
    const cur = f && now < f.until ? f : { n: 0, until: now + 2 * OTP_TTL_MS };
    cur.n++;
    this.verifyFails.set(email, cur);
    if (this.verifyFails.size > 10_000) for (const [k, v] of this.verifyFails) if (now >= v.until) this.verifyFails.delete(k);
    throw new BadRequestException('El código del correo es incorrecto o venció. Pide uno nuevo.');
  }

  private statsCache?: { at: number; data: { activeBusinesses: number; totalRequests: number; liveTables: number } };

  /** Cifras publicas para la landing (en vivo): establecimientos activos, canciones pedidas y mesas participando ahora. */
  @Get('stats')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async publicStats() {
    if (this.statsCache && Date.now() - this.statsCache.at < 10_000) return this.statsCache.data;
    const [activeBusinesses, totalRequests, live] = await Promise.all([
      this.prisma.business.count({ where: { status: 'ACTIVE' } }),
      this.prisma.songRequest.count(),
      this.prisma.songRequest.groupBy({ by: ['tableId'], where: { tableId: { not: null }, session: { status: 'ACTIVE', business: { status: 'ACTIVE' } } } }),
    ]);
    const data = { activeBusinesses, totalRequests, liveTables: live.length };
    this.statsCache = { at: Date.now(), data };
    return data;
  }

  /** Datos para pagar (medios, titular, QR y WhatsApp del comprobante): los edita el super admin. */
  @Get('payment-info')
  paymentInfo() { return getPaymentInfo(this.prisma); }

  /** Planes visibles en la landing y el registro. */
  @Get('plans')
  plans() {
    return this.prisma.plan.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  }

  /** Prueba gratis: envia al correo el codigo para verificar que es suyo. */
  @Post('verify-email')
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  async verifyEmailCode(@Body() dto: VerifyEmailDto) {
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Ese correo ya esta registrado');
    const key = dto.phone ? phoneKey(dto.phone) : '';
    if (key.length >= 7) {
      const dup = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Business" WHERE right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = ${key} LIMIT 1`;
      if (dup.length) throw new ConflictException('Ese WhatsApp ya tiene una cuenta. Inicia sesión o escríbenos para activar tu plan.');
    }
    const m = this.mailer.verifyEmail(verifyCodeFor(email, verifyBucket()));
    await this.mailer.send(email, m.subject, m.text, m.html);
    return { ok: true };
  }

  /** Autoregistro: crea el establecimiento (pendiente de pago) y su cuenta de administrador. */
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(@Body() dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    assertStrongPassword(dto.password, email, dto.name, dto.businessName);
    const phone = dto.phone.trim();
    const key = phoneKey(phone);
    if (key.length < 7) throw new BadRequestException('Numero de WhatsApp invalido');
    if (await this.prisma.user.findUnique({ where: { email } })) throw new ConflictException('Ese correo ya esta registrado');
    // Si el plan elegido ya no esta disponible (p. ej. la pagina cargo la lista de respaldo), se usa el primero visible
    const chosen = await this.prisma.plan.findFirst({ where: { id: dto.plan, active: true }, select: { id: true } });
    const planId = chosen?.id ?? (await this.prisma.plan.findFirst({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true } }))?.id;
    if (!planId) throw new BadRequestException('No hay planes disponibles en este momento. Escríbenos por WhatsApp.');
    if (dto.trial) this.checkVerifyCode(email, dto.code);
    // Una sola prueba gratis por WhatsApp: se compara solo por digitos (el formato con +57, espacios o guiones no cuenta)
    if (dto.trial) {
      const dup = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Business" WHERE right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = ${key} LIMIT 1`;
      if (dup.length) throw new ConflictException('Ese WhatsApp ya tiene una cuenta. Inicia sesión o escríbenos para activar tu plan.');
    }
    const paidUntil = dto.trial ? new Date(Date.now() + TRIAL_DAYS * 86_400_000) : null;
    const business = await this.prisma.business.create({
      data: {
        name: dto.businessName.trim(),
        slug: `${slugify(dto.businessName)}-${randomBytes(2).toString('hex')}`,
        phone,
        plan: planId,
        ...(dto.venueType === 'BAR' ? { tvInterludeSec: 0 } : {}),
        status: dto.trial ? 'ACTIVE' : 'PENDING_PAYMENT',
        ...(paidUntil ? { paidUntil, payments: { create: { plan: planId, amount: 0, days: TRIAL_DAYS, paidUntil } } } : {}),
        users: { create: { name: dto.name.trim(), email, passwordHash: await hashPassword(dto.password), role: 'ADMIN' } },
      },
      include: { users: true },
    });
    void this.site.record({ type: dto.trial ? 'TRIAL_SIGNUP' : 'SIGNUP', visitorId: dto.visitorId });
    if (dto.trial) {
      // Prueba gratis: entra de una vez (el aviso de vencimiento y la pantalla de pago llegan al final de los días)
      const admin = business.users[0];
      return {
        token: await this.jwt.signAsync(sessionPayload(admin)),
        user: { id: admin.id, name: admin.name, role: admin.role, businessId: business.id, businessName: business.name },
      };
    }
    // No hay sesion hasta que se confirme el pago (el super admin activa el establecimiento)
    return { pendingPayment: true, businessName: business.name, plan: business.plan };
  }

  /** "Ya pague": pasa el establecimiento a revision (pide las credenciales para saber de cual se trata). */
  @Post('payment-sent')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async paymentSent(@Body() dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (!user?.businessId || !(await bcrypt.compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Credenciales invalidas');
    await this.prisma.business.updateMany({ where: { id: user.businessId, status: 'PENDING_PAYMENT' }, data: { status: 'PAYMENT_REVIEW' } });
    return { ok: true };
  }

  /** Paso 1 de recuperar contrasena: envia un codigo de 6 digitos al correo (responde igual exista o no la cuenta). */
  @Post('forgot')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgot(@Body() dto: ForgotDto) {
    if (!this.mailer.configured && process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('El envio de correos no esta configurado');
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (user && user.active) {
      const since = new Date(Date.now() - DAY_MS);
      // Los codigos de las ultimas 24 h se conservan (aunque ya no sirvan) para poder contar el tope diario
      const recent = await this.prisma.passwordReset.findMany({ where: { userId: user.id, createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
      const last = recent[0];
      if (recent.length >= OTP_MAX_PER_DAY) {
        console.warn(`[forgot] tope diario de codigos alcanzado para ${user.email}`);
      } else if (!last || Date.now() - last.createdAt.getTime() >= OTP_RESEND_MS) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        await this.prisma.passwordReset.deleteMany({ where: { userId: user.id, createdAt: { lt: since } } });
        // Solo vale el codigo mas reciente: los anteriores quedan anulados
        await this.prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
        await this.prisma.passwordReset.create({ data: { userId: user.id, codeHash: otpHash(code, user.id), expiresAt: new Date(Date.now() + OTP_TTL_MS) } });
        const m = this.mailer.otpEmail(code);
        await this.mailer.send(user.email, m.subject, m.text, m.html).catch((e) => console.error('No se pudo enviar el codigo:', e?.message));
      }
    }
    return { ok: true };
  }

  /** Paso 2: valida el codigo y guarda la contrasena nueva. */
  @Post('reset')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async reset(@Body() dto: ResetDto) {
    // El motivo solo se escribe en la consola del servidor (nunca se le dice al cliente)
    const bad = (why: string) => { console.warn(`[reset] rechazado para ${dto.email}: ${why}`); return new BadRequestException('Codigo invalido o vencido'); };
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });
    if (!user || !user.active) throw bad('no existe una cuenta activa con ese correo');
    const r = await this.prisma.passwordReset.findFirst({ where: { userId: user.id, usedAt: null }, orderBy: { createdAt: 'desc' } });
    if (!r) throw bad('no hay un codigo pendiente (se pidio otro, ya se uso o se borro)');
    if (r.expiresAt < new Date()) throw bad('el codigo vencio');
    assertStrongPassword(dto.password, user.email, user.name);
    // El intento se cuenta ANTES de comparar y de forma atomica: peticiones simultaneas no pueden pasar del maximo
    const claimed = await this.prisma.passwordReset.updateMany({
      where: { id: r.id, usedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (!claimed.count) throw bad('demasiados intentos con este codigo (o ya se uso)');
    const a = Buffer.from(otpHash(dto.code, user.id));
    const b = Buffer.from(r.codeHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw bad('el codigo no coincide');
    // Un codigo correcto se usa una sola vez (aunque lleguen dos peticiones a la vez)
    const used = await this.prisma.passwordReset.updateMany({ where: { id: r.id, usedAt: null }, data: { usedAt: new Date() } });
    if (!used.count) throw bad('el codigo ya se uso');
    // tokenVersion + 1: se cierran las sesiones abiertas con la contrasena anterior
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(dto.password), tokenVersion: { increment: 1 } } });
    await this.prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    return { ok: true };
  }

  /** Plan del establecimiento del usuario y lo que cuesta (para mostrar cuánto debe pagar). */
  @Get('my-plan')
  @UseGuards(AuthGuard)
  @AllowSuspended()
  async myPlan(@CurrentUser() user: AuthUser) {
    if (!user.businessId) return null;
    const b = await this.prisma.business.findUnique({ where: { id: user.businessId }, select: { plan: true } });
    if (!b?.plan) return null;
    const p = await this.prisma.plan.findUnique({ where: { id: b.plan }, select: { id: true, name: true, price: true } });
    return p ?? null;
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  /** Estado del servicio para la pantalla de pago: cuando el pago se confirma, deja salir de ella. */
  @Get('status')
  @UseGuards(AuthGuard)
  @AllowSuspended()
  async status(@CurrentUser() user: AuthUser) {
    if (!user.businessId) return { suspended: false };
    const b = await this.prisma.business.findUnique({ where: { id: user.businessId }, select: { status: true, paidUntil: true } });
    return { suspended: isSuspended(b) };
  }
}

/** Suspende los establecimientos cuya suscripcion ya vencio. */
@Injectable()
class SubscriptionSweeper implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private prisma: PrismaService, private rt: RealtimeService) {}
  private sweep = async () => {
    try {
      const expired = await this.prisma.business.findMany({ where: { status: 'ACTIVE', paidUntil: { lt: new Date() } }, select: { id: true } });
      if (!expired.length) return;
      const ids = expired.map((b) => b.id);
      await this.prisma.business.updateMany({ where: { id: { in: ids }, status: 'ACTIVE' }, data: { status: 'SUSPENDED' } });
      // Las pantallas abiertas (DJ, TV, admin) se van a la pantalla de pago sin esperar a la siguiente consulta
      ids.forEach((id) => this.rt.suspended(id));
    } catch { /* se reintenta en el siguiente barrido */ }
  };
  onModuleInit() { this.sweep(); this.timer = setInterval(this.sweep, 60_000); }
  onModuleDestroy() { clearInterval(this.timer); }
}

@Global()
@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '12h' } })],
  controllers: [AuthController],
  providers: [AuthGuard, SubscriptionSweeper, Mailer],
  exports: [AuthGuard, JwtModule],
})
export class AuthModule {}
