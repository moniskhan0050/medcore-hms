import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { env } from '../../common/env';
import type { AccessPayload } from '../../common/jwt-auth.guard';

function cookieValue(header: string | undefined, name: string): string | undefined {
  return header
    ?.split(';')
    .map((p) => p.trim().split('='))
    .find(([k]) => k === name)?.[1];
}

/** Socket.IO gateway: each socket joins `user:<id>` and `hospital:<id>` rooms after JWT verification. */
@WebSocketGateway({ path: '/socket.io', cors: { origin: env.corsOrigins, credentials: true } })
export class NotificationsGateway implements OnGatewayConnection {
  private readonly logger = new Logger('Realtime');
  @WebSocketServer() server: Server;

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      cookieValue(client.handshake.headers.cookie, 'at');
    try {
      if (!token) throw new Error('missing token');
      const payload = await this.jwt.verifyAsync<AccessPayload>(decodeURIComponent(token), { secret: env.jwtAccessSecret });
      await client.join(`user:${payload.sub}`);
      if (payload.hid) await client.join(`hospital:${payload.hid}`);
    } catch {
      this.logger.debug('Rejected unauthenticated socket');
      client.disconnect(true);
    }
  }

  emitToUsers(userIds: string[], event: string, payload: unknown) {
    if (!this.server || !userIds.length) return;
    this.server.to(userIds.map((id) => `user:${id}`)).emit(event, payload);
  }
}
