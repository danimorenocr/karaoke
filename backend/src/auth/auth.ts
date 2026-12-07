import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthUser {
  id: string;
  role: Role;
  businessId: string | null;
  name: string;
}

export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);
/** Rutas que un establecimiento suspendido si puede usar (las de la pantalla de pago). */
export const AllowSuspended = () => SetMetadata('allowSuspended', true);
export const SUSPENDED_MSG = 'Establecimiento suspendido';
/** El establecimiento no puede operar: suspendido o con la suscripcion vencida. */
export const isSuspended = (b?: { status: string; paidUntil: Date | null } | null) =>
  !!b && (b.status !== 'ACTIVE' || (!!b.paidUntil && b.paidUntil < new Date()));
/** Contenido del JWT: id del usuario y version de sesion (ver User.tokenVersion). */
export const sessionPayload = (u: { id: string; tokenVersion: number }) => ({ sub: u.id, v: u.tokenVersion });
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);

/** Valida el JWT, recarga el usuario y comprueba rol y estado del establecimiento. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwt: JwtService,
    private prisma: PrismaService,
    private reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const header: string = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException('Falta el token');
    const allowSuspended =
      this.reflector.get<boolean>('allowSuspended', ctx.getHandler()) ?? this.reflector.get<boolean>('allowSuspended', ctx.getClass());
    const user = await this.verify(token, !!allowSuspended);
    req.user = user;
    const roles =
      this.reflector.get<Role[]>('roles', ctx.getHandler()) ?? this.reflector.get<Role[]>('roles', ctx.getClass());
    if (roles?.length && !roles.includes(user.role)) throw new ForbiddenException('Sin permisos');
    return true;
  }

  async verify(token: string, allowSuspended = false): Promise<AuthUser> {
    let payload: { sub: string; v?: number };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Token invalido');
    }
    const u = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { business: { select: { status: true, paidUntil: true } } },
    });
    if (!u || !u.active) throw new UnauthorizedException('Usuario inactivo');
    // Sesion emitida antes del ultimo cambio de contrasena: ya no vale (los tokens viejos sin "v" cuentan como 0)
    if ((payload.v ?? 0) !== u.tokenVersion) throw new UnauthorizedException('Tu sesion se cerro. Inicia sesion de nuevo');
    if (!allowSuspended && isSuspended(u.business)) throw new ForbiddenException(SUSPENDED_MSG);
    return { id: u.id, role: u.role, businessId: u.businessId, name: u.name };
  }
}
