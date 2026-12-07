import { Body, Controller, Get, Global, Headers, Module, Param, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth/auth';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.gateway';
import { YoutubeModule } from '../youtube/youtube.module';
import { YoutubeService } from '../youtube/youtube.service';
import { Mailer } from '../auth/mailer';
import { CookieAlertService } from './cookie-alert.service';
import { DownloadRange, DownloadStatsService } from './downloads.service';
import { EventsService } from './events.service';
import { MetricsService } from './metrics.service';
import { PlansService } from '../plans/plans.service';
import { Range, StatsService } from './stats.service';
import { RatingsService, StarsFilter } from './ratings.service';
import { SITE_EVENTS, SiteEventType, SiteService } from './site.service';

class SiteEventDto {
  // Las cuentas creadas las registra el servidor al crearse (no se aceptan desde el navegador)
  @IsIn(SITE_EVENTS.filter((t) => t !== 'TRIAL_SIGNUP' && t !== 'SIGNUP')) type: SiteEventType;
  @IsOptional() @IsString() @MaxLength(40) visitorId?: string;
  @IsOptional() @IsString() @MaxLength(20) page?: string;
  @IsOptional() @IsString() @MaxLength(80) source?: string;
}

/** La landing avisa visitas y clics (sin login). */
@Controller('site')
class SiteController {
  constructor(private site: SiteService) {}

  @Post('event')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async event(@Body() dto: SiteEventDto, @Headers('user-agent') ua = '') {
    await this.site.record({ ...dto, userAgent: ua });
    return { ok: true };
  }
}

/** Visitas a la landing y embudo de la prueba gratis (super admin). */
@Controller('super/site')
@UseGuards(AuthGuard)
@Roles('SUPER_ADMIN')
class SuperSiteController {
  constructor(private site: SiteService) {}

  @Get()
  get(@Query('range') range = '7d', @Query('tz') tz = '0') {
    const r = range === 'today' || range === '30d' ? range : '7d';
    return this.site.compute(r, Math.max(-840, Math.min(840, Number(tz) || 0)));
  }
}

const parseRange = (r: string): Range => (['yesterday', 'day', '7d', '30d'].includes(r) ? (r as Range) : 'today');

/** Estadisticas del establecimiento (dueno). El businessId sale del token, nunca del cliente. */
@Controller('admin/stats')
@UseGuards(AuthGuard)
@Roles('ADMIN')
class AdminStatsController {
  constructor(private stats: StatsService, private plans: PlansService) {}

  @Get()
  async get(@CurrentUser() u: AuthUser, @Query('range') range = 'today', @Query('tz') tz = '0', @Query('day') day?: string) {
    await this.plans.require(u.businessId!, 'stats');
    const r: Range = parseRange(range);
    const offset = Math.max(-840, Math.min(840, Number(tz) || 0));
    return this.stats.compute(u.businessId!, r, offset, day);
  }
}

/** Estadisticas de cualquier establecimiento o de todos juntos (super admin). `all` = toda la plataforma. */
@Controller('super/stats')
@UseGuards(AuthGuard)
@Roles('SUPER_ADMIN')
class SuperStatsController {
  constructor(private stats: StatsService) {}

  @Get(':businessId')
  get(@Param('businessId') businessId: string, @Query('range') range = 'today', @Query('tz') tz = '0', @Query('day') day?: string) {
    const r: Range = parseRange(range);
    const offset = Math.max(-840, Math.min(840, Number(tz) || 0));
    return this.stats.compute(businessId === 'all' ? undefined : businessId, r, offset, day);
  }
}

/** Calificaciones de la app (1 a 5 estrellas y comentario) que dejan los clientes desde la mesa (super admin). */
@Controller('super/ratings')
@UseGuards(AuthGuard)
@Roles('SUPER_ADMIN')
class SuperRatingsController {
  constructor(private ratings: RatingsService) {}

  @Get()
  get(@Query('business') business = 'all', @Query('stars') stars = '', @Query('comments') comments = '', @Query('page') page = '1') {
    const s: StarsFilter = stars === 'low' ? 'low' : /^[1-5]$/.test(stars) ? (Number(stars) as 1 | 2 | 3 | 4 | 5) : undefined;
    const id = business !== 'all' && /^[\w-]{1,40}$/.test(business) ? business : undefined;
    return this.ratings.list({ businessId: id, stars: s, onlyComments: comments === '1', page: Number(page) || 1 });
  }
}

/** Canciones bloqueadas, descargas (nube/local), uso por establecimiento y alerta de cookies (super admin). */
@Controller('super/downloads')
@UseGuards(AuthGuard)
@Roles('SUPER_ADMIN')
class SuperDownloadsController {
  constructor(private downloads: DownloadStatsService) {}

  @Get()
  get(@Query('range') range = '7d', @Query('tz') tz = '0') {
    const r: DownloadRange = range === 'today' || range === '30d' ? range : '7d';
    return this.downloads.compute(r, Math.max(-840, Math.min(840, Number(tz) || 0)));
  }

  @Get('alert')
  alert() {
    return this.downloads.cookieAlert();
  }
}

/** Salud tecnica de la plataforma (solo super admin). */
@Controller('super/metrics')
@UseGuards(AuthGuard)
@Roles('SUPER_ADMIN')
class SuperMetricsController {
  constructor(
    private metrics: MetricsService,
    private rt: RealtimeService,
    private yt: YoutubeService,
    private prisma: PrismaService,
  ) {}

  @Get()
  async get() {
    const t = Date.now();
    let db: { ok: boolean; ms: number } = { ok: true, ms: 0 };
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      db.ms = Date.now() - t;
    } catch {
      db = { ok: false, ms: Date.now() - t };
    }
    return {
      ...this.metrics.snapshot(),
      database: db,
      sockets: this.rt.stats(),
      youtube: this.yt.usage(),
    };
  }
}

@Global()
@Module({
  imports: [YoutubeModule],
  controllers: [AdminStatsController, SuperStatsController, SuperRatingsController, SuperSiteController, SiteController, SuperDownloadsController, SuperMetricsController],
  providers: [EventsService, MetricsService, StatsService, RatingsService, SiteService, DownloadStatsService, CookieAlertService, Mailer],
  exports: [EventsService, MetricsService, CookieAlertService, SiteService],
})
export class StatsModule {}
