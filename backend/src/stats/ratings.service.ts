import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const RATINGS_PAGE = 20;
/** 'low' = menos de 3 estrellas (las que traen comentario obligatorio). */
export type StarsFilter = 1 | 2 | 3 | 4 | 5 | 'low' | undefined;

/**
 * Calificaciones de la app que dejan los clientes al pedir canciones (evento FEEDBACK_SUBMITTED con scope 'app').
 * Las valoraciones viejas de "¿Cómo va tu noche?" no llevan scope y se quedan solo en las estadisticas del bar.
 */
@Injectable()
export class RatingsService {
  constructor(private prisma: PrismaService) {}

  async list(opts: { businessId?: string; stars: StarsFilter; onlyComments: boolean; page: number }) {
    // El tipo va como texto fijo (no como parametro): Postgres no compara el enum con un parametro de texto
    const app = Prisma.sql`e.type = 'FEEDBACK_SUBMITTED' AND e.metadata->>'scope' = 'app' AND e.metadata->>'rating' IN ('1','2','3','4','5')`;
    const biz = opts.businessId ? Prisma.sql`AND e."businessId" = ${opts.businessId}` : Prisma.empty;
    const stars =
      opts.stars === 'low' ? Prisma.sql`AND e.metadata->>'rating' IN ('1','2')`
      : opts.stars ? Prisma.sql`AND e.metadata->>'rating' = ${String(opts.stars)}`
      : Prisma.empty;
    const comments = opts.onlyComments ? Prisma.sql`AND coalesce(trim(e.metadata->>'comment'), '') <> ''` : Prisma.empty;
    const page = Math.min(500, Math.max(1, opts.page));

    const [groups, byBusiness, [{ n: total }], items] = await Promise.all([
      // Resumen del establecimiento elegido (o de todos): cuantas hay de cada estrella
      this.prisma.$queryRaw<{ rating: number; n: number; c: number; recent: number }[]>`
        SELECT (e.metadata->>'rating')::int AS rating, count(*)::int AS n,
               count(*) FILTER (WHERE coalesce(trim(e.metadata->>'comment'), '') <> '')::int AS c,
               count(*) FILTER (WHERE e."occurredAt" >= now() - interval '30 days')::int AS recent
        FROM "KaraokeEvent" e WHERE ${app} ${biz} GROUP BY 1`,
      // Por establecimiento: siempre de todos, para poder comparar y entrar a uno
      this.prisma.$queryRaw<{ id: string; name: string; n: number; avg: number; low: number; last: Date }[]>`
        SELECT e."businessId" AS id, b.name, count(*)::int AS n,
               round(avg((e.metadata->>'rating')::int), 1)::float AS avg,
               count(*) FILTER (WHERE e.metadata->>'rating' IN ('1','2'))::int AS low,
               max(e."occurredAt") AS last
        FROM "KaraokeEvent" e JOIN "Business" b ON b.id = e."businessId"
        WHERE ${app} GROUP BY 1, 2 ORDER BY n DESC, b.name LIMIT 200`,
      this.prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM "KaraokeEvent" e WHERE ${app} ${biz} ${stars} ${comments}`,
      this.prisma.$queryRaw<{ id: string; rating: number; comment: string | null; at: Date; business: string; table: string | null }[]>`
        SELECT e.id, (e.metadata->>'rating')::int AS rating, nullif(trim(e.metadata->>'comment'), '') AS comment,
               e."occurredAt" AS at, b.name AS business, t.name AS "table"
        FROM "KaraokeEvent" e
        JOIN "Business" b ON b.id = e."businessId"
        LEFT JOIN "Table" t ON t.id = e."tableId"
        WHERE ${app} ${biz} ${stars} ${comments}
        ORDER BY e."occurredAt" DESC, e.id DESC
        LIMIT ${RATINGS_PAGE} OFFSET ${(page - 1) * RATINGS_PAGE}`,
    ]);

    const dist = [1, 2, 3, 4, 5].map((s) => groups.find((g) => g.rating === s)?.n ?? 0);
    const count = dist.reduce((a, b) => a + b, 0);
    const recent = groups.reduce((a, g) => a + g.recent, 0);
    const avgOf = (sum: number, n: number) => (n ? Math.round((sum / n) * 10) / 10 : null);
    return {
      summary: {
        total: count,
        avg: avgOf(groups.reduce((a, g) => a + g.rating * g.n, 0), count),
        distribution: dist,
        withComment: groups.reduce((a, g) => a + g.c, 0),
        low: dist[0] + dist[1],
        last30: { total: recent, avg: avgOf(groups.reduce((a, g) => a + g.rating * g.recent, 0), recent) },
      },
      byBusiness,
      items,
      total,
      page,
      pageSize: RATINGS_PAGE,
    };
  }
}
