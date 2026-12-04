import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type DownloadRange = 'today' | '7d' | '30d';
const DAY = 86_400_000;

/** El motivo de yt-dlp indica que YouTube esta bloqueando al servidor: cookies vencidas o inexistentes. */
export const isBotBlock = (reason: string) => /sign in to confirm|not a bot|cookies are no longer valid|use --cookies/i.test(reason);

type Meta = { requestId?: string; via?: 'cloud' | 'local'; cached?: boolean; bot?: boolean; reason?: string };

/** Canciones que YouTube bloquea, donde se recuperaron y uso comparado entre establecimientos (super admin). */
@Injectable()
export class DownloadStatsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Alerta mientras la ultima descarga real en la nube haya sido rechazada por "no eres un bot".
   * Una cancion que ya estaba en R2 (cached) no demuestra nada: no apaga la alerta.
   */
  async cookieAlert() {
    const rows = await this.prisma.karaokeEvent.findMany({
      where: { type: { in: ['DOWNLOAD_COMPLETED', 'DOWNLOAD_FAILED'] } },
      orderBy: { occurredAt: 'desc' },
      take: 300,
      select: { type: true, occurredAt: true, metadata: true },
    });
    let failures = 0;
    let since: Date | null = null;
    let last: Date | null = null;
    for (const e of rows) {
      const m = (e.metadata ?? {}) as Meta;
      if (m.via !== 'cloud' || m.cached) continue;
      if (e.type === 'DOWNLOAD_COMPLETED') break;
      if (!m.bot) continue; // otros fallos (video privado, sin espacio...) no dicen nada de las cookies
      failures++;
      last ??= e.occurredAt;
      since = e.occurredAt;
    }
    return { active: failures > 0, failures, since, last };
  }

  /** `tzOffsetMin` = new Date().getTimezoneOffset() del navegador. */
  async compute(range: DownloadRange, tzOffsetMin: number) {
    const localMidnight = Math.floor((Date.now() - tzOffsetMin * 60_000) / DAY) * DAY + tzOffsetMin * 60_000;
    const from = new Date(localMidnight - (range === 'today' ? 0 : range === '7d' ? 6 : 29) * DAY);
    const [businesses, requests, activity, sessions, events] = await Promise.all([
      this.prisma.business.findMany({ select: { id: true, name: true } }),
      this.prisma.songRequest.groupBy({ by: ['businessId'], where: { requestedAt: { gte: from } }, _count: { _all: true } }),
      this.prisma.karaokeEvent.groupBy({ by: ['businessId', 'type'], where: { occurredAt: { gte: from }, type: { in: ['PLAYBACK_STARTED', 'QR_SCANNED'] } }, _count: { _all: true } }),
      this.prisma.karaokeSession.groupBy({ by: ['businessId'], where: { startedAt: { gte: from } }, _count: { _all: true } }),
      this.prisma.karaokeEvent.findMany({
        where: { occurredAt: { gte: from }, type: { in: ['SONG_BLOCKED', 'DOWNLOAD_COMPLETED', 'DOWNLOAD_FAILED'] } },
        select: { businessId: true, type: true, metadata: true },
        orderBy: { occurredAt: 'desc' },
        take: 50_000,
      }),
    ]);

    // Cada solicitud cuenta una sola vez: bloqueada, y como mucho recuperada en un sitio
    const songs = new Map<string, { businessId: string; where?: 'cloud' | 'local' }>();
    for (const e of events) {
      const m = (e.metadata ?? {}) as Meta;
      if (!m.requestId) continue;
      const s = songs.get(m.requestId) ?? songs.set(m.requestId, { businessId: e.businessId }).get(m.requestId)!;
      if (e.type === 'DOWNLOAD_COMPLETED') s.where = m.via === 'local' ? 'local' : 'cloud';
    }

    const empty = () => ({ blocked: 0, cloud: 0, local: 0, lost: 0 });
    const totals = empty();
    const per = new Map<string, ReturnType<typeof empty>>();
    for (const s of songs.values()) {
      const b = per.get(s.businessId) ?? per.set(s.businessId, empty()).get(s.businessId)!;
      for (const t of [totals, b]) {
        t.blocked++;
        t[s.where ?? 'lost']++;
      }
    }

    const count = (list: { businessId: string; _count: { _all: number } }[], id: string) => list.find((x) => x.businessId === id)?._count._all ?? 0;
    return {
      from,
      totals,
      businesses: businesses.map((b) => ({
        id: b.id,
        name: b.name,
        requests: count(requests, b.id),
        played: count(activity.filter((a) => a.type === 'PLAYBACK_STARTED'), b.id),
        scans: count(activity.filter((a) => a.type === 'QR_SCANNED'), b.id),
        sessions: count(sessions, b.id),
        ...(per.get(b.id) ?? empty()),
      })),
      alert: await this.cookieAlert(),
    };
  }
}
