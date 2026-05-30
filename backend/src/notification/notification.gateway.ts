import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

// Map userId -> Set<socketId>
const userSockets = new Map<string, Set<string>>();

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/notifications',
})
export class NotificationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private logger = new Logger('NotificationGateway');

  async handleConnection(client: Socket) {
    try {
      const userId = client.handshake.query.userId as string;

      if (!userId) {
        this.logger.warn(`Client ${client.id} connected without userId`);
        client.disconnect();
        return;
      }

      client.data.userId = userId;
      client.join(`user:${userId}`);

      if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
      }
      userSockets.get(userId)!.add(client.id);

      this.logger.log(`🔔 Client ${client.id} connected to notifications as user ${userId}`);
    } catch (error) {
      this.logger.error('Notification connection error:', error);
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const userId = client.data.userId || (client.handshake.query.userId as string);

      if (userId && userSockets.has(userId)) {
        const sockets = userSockets.get(userId)!;
        sockets.delete(client.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
        }
      }

      this.logger.log(`🔔 Client ${client.id} disconnected from notifications`);
    } catch (error) {
      this.logger.error('Notification disconnect error:', error);
    }
  }

  /**
   * Gửi notification realtime tới user.
   * Được gọi từ NotificationService hoặc các module khác.
   */
  sendNotificationToUser(userId: string, notification: any) {
    this.server.to(`user:${userId}`).emit('newNotification', notification);
    this.logger.debug(`📨 Sent notification to user ${userId}: ${notification.type}`);
  }

  /**
   * Cập nhật badge count cho user.
   */
  sendUnreadCountToUser(userId: string, count: number) {
    this.server.to(`user:${userId}`).emit('unreadCountUpdate', { count });
  }
}
