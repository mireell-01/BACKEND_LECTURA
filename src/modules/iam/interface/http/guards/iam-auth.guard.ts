import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { Actor } from '../../../domain/entities/identity';
import { SessionUseCases } from '../../../application/use-cases/session.use-cases';

export interface AuthenticatedRequest extends Request {
  actor?: Actor;
}
@Injectable()
export class IamAuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionUseCases) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match = header?.match(/^Bearer ([^\s]+)$/i);
    if (!match?.[1] || header!.length > 8192)
      throw new UnauthorizedException('Se requiere un token Bearer válido');
    request.actor = await this.sessions.authorize(match[1]);
    return true;
  }
}
export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Actor => {
    const actor = context.switchToHttp().getRequest<AuthenticatedRequest>().actor;
    if (!actor) throw new UnauthorizedException();
    return actor;
  },
);
