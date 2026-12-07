import 'dotenv/config';
import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcryptjs';
import { json, urlencoded } from 'express';
import { hashPassword, passwordProblem } from './auth/password';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { MetricsService } from './stats/metrics.service';

/** Contrasenas de ejemplo del README y de .env.example: nunca deben llegar a produccion. */
const EXAMPLE_PASSWORDS = ['cambiame123'];
const isProd = process.env.NODE_ENV === 'production';

async function seedSuperAdmin(prisma: PrismaService) {
  const log = new Logger('Seed');
  const email = process.env.SUPERADMIN_EMAIL?.toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD;
  const existing = await prisma.user.findMany({ where: { role: 'SUPER_ADMIN' }, select: { email: true, passwordHash: true } });
  if (isProd) {
    // Aviso fuerte si el super admin sigue con la contrasena de ejemplo
    for (const u of existing) {
      for (const pw of EXAMPLE_PASSWORDS) {
        if (await bcrypt.compare(pw, u.passwordHash)) log.error(`El super admin ${u.email} usa la contrasena de ejemplo: cambiala YA (recupera la contrasena desde /login)`);
      }
    }
  }
  if (!email || !password || existing.length) return;
  // En produccion no se crea un super admin con una contrasena debil
  const why = passwordProblem(password, [email]);
  if (isProd && why) {
    log.error(`No se creo el super admin: SUPERADMIN_PASSWORD es insegura (${why})`);
    return;
  }
  await prisma.user.create({
    data: { name: 'Super Admin', email, passwordHash: await hashPassword(password), role: 'SUPER_ADMIN' },
  });
  log.log(`Super admin creado: ${email}`);
}

/** Saltos de proxy en los que se confia para leer la IP real (X-Forwarded-For). TRUST_PROXY=1 por defecto. */
function trustProxy(): boolean | number | string {
  const v = (process.env.TRUST_PROXY ?? '').trim();
  if (!v) return 1;
  if (/^\d+$/.test(v)) return Number(v);
  if (v === 'true' || v === 'false') return v === 'true';
  return v; // lista de IP/subredes, p. ej. "loopback, 10.0.0.0/8"
}

async function bootstrap() {
  if (!process.env.JWT_SECRET) throw new Error('Falta JWT_SECRET');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // Las imagenes del local (logo, banner de la TV, QR de pago) viajan en base64: solo esas rutas aceptan cuerpos grandes
  app.use(['/admin/business', '/super/payment-settings'], json({ limit: '4mb' }));
  app.use(json({ limit: '100kb' }));
  app.use(urlencoded({ extended: true, limit: '100kb' }));
  app.enableShutdownHooks(); // en cada redeploy (SIGTERM) cierra sockets y conexiones a la BD ordenadamente
  // Detras del proxy de la plataforma: necesario para que el rate limit vea la IP real. Si hay mas saltos
  // (p. ej. Cloudflare delante de Render), ajusta TRUST_PROXY; compruebalo con GET /super/debug/ip
  (app.getHttpAdapter().getInstance() as any).set('trust proxy', trustProxy());
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
    credentials: true,
  });
  // Latencia y codigos HTTP de cada peticion (alimenta el panel tecnico del super admin)
  const metrics = app.get(MetricsService);
  app.use((req: any, res: any, next: () => void) => {
    const t = process.hrtime.bigint();
    res.on('finish', () => {
      if (req.path === '/health' || req.path === '/') return;
      metrics.recordRequest(Number(process.hrtime.bigint() - t) / 1e6, res.statusCode);
    });
    next();
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  // "/" y "/health" responden 200: sirven para monitores de uptime y health checks de la plataforma
  app.getHttpAdapter().get('/health', (_req: any, res: any) => res.json({ ok: true }));
  app.getHttpAdapter().get('/', (_req: any, res: any) => res.json({ ok: true, service: 'karaoke-api' }));
  await seedSuperAdmin(app.get(PrismaService));
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`API en puerto ${port}`);
}
bootstrap();
