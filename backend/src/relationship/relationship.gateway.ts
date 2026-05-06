import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { CreateRelationshipDto } from '../relationship/dto/create-relationship.dto';
import { BlockUserDto, UnblockUserDto } from '../relationship/dto/block-user.dto';
import { RelationshipService } from '../relationship/relationship.service';
import { NotificationService } from '../notification/notification.service';
import { NotificationGateway as NotifGateway } from '../notification/notification.gateway';
import { NotificationType } from '../notification/entities/notification.entity';

// Map để lưu userId -> Set<socketId> (support multiple connections per user)
const userSockets = new Map<string, Set<string>>();

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/relationship',
})
export class RelationshipGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private logger = new Logger('RelationshipGateway');

  private userRoom(userId: string) {
    return this.server.to(`user:${userId}`);
  }

  constructor(
    private readonly relationshipService: RelationshipService,
    private readonly notificationService: NotificationService,
    private readonly notifGateway: NotifGateway,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const userId = client.handshake.query.userId as string;

      if (!userId) {
        this.logger.warn(`Client ${client.id} connected without userId`);
        client.disconnect();
        return;
      }

      // Join user room for Redis-backed cross-instance delivery.
      client.join(`user:${userId}`);

      // Store userId in client data for later use
      client.data.userId = userId;

      // Lưu mapping userId -> Set<socketId> (support multiple devices)
      if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
      }
      userSockets.get(userId)!.add(client.id);

      this.logger.log(`👥 Client ${client.id} connected as user ${userId}`);
    } catch (error) {
      this.logger.error(`Connection error for ${client.id}:`, error);
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const userId = client.data.userId || (client.handshake.query.userId as string);

      if (userId && userSockets.has(userId)) {
        const sockets = userSockets.get(userId)!;
        sockets.delete(client.id);

        // Only broadcast offline if no more connections for this user
        if (sockets.size === 0) {
          userSockets.delete(userId);

          // Update lastActive when user goes offline
          // const lastActive = new Date();
          // await this.userModel.findByIdAndUpdate(userId, {
          //     lastActive,
          // });
          // this.server.emit('user:offline', { userId, lastActive });
        }
      }
    } catch (error) {
      this.logger.error('Disconnect error:', error);
    }
  }

  //   Gửi lời mời kết bạn
  @SubscribeMessage('friend:request')
  async handleSendFriendRequest(
    @MessageBody() data: CreateRelationshipDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;

    this.logger.log(`🟢 [DEBUG] friend:request received from socket ${client.id}`);
    this.logger.log(`🟢 [DEBUG] client.data.userId: ${userId}`);
    this.logger.log(`🟢 [DEBUG] data: ${JSON.stringify(data)}`);

    if (!userId) {
      this.logger.warn('🔴 [DEBUG] User not authenticated - no userId');
      return { success: false, error: 'User not authenticated' };
    }

    try {
      this.logger.log(`🟢 [DEBUG] Calling addFriend(${data.userId}, ${data.friendId})`);
      await this.relationshipService.addFriend(data);
      this.logger.log('🟢 [DEBUG] addFriend success, fetching lists...');

      // Lấy data song song cho cả 2 người (tối ưu performance)
      const [sentForUserId, receivedForUserId, sentForFriendId, receivedForFriendId] =
        await Promise.all([
          this.relationshipService.getSentFriendRequests(data.userId.toString()),
          this.relationshipService.getReceivedFriendRequests(data.userId.toString()),
          this.relationshipService.getSentFriendRequests(data.friendId.toString()),
          this.relationshipService.getReceivedFriendRequests(data.friendId.toString()),
        ]);

      this.logger.log(`🟢 [DEBUG] sentForUserId: ${sentForUserId?.length || 0} items`);
      this.logger.log(`🟢 [DEBUG] receivedForFriendId: ${receivedForFriendId?.length || 0} items`);

      // Gửi cho người A (userId)
      this.userRoom(data.userId.toString()).emit('friend:sent', sentForUserId);
      this.userRoom(data.userId.toString()).emit('friend:received', receivedForUserId);

      // Gửi cho người B (friendId)
      this.userRoom(data.friendId.toString()).emit('friend:sent', sentForFriendId);
      this.userRoom(data.friendId.toString()).emit('friend:received', receivedForFriendId);

      const latestSenderInfo = receivedForFriendId.find((u: any) => u._id.toString() === data.userId.toString()) || null;
      this.userRoom(data.friendId.toString()).emit('friend:new_request', {
        message: `${latestSenderInfo ? (latestSenderInfo.firstName + ' ' + latestSenderInfo.lastName) : 'Ai đó'} đã gửi cho bạn một lời mời kết bạn`,
        sender: latestSenderInfo
      });

      // ── Notification FRIEND_REQUEST ──
      try {
        const senderName = latestSenderInfo ? `${latestSenderInfo.firstName} ${latestSenderInfo.lastName}`.trim() : 'Ai đó';
        const notif = await this.notificationService.create({
          recipientId: data.friendId.toString(),
          senderId: data.userId.toString(),
          type: NotificationType.FRIEND_REQUEST,
          title: 'Lời mời kết bạn',
          message: `${senderName} đã gửi cho bạn một lời mời kết bạn`,
        });
        this.notifGateway.sendNotificationToUser(data.friendId.toString(), notif);
        const count = await this.notificationService.getUnreadCount(data.friendId.toString());
        this.notifGateway.sendUnreadCountToUser(data.friendId.toString(), count);
      } catch (notifErr) {
        this.logger.error('Failed to create friend request notification', notifErr);
      }

      this.logger.log(`🟢 [DEBUG] Events emitted to rooms: ${data.userId} and ${data.friendId}`);

      return { success: true };
    } catch (err: any) {
      this.logger.error(`🔴 [DEBUG] Failed to send friend request: ${err.message}`, err.stack);
      return { success: false, error: err.message || 'Failed to send friend request' };
    }
  }

  //  Hủy hoặc từ chối lời mời kết bạn
  @SubscribeMessage('friend:cancel')
  async handleCancelOrRejectedRequest(
    @MessageBody() data: CreateRelationshipDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;

    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.relationshipService.updateStatusRelationship(
        data.userId.toString(),
        data.friendId.toString(),
        data.status || ''
      );

      // Lấy data song song cho cả 2 người (tối ưu performance)
      const [
        sentForUserId,
        receivedForUserId,
        friendsForUserId,
        sentForFriendId,
        receivedForFriendId,
        friendsForFriendId,
      ] = await Promise.all([
        this.relationshipService.getSentFriendRequests(data.userId.toString()),
        this.relationshipService.getReceivedFriendRequests(data.userId.toString()),
        this.relationshipService.getFriendsList(data.userId.toString()),
        this.relationshipService.getSentFriendRequests(data.friendId.toString()),
        this.relationshipService.getReceivedFriendRequests(data.friendId.toString()),
        this.relationshipService.getFriendsList(data.friendId.toString()),
      ]);

      // Gửi cho người A (userId)
      this.userRoom(data.userId.toString()).emit('friend:sent', sentForUserId);
      this.userRoom(data.userId.toString()).emit('friend:received', receivedForUserId);
      this.userRoom(data.userId.toString()).emit('friend:friends', friendsForUserId);

      // Gửi cho người B (friendId)
      this.userRoom(data.friendId.toString()).emit('friend:sent', sentForFriendId);
      this.userRoom(data.friendId.toString()).emit('friend:received', receivedForFriendId);
      this.userRoom(data.friendId.toString()).emit('friend:friends', friendsForFriendId);

      return { success: true };
    } catch (err: any) {
      this.logger.error('Failed to cancel friend request', err);
      return { success: false, error: err.message || 'Failed to cancel friend request' };
    }
  }

  //   Gửi lời mời kết bạn
  @SubscribeMessage('friend:accept')
  async handleAcceptRequest(
    @MessageBody() data: CreateRelationshipDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;

    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.relationshipService.acceptFriend(data.userId.toString(), data.friendId.toString());

      // Lấy data song song cho cả 2 người (tối ưu performance)
      const [
        sentForUserId,
        receivedForUserId,
        friendsForUserId,
        sentForFriendId,
        receivedForFriendId,
        friendsForFriendId,
      ] = await Promise.all([
        this.relationshipService.getSentFriendRequests(data.userId.toString()),
        this.relationshipService.getReceivedFriendRequests(data.userId.toString()),
        this.relationshipService.getFriendsList(data.userId.toString()),
        this.relationshipService.getSentFriendRequests(data.friendId.toString()),
        this.relationshipService.getReceivedFriendRequests(data.friendId.toString()),
        this.relationshipService.getFriendsList(data.friendId.toString()),
      ]);

      // Gửi cho người A (userId)
      this.userRoom(data.userId.toString()).emit('friend:sent', sentForUserId);
      this.userRoom(data.userId.toString()).emit('friend:received', receivedForUserId);
      this.userRoom(data.userId.toString()).emit('friend:friends', friendsForUserId);

      // Gửi cho người B (friendId)
      this.userRoom(data.friendId.toString()).emit('friend:sent', sentForFriendId);
      this.userRoom(data.friendId.toString()).emit('friend:received', receivedForFriendId);
      this.userRoom(data.friendId.toString()).emit('friend:friends', friendsForFriendId);

      const latestSenderInfo = friendsForFriendId.find((u: any) => u._id.toString() === data.userId.toString()) || null;
      this.userRoom(data.friendId.toString()).emit('friend:request_accepted', {
        message: `${latestSenderInfo ? (latestSenderInfo.firstName + ' ' + latestSenderInfo.lastName) : 'Ai đó'} đã chấp nhận lời mời kết bạn của bạn`,
        sender: latestSenderInfo
      });

      // ── Notification FRIEND_ACCEPTED ──
      try {
        const accepterName = latestSenderInfo ? `${latestSenderInfo.firstName} ${latestSenderInfo.lastName}`.trim() : 'Ai đó';
        // Thông báo cho người gửi request ban đầu (friendId)
        const notif = await this.notificationService.create({
          recipientId: data.friendId.toString(),
          senderId: data.userId.toString(),
          type: NotificationType.FRIEND_ACCEPTED,
          title: 'Chấp nhận kết bạn',
          message: `${accepterName} đã chấp nhận lời mời kết bạn của bạn`,
        });
        this.notifGateway.sendNotificationToUser(data.friendId.toString(), notif);
        const count = await this.notificationService.getUnreadCount(data.friendId.toString());
        this.notifGateway.sendUnreadCountToUser(data.friendId.toString(), count);
      } catch (notifErr) {
        this.logger.error('Failed to create friend accepted notification', notifErr);
      }

      return { success: true };
    } catch (err: any) {
      this.logger.error('Failed to accept friend request', err);
      return { success: false, error: err.message || 'Failed to accept friend request' };
    }
  }

  // ==================== BLOCK USER EVENTS ====================

  // Block user event
  @SubscribeMessage('user:block')
  async handleBlockUser(@MessageBody() data: BlockUserDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;

    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const blockType = data.blockType || 'MESSAGE_ONLY';
      const result = await this.relationshipService.blockUser(
        data.userId,
        data.blockedUserId,
        blockType
      );

      // Notify người block - cập nhật danh sách blocked users
      const blockedUsers = await this.relationshipService.getBlockedUsers(data.userId);
      this.userRoom(data.userId).emit('user:blocked-list', blockedUsers);

      // Notify người bị block
      this.userRoom(data.blockedUserId).emit('user:you-are-blocked', {
        blockedBy: data.userId,
        blockType: blockType,
      });

      // Nếu FULL_BLOCK thì cập nhật danh sách bạn bè cho cả 2
      if (blockType === 'FULL_BLOCK') {
        const [friendsUserId, friendsBlockedUser] = await Promise.all([
          this.relationshipService.getFriendsList(data.userId),
          this.relationshipService.getFriendsList(data.blockedUserId),
        ]);

        this.userRoom(data.userId).emit('friend:friends', friendsUserId);
        this.userRoom(data.blockedUserId).emit('friend:friends', friendsBlockedUser);
      }

      return { success: true, blockType };
    } catch (err: any) {
      this.logger.error('Failed to block user', err);
      return { success: false, error: err.message || 'Failed to block user' };
    }
  }

  // Unblock user event
  @SubscribeMessage('user:unblock')
  async handleUnblockUser(@MessageBody() data: UnblockUserDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;

    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.relationshipService.unblockUser(data.userId, data.unblockedUserId);

      // Notify người unblock - cập nhật danh sách blocked users
      const blockedUsers = await this.relationshipService.getBlockedUsers(data.userId);
      this.userRoom(data.userId).emit('user:blocked-list', blockedUsers);

      // Notify người được unblock
      this.userRoom(data.unblockedUserId).emit('user:you-are-unblocked', {
        unblockedBy: data.userId,
      });

      return { success: true };
    } catch (err: any) {
      this.logger.error('Failed to unblock user', err);
      return { success: false, error: err.message };
    }
  }
}
