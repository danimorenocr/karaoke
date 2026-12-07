import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const SITE_EVENTS = ['LANDING_VIEW', 'TRIAL_CLICK', 'DEMO_CLICK', 'TRIAL_SIGNUP', 'SIGNUP'] as const;
export type SiteEventType = (typeof SITE_EVENTS)[number];
export type SiteRange = 'today' | '7d' | '30d';

const DAY = 86_400_000;
/** Robots, vistas previas de links (WhatsApp, Facebook...) y herramientas: no son personas. */
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pagespeed|curl|wget|python|axios|node-fetch|go-http/i;
/** Ventana en la que se ignora el mismo evento repetido del mismo navegador (recargas, doble clic). */
const DEDUPE_MS: Record<SiteEventType, number> = { LANDING_VIEW: 30 * 60_000, TRIAL_CLICK: 10_000, DEMO_CLICK: 10_000, TRIAL_SIGNUP: 0, SIGNUP: 0 };

const clean = (s: string | undefined | null, max: number) => {
  const t = s?.trim().toLowerCase().replace(/^www\./, '');
  return t && /^[a-z0-9._-]+$/.test(t) ? t.slice(0, max) : null;
};

/** Visitas a la landing y clics en "prueba gratis" (solo para el super admin). Anonimo: id aleatorio del navegador, sin IP. */
@Injectable()
export class SiteService {
  private log = new Logger('Site');
  constructor(private prisma: PrismaService) {}

  /** Nunca falla hacia afuera: medir no debe romper la pagina ni el registro. */
  async record(e: { type: SiteEventType; visitorId?: string | null; page?: string | null; source?: string | null; userAgent?: string }) {
    try {
      if (e.userAgent !== undefined && (!e.userAgent || BOT_UA.test(e.userAgent))) return;
      const visitorId = e.visitorId && /^[\w-]{6,40}$/.test(e.visitorId) ? e.visitorId : null;
      const page = clean(e.page, 20);
      const window = DEDUPE_MS[e.type];
      if (window && visitorId) {
        const dup = await this.prisma.siteEvent.findFirst({
          where: { visitorId, type: e.type, page, occurredAt: { gte: new Date(Date.now() - window) } },
          select: { id: true },
        });
        if (dup) return;
      }
      await this.prisma.siteEvent.create({ data: { type: e.type, visitorId, page, source: clean(e.source, 60) } });
    } catch (err: any) {
      this.log.warn(`No se pudo guardar ${e.type}: ${err.message}`);
    }
  }

  /** `tzOffsetMin` = new Date().getTimezoneOffset() del navegador (Colombia: 300). */
  async compute(range: SiteRange, tzOffsetMin: number) {
    const days = range === '30d' ? 30 : range === '7d' ? 7 : 1;
    const localMidnight = Math.floor((Date.now() - tzOffsetMin * 60_000) / DAY) * DAY;
    const start = localMidnight + tzOffsetMin * 60_000 - (days - 1) * DAY;
    const from = new Date(start);
    const tz = Math.round(tzOffsetMin);

    type Counts = { visits: number; visitors: number; trialClicks: number; trialClickers: number; demoClickers: number; trialSignups: number; paidSignups: number };
    const [[totals], daily, byPage, sources] = await Promise.all([
      this.prisma.$queryRaw<Counts[]>`
        SELECT count(*) FILTER (WHERE type = 'LANDING_VIEW')::int AS visits,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'LANDING_VIEW')::int AS visitors,
               count(*) FILTER (WHERE type = 'TRIAL_CLICK')::int AS "trialClicks",
               count(DISTINCT "visitorId") FILTER (WHERE type = 'TRIAL_CLICK')::int AS "trialClickers",
               count(DISTINCT "visitorId") FILTER (WHERE type = 'DEMO_CLICK')::int AS "demoClickers",
               count(*) FILTER (WHERE type = 'TRIAL_SIGNUP')::int AS "trialSignups",
               count(*) FILTER (WHERE type = 'SIGNUP')::int AS "paidSignups"
        FROM "SiteEvent" WHERE "occurredAt" >= ${from}`,
      this.prisma.$queryRaw<{ day: string; visitors: number; trialClickers: number; trialSignups: number }[]>`
        SELECT to_char("occurredAt" - make_interval(mins => ${tz}::int), 'YYYY-MM-DD') AS day,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'LANDING_VIEW')::int AS visitors,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'TRIAL_CLICK')::int AS "trialClickers",
               count(*) FILTER (WHERE type = 'TRIAL_SIGNUP')::int AS "trialSignups"
        FROM "SiteEvent" WHERE "occurredAt" >= ${from} GROUP BY 1`,
      this.prisma.$queryRaw<{ page: string; visitors: number; trialClickers: number }[]>`
        SELECT coalesce(page, 'inicio') AS page,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'LANDING_VIEW')::int AS visitors,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'TRIAL_CLICK')::int AS "trialClickers"
        FROM "SiteEvent" WHERE "occurredAt" >= ${from} AND type IN ('LANDING_VIEW', 'TRIAL_CLICK') GROUP BY 1 ORDER BY 2 DESC`,
      this.prisma.$queryRaw<{ source: string; visitors: number; trialClickers: number }[]>`
        SELECT coalesce(source, 'directo') AS source,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'LANDING_VIEW')::int AS visitors,
               count(DISTINCT "visitorId") FILTER (WHERE type = 'TRIAL_CLICK')::int AS "trialClickers"
        FROM "SiteEvent" WHERE "occurredAt" >= ${from} AND type IN ('LANDING_VIEW', 'TRIAL_CLICK') GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
    ]);

    // Todos los dias del rango, aunque no tengan visitas (del mas reciente al mas viejo)
    const series = Array.from({ length: days }, (_, i) => {
      const day = new Date(start + i * DAY - tzOffsetMin * 60_000).toISOString().slice(0, 10);
      const d = daily.find((r) => r.day === day);
      return { day, visitors: d?.visitors ?? 0, trialClickers: d?.trialClickers ?? 0, trialSignups: d?.trialSignups ?? 0 };
    }).reverse();

    return { range, from, totals, daily: series, byPage, sources };
  }
}
