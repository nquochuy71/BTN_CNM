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

import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReactMessageDto } from './dto/react-message.dto';
import { EditMessageDto } from './dto/edit-message.dto';
import { ChangeQuickReactionDto } from './dto/change-quick-reaction';
import { ChangeThemeDto } from './dto/change-theme.dto';
import { RecallMessageDto, RecallType } from './dto/recall-message.dto';
import { MarkReadDto } from './dto/mark-read.dto';
import { Message, MessageDocument, MessageType } from './entities/message.entity';
import { ConversationService } from '../conversation/conversation.service';
import { Account, AccountDocument } from '../account/entities/account.entity';
import { ChatService } from './chat.service';
import { CreateMessageDto } from './dto/create-message.dto';
import {
  MuteConversationDto,
  UpdateNicknameDto,
} from '../conversation/dto/update-conversation.dto';
import { ClientProxy } from '@nestjs/microservices';
import { Inject, forwardRef } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

// Map để lưu userId -> Set<socketId> (support multiple connections per user)
const userSockets = new Map<string, Set<string>>();
const socketLoginNonces = new Map<string, string>();

// ============ VIDEO CALL INTERFACES ============
interface CallPayload {
  toUserId: string;
  offer: any;
  conversationId: string;
}

interface AnswerPayload {
  toUserId: string;
  answer: any;
  conversationId: string;
}

interface IceCandidatePayload {
  toUserId: string;
  candidate: any;
  conversationId: string;
}

type PendingCallData = { fromUserId: string; offer: any; conversationId: string; timestamp: number };

// Store pending calls for persistence on reload
const pendingCalls = new Map<string, PendingCallData>();

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;
  private logger = new Logger('ChatGateway');

  // Map to store broadcaster ID for each livestream
  private livestreamBroadcasters = new Map<string, string>(); // postId -> broadcasterId
  // Map to store viewer IDs for each livestream
  private livestreamViewers = new Map<string, Set<string>>(); // postId -> Set of viewer userIds

  constructor(
    private readonly conversationService: ConversationService,
    private readonly chatService: ChatService,
    @InjectModel(Account.name) private accountModel: Model<AccountDocument>,
    @InjectModel(Message.name) private messageModel: Model<MessageDocument>,
    @Inject('AI_SERVICE') private readonly aiClient: ClientProxy,
    private readonly redisService: RedisService
  ) {}

  private readonly pendingCallTtlSeconds = 45;
  private readonly livestreamTtlSeconds = 60 * 60 * 6;

  // Helper: Get user profile (name + avatar) for call notifications
  private async getSenderProfile(userId: string): Promise<{ name: string; avatar: string }> {
    try {
      const user = await this.accountModel.findById(userId).select('firstName lastName avatar');
      if (user) {
        return {
          name: `${user.firstName} ${user.lastName}`.trim(),
          avatar: user.avatar || '',
        };
      }
    } catch (err) {
      this.logger.error('Failed to get user profile:', err);
    }
    return { name: 'Người dùng', avatar: '' };
  }

  // Helper: Get user display name
  private async getUserDisplayName(userId: string): Promise<string> {
    const profile = await this.getSenderProfile(userId);
    return profile.name;
  }

  // Helper: Send system message
  private async sendSystemMessage(conversationId: string, content: string) {
    try {
      const systemMsg = await this.chatService.sendSystemMessage(conversationId, content);
      this.server.to(`room:${conversationId}`).emit('message:new', systemMsg);
    } catch (err) {
      this.logger.error('Failed to send system message:', err);
    }
  }

  private emitQuickReactionUpdated(conversationId: string, quickReactionEmoji: string) {
    const payload = {
      conversationId,
      quickReactionEmoji,
    };

    this.server.to(`room:${conversationId}`).emit('conversation:quick-reaction:updated', payload);
    this.server.to(`room:${conversationId}`).emit('conversation:quickReactionUpdated', payload);
  }

  private emitThemeUpdated(conversationId: string, themeId: string) {
    const payload = {
      conversationId,
      themeId,
    };

    this.server.to(`room:${conversationId}`).emit('conversation:theme:updated', payload);
    this.server.to(`room:${conversationId}`).emit('conversation:themeUpdated', payload);
  }

  private getParticipantUserId(participant: any): string {
    return participant?.user?._id?.toString?.() || participant?.user?.toString?.() || '';
  }

  private serializeUnreadCount(unreadCount: any): Record<string, number> {
    if (!unreadCount) return {};
    if (typeof unreadCount.toObject === 'function') {
      return unreadCount.toObject();
    }
    if (unreadCount instanceof Map) {
      return Object.fromEntries(unreadCount.entries());
    }
    if (typeof unreadCount === 'object') {
      return { ...unreadCount };
    }
    return {};
  }

  private emitToUser(userId: string, event: string, payload: any) {
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  private pendingCallKey(userId: string) {
    return `chat:pending-call:${userId}`;
  }

  private livestreamBroadcasterKey(postId: string) {
    return `chat:livestream:broadcaster:${postId}`;
  }

  private livestreamViewersKey(postId: string) {
    return `chat:livestream:viewers:${postId}`;
  }

  private async setPendingCall(userId: string, pendingCall: PendingCallData): Promise<void> {
    pendingCalls.set(userId, pendingCall);
    await this.redisService.setJson(
      this.pendingCallKey(userId),
      pendingCall,
      this.pendingCallTtlSeconds
    );
  }

  private async getPendingCall(userId: string): Promise<PendingCallData | null> {
    const sharedCall = await this.redisService.getJson<PendingCallData>(this.pendingCallKey(userId));
    return sharedCall || pendingCalls.get(userId) || null;
  }

  private async deletePendingCall(userId: string): Promise<void> {
    pendingCalls.delete(userId);
    await this.redisService.deleteKey(this.pendingCallKey(userId));
  }

  private async setLivestreamBroadcaster(postId: string, userId: string): Promise<void> {
    this.livestreamBroadcasters.set(postId, userId);
    await this.redisService.setJson(
      this.livestreamBroadcasterKey(postId),
      userId,
      this.livestreamTtlSeconds
    );
  }

  private async getLivestreamBroadcaster(postId: string): Promise<string | null> {
    const sharedBroadcaster = await this.redisService.getJson<string>(
      this.livestreamBroadcasterKey(postId)
    );
    return sharedBroadcaster || this.livestreamBroadcasters.get(postId) || null;
  }

  private async deleteLivestreamBroadcaster(postId: string): Promise<void> {
    this.livestreamBroadcasters.delete(postId);
    await this.redisService.deleteKey(this.livestreamBroadcasterKey(postId));
  }

  private async addLivestreamViewer(postId: string, userId: string): Promise<void> {
    if (!this.livestreamViewers.has(postId)) {
      this.livestreamViewers.set(postId, new Set());
    }
    this.livestreamViewers.get(postId)!.add(userId);
    await this.redisService.addSetMembers(
      this.livestreamViewersKey(postId),
      [userId],
      this.livestreamTtlSeconds
    );
  }

  private async removeLivestreamViewer(postId: string, userId: string): Promise<void> {
    this.livestreamViewers.get(postId)?.delete(userId);
    await this.redisService.removeSetMember(this.livestreamViewersKey(postId), userId);
  }

  private async getLivestreamViewerCount(postId: string): Promise<number> {
    const sharedViewers = await this.redisService.getSetMembers(this.livestreamViewersKey(postId));
    if (sharedViewers.length > 0) return sharedViewers.length;
    return this.livestreamViewers.get(postId)?.size || 0;
  }

  private async deleteLivestreamViewers(postId: string): Promise<void> {
    this.livestreamViewers.delete(postId);
    await this.redisService.deleteKey(this.livestreamViewersKey(postId));
  }

  private joinUserSocketsToConversationRoom(userId: string, conversationId: string) {
    this.server.in(`user:${userId}`).socketsJoin(`room:${conversationId}`);
  }

  private getGroupCallRoom(conversationId: string) {
    return `group-call:${conversationId}`;
  }

  private async getGroupCallParticipantIds(conversationId: string): Promise<string[]> {
    const sockets = await this.server.in(this.getGroupCallRoom(conversationId)).fetchSockets();
    return Array.from(
      new Set(
        sockets
          .map((socket) => socket.data?.userId || socket.handshake.query?.userId)
          .filter(Boolean)
          .map((id) => String(id))
      )
    );
  }

  private async hasUserSocket(userId: string): Promise<boolean> {
    const localSockets = userSockets.get(userId);
    if (localSockets && localSockets.size > 0) return true;

    try {
      const sockets = await this.server.in(`user:${userId}`).fetchSockets();
      return sockets.length > 0;
    } catch {
      return false;
    }
  }

  async handleConnection(client: Socket) {
    try {
      const userId = client.handshake.query.userId as string;
      const loginNonce = client.handshake.query.loginNonce as string;

      this.logger.log(
        `Client connected: ${client.id} with userId: ${userId} nonce: ${loginNonce || 'none'}`
      );

      if (!userId) {
        this.logger.warn(`Client ${client.id} connected without userId`);
        client.disconnect();
        return;
      }

      // Store userId and loginNonce in client data for later use
      client.data.userId = userId;
      client.data.loginNonce = loginNonce;
      socketLoginNonces.set(client.id, loginNonce || '');

      // Check across all backend instances before registering this socket locally.
      const isFirstConnection = !(await this.hasUserSocket(userId));

      // REAL-TIME SESSION KICK across all backend instances.
      // The Redis Socket.IO adapter delivers this to sockets connected to other EC2 nodes too.
      if (loginNonce) {
        this.server.to(`user:${userId}`).emit('session:force-logout', {
          reason: 'Tài khoản đã được đăng nhập trên thiết bị khác.',
          newNonce: loginNonce,
        });
      }

      // Lưu mapping userId -> Set<socketId> (support multiple devices)
      if (!userSockets.has(userId)) {
        userSockets.set(userId, new Set());
      }
      userSockets.get(userId)!.add(client.id);

      // Join user vào room của chính họ
      client.join(`user:${userId}`);

      // If first connection, update status to ACTIVE
      if (isFirstConnection) {
        await this.accountModel.findByIdAndUpdate(userId, {
          status: 'ACTIVE',
          lastLogin: new Date(),
        });

        // Broadcast to all users that this user is now online
        this.server.emit('user:online', {
          userId,
          status: 'ACTIVE',
          lastLogin: new Date(),
        });

        this.logger.log(`User ${userId} is now ONLINE`);
      }

      // Join user vào tất cả conversations của họ
      const conversations = await this.conversationService.findConversationByUserId(userId);
      const roomIds: string[] = [];
      conversations.forEach((conv) => {
        const roomId = `room:${conv._id.toString()}`;
        client.join(roomId);
        roomIds.push(roomId);
      });
      if (roomIds.length > 0) {
        this.logger.log(
          `User ${userId} joined ${roomIds.length} conversation room(s): ${roomIds.slice(0, 5).join(', ')}${roomIds.length > 5 ? '...' : ''}`
        );
      }

      // CHECK PENDING CALLS (Persistence)
      const pendingCall = await this.getPendingCall(userId);
      if (pendingCall) {
        // Check expiry (e.g. 45 seconds)
        if (Date.now() - pendingCall.timestamp < 45000) {
          const callerProfile = await this.getSenderProfile(pendingCall.fromUserId);
          client.emit('call:incoming', {
            fromUserId: pendingCall.fromUserId,
            callerName: callerProfile.name,
            callerAvatar: callerProfile.avatar,
            offer: pendingCall.offer,
            conversationId: pendingCall.conversationId,
          });
          this.logger.log(`Re-emitted pending call to ${userId}`);
        } else {
          await this.deletePendingCall(userId);
        }
      }
    } catch (error) {
      this.logger.error('Connection error:', error);
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const userId = client.data.userId || (client.handshake.query.userId as string);
      socketLoginNonces.delete(client.id);

      if (userId && userSockets.has(userId)) {
        const sockets = userSockets.get(userId)!;
        sockets.delete(client.id);

        // Only update status to offline if no more connections for this user across all EC2 nodes
        if (sockets.size === 0) {
          userSockets.delete(userId);

          if (await this.hasUserSocket(userId)) {
            return;
          }

          // Update status to DEACTIVE and lastActive
          const lastActive = new Date();
          await this.accountModel.findByIdAndUpdate(userId, {
            status: 'DEACTIVE',
            lastActive,
          });

          // Broadcast to all users that this user is now offline
          this.server.emit('user:offline', {
            userId,
            status: 'DEACTIVE',
            lastActive,
          });

          this.logger.log(`User ${userId} is now OFFLINE`);
        }
      }
    } catch (error) {
      this.logger.error('Disconnect error:', error);
    }
  }

  @SubscribeMessage('room')
  async handleJoinConversation(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    const canJoinConversation = await this.conversationService.isUserInConversation(
      data.conversationId,
      userId
    );
    if (!canJoinConversation) {
      client.leave(`room:${data.conversationId}`);
      return { success: false, error: 'User is not allowed in this conversation' };
    }

    client.join(`room:${data.conversationId}`);
    return { success: true };
  }

  @SubscribeMessage('message')
  async handleSendMessage(
    @MessageBody() data: CreateMessageDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;

    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const conversationId = data.conversationId?.toString?.() || String(data.conversationId || '');
      if (!Types.ObjectId.isValid(conversationId)) {
        return { success: false, error: 'Conversation ID không hợp lệ' };
      }

      const conversation = await this.conversationService.findById(conversationId);

      if (!conversation) {
        return { success: false, error: 'Conversation not found' };
      }

      // Check if user is kicked or left
      const senderParticipant = conversation.participants.find(
        (p: any) => p.user._id.toString() === userId.toString()
      );

      if (!senderParticipant || senderParticipant.kickedAt || senderParticipant.leftAt) {
        client.leave(`room:${conversationId}`);
        return {
          success: false,
          error: 'You are not allowed to send messages in this conversation',
        };
      }

      if (conversation.isBlocked) {
        return {
          success: false,
          error: 'Cuộc trò chuyện đã bị chặn, không thể gửi tin nhắn',
          isBlocked: true,
        };
      }

      if (conversation.type === 'GROUP' && conversation.settings?.onlyAdminCanChat) {
        const isCreator = conversation.creator?.toString() === userId.toString();
        const isAdmin = Boolean(senderParticipant?.isAdmin);
        if (!isCreator && !isAdmin) {
          return {
            success: false,
            error: 'Chỉ quản trị viên mới có thể gửi tin nhắn trong nhóm này',
            onlyAdminCanChat: true,
          };
        }
      }

      const messagePayload: CreateMessageDto = {
        ...data,
        conversationId: new Types.ObjectId(conversationId) as any,
        senderId: new Types.ObjectId(userId) as any,
        content: data.content || (data.type === MessageType.POST ? 'Đã chia sẻ bài viết' : ''),
      };

      if (data.type === MessageType.POST) {
        const postId = data.postId?.toString?.() || String(data.postId || '');
        if (!Types.ObjectId.isValid(postId)) {
          return { success: false, error: 'Bài viết chia sẻ không hợp lệ' };
        }
        messagePayload.postId = new Types.ObjectId(postId) as any;
      }

      const savedMessage = await this.chatService.sendMessage(messagePayload);

      const populatedSavedMessage = await this.messageModel
        .findById(savedMessage._id)
        .populate('replyTo', 'content type senderId attachments createdAt')
        .populate('senderId', 'firstName lastName username avatar role')
        .populate('originalSenderId', '_id firstName lastName avatar')
        .populate({
          path: 'postId',
          select: '_id content media userId createdAt totalReacts totalComments totalShares privacy',
          populate: { path: 'userId', select: '_id firstName lastName username avatar' },
        })
        .lean();

      // Increment unread count BEFORE emitting
      const updatedUnreadCount = await this.conversationService.incrementUnreadCount(
        conversationId,
        userId
      );

      // Populate replyTo if present
      let populatedReplyTo:
        | {
            _id: Types.ObjectId;
            content: string;
            type: string;
            senderId: Types.ObjectId;
            attachments: any;
            createdAt: Date;
          }
        | undefined = undefined;
      if (savedMessage.replyTo) {
        const replyMessage = await this.chatService.findOne(savedMessage.replyTo.toString());
        if (replyMessage) {
          populatedReplyTo = {
            _id: replyMessage._id,
            content: replyMessage.content,
            type: replyMessage.type,
            senderId: replyMessage.senderId,
            attachments: replyMessage?.attachments as any,
            createdAt: replyMessage.createdAt,
          };
        }
      }

      // Populate originalSenderId for forwarded messages
      let populatedOriginalSender: any = undefined;
      if (savedMessage.isForwarded && savedMessage.originalSenderId) {
        const origUser = await this.accountModel
          .findById(savedMessage.originalSenderId)
          .select('_id firstName lastName avatar')
          .lean();
        if (origUser) {
          populatedOriginalSender = origUser;
        }
      }

      const messageToEmit = {
        ...(populatedSavedMessage || savedMessage.toObject()),
        conversationId,
        _unreadCount: this.serializeUnreadCount(updatedUnreadCount?.unreadCount),
        ...(populatedReplyTo ? { replyTo: populatedReplyTo } : {}),
        ...(populatedOriginalSender ? { originalSenderId: populatedOriginalSender } : {}),
      };

      // Only emit to active participants
      const activeParticipants = conversation.participants.filter(
        (p: any) => !p.kickedAt && !p.leftAt
      );

      activeParticipants.forEach((participant: any) => {
        const participantId = participant.user._id.toString();
        const isMuted = conversation.mutedBy?.some((id: any) => id.toString() === participantId);

        const messageWithMuted = {
          ...messageToEmit,
          isMuted: isMuted ? true : false,
        };

        this.emitToUser(participantId, 'message:new', messageWithMuted);
      });

      // Auto-mark message as DELIVERED if any non-sender participant is online
      const senderId = userId;
      const hasOnlineRecipient = await Promise.any(
        activeParticipants
          .map((p: any) => p.user._id.toString())
          .filter((pid: string) => pid !== senderId)
          .map(async (pid: string) => {
            if (await this.hasUserSocket(pid)) return true;
            throw new Error('offline');
          })
      ).catch(() => false);
      if (hasOnlineRecipient && savedMessage._id) {
        await this.chatService.updateMessageStatus(savedMessage._id.toString(), 'DELIVERED');
        // Notify sender about delivery
        this.emitToUser(senderId, 'message:status:updated', {
          messageId: savedMessage._id.toString(),
          conversationId,
          status: 'DELIVERED',
        });
      }

      // Parse mentions from message content and emit mention notifications
      const mentionRegex = /@\[([^\]:]+):([^\]]+)\]/g;
      const content = data.content || '';
      let mentionMatch: RegExpExecArray | null;
      const mentionedUserIds = new Set<string>();

      while ((mentionMatch = mentionRegex.exec(content)) !== null) {
        const mentionId = mentionMatch[1];
        if (mentionId === 'ALL') {
          // @All — notify all participants except sender
          activeParticipants.forEach((p: any) => {
            const pid = p.user._id.toString();
            if (pid !== userId) mentionedUserIds.add(pid);
          });
        } else {
          if (mentionId !== userId) mentionedUserIds.add(mentionId);
        }
      }

      if (mentionedUserIds.size > 0) {
        const senderProfile = await this.getSenderProfile(userId);
        const convName = conversation.nickname || senderProfile.name;

        mentionedUserIds.forEach((mentionedId) => {
          this.emitToUser(mentionedId, 'mention:new', {
            conversationId: data.conversationId.toString(),
            messageId: savedMessage._id.toString(),
            senderId: userId,
            senderName: senderProfile.name,
            senderAvatar: senderProfile.avatar,
            conversationName: convName,
            content: content,
            isGroup: conversation.type === 'GROUP',
          });
        });
      }

      await this.conversationService.updateLastMessage(
        conversationId,
        savedMessage._id.toString()
      );

      // AI Logic: Detect /ai command or check if recipient is AI Bot
      const isAiCommand = data.content?.startsWith('/ai ');
      const aiBotParticipant = conversation.participants.find(
        (p: any) => p.user?.role === 'BOT' || p.user?.username === 'ai_assistant'
      );
      const isDirectChatWithAi =
        conversation.type === 'PRIVATE' &&
        aiBotParticipant &&
        (aiBotParticipant.user as any)._id?.toString() !== userId;

      if (isAiCommand || isDirectChatWithAi) {
        const prompt = isAiCommand ? data.content.replace('/ai ', '').trim() : data.content;
        this.aiClient.emit('process_ai_chat', {
          conversationId,
          prompt: prompt,
          senderId: userId,
        });
      }

      return { success: true, message: savedMessage };
    } catch (err) {
      this.logger.error('Failed to save message', err);
      return { success: false, error: 'Failed to save message' };
    }
  }

  // Get online status of a specific user
  @SubscribeMessage('user:status')
  async handleGetUserStatus(
    @MessageBody() data: { userId: string },
    @ConnectedSocket() client: Socket
  ) {
    let user;
    try {
      user = await this.accountModel
        .findById(data.userId)
        .select('lastActive showActivityStatus')
        .lean();
    } catch (e) {
      this.logger.error('Failed to get user', e);
    }

    // If user has hidden activity status, return as HIDDEN
    if (user?.showActivityStatus === false) {
      return {
        userId: data.userId,
        isOnline: false,
        status: 'HIDDEN',
        lastActive: null,
      };
    }

    const isOnline = await this.hasUserSocket(data.userId);

    return {
      userId: data.userId,
      isOnline,
      status: isOnline ? 'ACTIVE' : 'DEACTIVE',
      lastActive: isOnline ? null : user?.lastActive || null,
    };
  }

  // Get list of online users (excludes users who hide activity status)
  @SubscribeMessage('users:online')
  async handleGetOnlineUsers(@ConnectedSocket() client: Socket) {
    const sockets = await this.server.fetchSockets();
    const onlineUserIds = Array.from(
      new Set(
        sockets
          .map((socket) => socket.data?.userId || socket.handshake.query?.userId)
          .filter(Boolean)
          .map((id) => String(id))
      )
    );

    const users = await this.accountModel
      .find({
        _id: { $in: onlineUserIds },
        showActivityStatus: { $ne: false },
      })
      .select('_id')
      .lean();

    const visibleOnlineUsers = users.map((u) => u._id.toString());
    return { onlineUsers: visibleOnlineUsers };
  }
  @SubscribeMessage('message:react')
  async handleReactMessage(
    @MessageBody() data: ReactMessageDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updatedMessage = await this.chatService.reactToMessage({
        ...data,
        userId,
      });
      this.server.to(`room:${data.conversationId}`).emit('message:reacted', {
        messageId: data.messageId,
        emotions: updatedMessage?.emotions || [],
      });

      return { success: true, message: updatedMessage };
    } catch (err) {
      this.logger.error('Failed to react to message', err);
      return { success: false, error: 'Failed to react to message' };
    }
  }
  @SubscribeMessage('message:unreact')
  async handleUnreactMessage(
    @MessageBody() data: { messageId: string; conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }
    try {
      const updatedMessage = await this.chatService.removeReaction(data.messageId, userId);
      this.server.to(`room:${data.conversationId}`).emit('message:reacted', {
        messageId: data.messageId,
        emotions: updatedMessage?.emotions || [],
      });
      return { success: true };
    } catch (err) {
      this.logger.error('Failed to remove reaction', err);
      return { success: false, error: 'Failed to remove reaction' };
    }
  }
  @SubscribeMessage('message:edit')
  async handleEditMessage(@MessageBody() data: EditMessageDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }
    try {
      const updatedMessage = await this.chatService.editMessage(
        data.messageId,
        data.content,
        userId
      );
      this.server.to(`room:${data.conversationId}`).emit('message:edited', {
        messageId: data.messageId,
        content: updatedMessage?.content || '',
        isEdited: true,
      });
      return { success: true, message: updatedMessage };
    } catch (err) {
      this.logger.error('Failed to edit message', err);
      return { success: false, error: 'Failed to edit message' };
    }
  }
  @SubscribeMessage('conversation:changeQuickReaction')
  async handleChangeQuickReaction(
    @MessageBody() data: ChangeQuickReactionDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }
    try {
      const updated = await this.conversationService.updateQuickReaction(
        data.conversationId,
        userId,
        data.quickReactionEmoji
      );

      this.emitQuickReactionUpdated(data.conversationId, data.quickReactionEmoji);

      // Get user info for system message
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      // Create + broadcast system message
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã thay đổi biểu tượng cảm xúc thành ${data.quickReactionEmoji}`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);
      return { success: true, conversation: updated };
    } catch (err) {
      this.logger.error('Failed to change quick reaction', err);
      return { success: false, error: 'Failed to change quick reaction' };
    }
  }
  @SubscribeMessage('conversation:changeNickname')
  async handleChangeNickname(
    @MessageBody() data: UpdateNicknameDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }
    try {
      await this.conversationService.updateParticipantNickname(data);
      this.server.to(`room:${data.conversationId}`).emit('conversation:nicknameUpdated', {
        conversationId: data.conversationId,
        nickname: data.nickname,
        targetUserId: data.targetUserId,
      });
      const user = await this.accountModel.findById(userId);
      const targetUser = await this.accountModel.findById(data.targetUserId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';
      const targetName = targetUser ? `${targetUser.firstName} ${targetUser.lastName}` : 'Ai đó';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        data.nickname
          ? `${userName} đã đặt biệt danh cho ${targetName} là ${data.nickname}`
          : `${userName} đã xóa biệt danh của ${targetName}`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);
    } catch (err) {
      this.logger.error('Failed to change nickname', err);
      return { success: false, error: 'Failed to change nickname' };
    }
  }

  @SubscribeMessage('conversation:markRead')
  async handleMarkRead(@MessageBody() data: MarkReadDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.conversationService.markAsRead(data.conversationId, userId);

      const conversationUpdated = await this.conversationService.resetUnreadCount(
        data.conversationId,
        userId
      );

      const unreadPayload = {
        conversationId: data.conversationId,
        unreadCount: this.serializeUnreadCount(conversationUpdated?.unreadCount),
      };

      // Notify all clients in the room that user has read
      this.server.to(`room:${data.conversationId}`).emit('conversation:read', {
        conversationId: data.conversationId,
        userId: userId,
      });

      this.server.to(`room:${data.conversationId}`).emit('conversation:unread:reset', unreadPayload);
      this.server.to(`user:${userId}`).emit('conversation:unread:update', {
        conversationId: data.conversationId,
        unreadCount: 0,
      });

      return { success: true };
    } catch (err) {
      this.logger.error('Failed to mark as read', err);
      return { success: false, error: 'Failed to mark as read' };
    }
  }

  @SubscribeMessage('conversation:mute')
  async handleMuteConversation(
    @MessageBody() data: MuteConversationDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.conversationService.muteConversation(userId, data);

      // Notify all user's devices about mute change
      this.server.to(`user:${userId}`).emit('conversation:muted', {
        conversationId: data.conversationId,
        isMuted: data.isMuted,
      });

      return { success: true };
    } catch (err) {
      this.logger.error('Failed to mute conversation', err);
      return { success: false, error: 'Failed to mute conversation' };
    }
  }

  // ==================== MESSAGE READ STATUS ====================

  // Mark messages as read when user views conversation
  @SubscribeMessage('message:read')
  async handleMessageRead(@MessageBody() rawData: any, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    const data = {
      conversationId: rawData?.conversationId || rawData?.[0]?.conversationId,
      messageId: rawData?.messageId || rawData?.[0]?.messageId || undefined,
    };

    if (!data.conversationId) {
      return { success: false, error: 'conversationId is required' };
    }

    try {
      const result = await this.chatService.markAsRead(data.conversationId, userId, data.messageId);

      const conversationUpdated = await this.conversationService.resetUnreadCount(
        data.conversationId,
        userId
      );

      const readerUser = await this.accountModel
        .findById(userId)
        .select('firstName lastName _id avatar');
      const readByUser = readerUser
        ? {
            _id: readerUser._id.toString(),
            firstName: readerUser.firstName,
            lastName: readerUser.lastName,
            avatar: readerUser.avatar,
          }
        : null;

      // Emit to OTHER users in the conversation
      this.server.to(`room:${data.conversationId}`).except(client.id).emit('message:read:updated', {
        conversationId: data.conversationId,
        readBy: readByUser,
        readByUserId: userId,
        modifiedCount: result.modifiedCount,
        lastReadMessageId: result.lastReadMessageId,
        readStatus: result.readStatus,
      });

      const unreadPayload = {
        conversationId: data.conversationId,
        unreadCount: this.serializeUnreadCount(conversationUpdated?.unreadCount),
      };

      this.server.to(`room:${data.conversationId}`).emit('conversation:unread:reset', unreadPayload);
      this.server.to(`user:${userId}`).emit('conversation:unread:update', {
        conversationId: data.conversationId,
        unreadCount: 0,
      });

      return { success: true, ...result };
    } catch (err: any) {
      this.logger.error('Failed to mark as read', err);
      return { success: false, error: err.message };
    }
  }

  // Get read status for conversation
  @SubscribeMessage('message:read:status')
  async handleGetReadStatus(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const result = await this.chatService.getReadStatus(data.conversationId);
      return { success: true, lastMessage: result };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // ==================== RECALL MESSAGE ====================

  @SubscribeMessage('message:recall')
  async handleRecallMessage(
    @MessageBody() data: RecallMessageDto,
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      if (data.recallType === RecallType.EVERYONE) {
        // Thu hồi với mọi người
        const updatedMessage = await this.chatService.recallMessageForEveryone(
          data.messageId,
          userId
        );

        // Emit tới tất cả người trong room
        this.server.to(`room:${data.conversationId}`).emit('message:recalled', {
          messageId: data.messageId,
          conversationId: data.conversationId,
          recallType: 'EVERYONE',
          isRecalled: true,
          content: 'Tin nhắn đã được thu hồi',
          recalledBy: userId,
          recalledAt: updatedMessage.recalledAt,
        });

        return { success: true, message: updatedMessage };
      } else {
        // Thu hồi phía mình (SELF)
        const updatedMessage = await this.chatService.recallMessageForSelf(data.messageId, userId);

        // Chỉ emit cho người gửi (các devices của họ)
        this.server.to(`user:${userId}`).emit('message:hidden', {
          messageId: data.messageId,
          recallType: 'SELF',
          hiddenFor: userId,
        });

        return { success: true, message: updatedMessage };
      }
    } catch (err: any) {
      this.logger.error('Failed to recall message', err);
      return { success: false, error: err.message };
    }
  }

  // ==================== CHANGE THEME ====================

  @SubscribeMessage('conversation:changeTheme')
  async handleChangeTheme(@MessageBody() data: ChangeThemeDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateTheme(
        data.conversationId,
        userId,
        data.themeId
      );

      this.logger.log(`[ChatGateway] Successfully updated theme for conversation ${data.conversationId} to theme ${data.themeId}. Emitting sockets...`);

      this.emitThemeUpdated(data.conversationId, data.themeId);

      // Get user info for system message
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      // Create + broadcast system message
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã đổi chủ đề cuộc trò chuyện`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      return { success: true, conversation: updated };
    } catch (err: any) {
      this.logger.error('Failed to change theme', err);
      return { success: false, error: 'Failed to change theme' };
    }
  }

  @SubscribeMessage('typing:start')
  async handleTypingStart(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return;
    }
    client.to(`room:${data.conversationId}`).emit('typing:start', {
      conversationId: data.conversationId,
      userId,
    });
  }
  @SubscribeMessage('typing:stop')
  async handleTypingStop(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) return;

    client.to(`room:${data.conversationId}`).emit('typing:stop', {
      conversationId: data.conversationId,
      userId,
    });
  }
  @SubscribeMessage('conversation:name')
  async handleGroupNameChange(
    @MessageBody() data: { conversationId: string; name: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateGroupName(
        data.conversationId,
        userId,
        data.name
      );

      this.server.to(`room:${data.conversationId}`).emit('conversation:name:updated', {
        conversation: updated,
        name: data.name,
      });

      // Send system message
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã đổi tên nhóm thành "${data.name}"`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }
  @SubscribeMessage('conversation:avatar')
  async handleGroupAvatarChange(
    @MessageBody() data: { conversationId: string; avatar: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateGroupAvatar(
        data.conversationId,
        userId,
        data.avatar
      );

      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã thay đổi ảnh đại diện nhóm`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:avatar:updated', {
        conversation: updated,
        updatedBy: userId,
      });
      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }
  @SubscribeMessage('conversation:member:add')
  async handleAddMember(
    @MessageBody() data: { conversationId: string; newUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      // Kiểm tra requireApproval: nếu bật và người thêm không phải admin thì tạo yêu cầu
      const conversation = await this.conversationService.findById(data.conversationId);
      const alreadyActiveMember = conversation?.participants?.some(
        (p) => this.getParticipantUserId(p) === data.newUserId && !p.kickedAt && !p.leftAt
      );

      if (alreadyActiveMember) {
        return {
          success: true,
          idempotent: true,
          message: 'Người dùng đã là thành viên của nhóm',
          conversation,
        };
      }

      if (conversation?.settings?.requireApproval) {
        const isCreator = conversation.creator?.toString() === userId;
        const isAdmin = conversation.participants.some(
          (p) => this.getParticipantUserId(p) === userId && p.isAdmin && !p.kickedAt && !p.leftAt
        );
        if (!isCreator && !isAdmin) {
          // Tạo yêu cầu thay vì thêm trực tiếp
          await this.conversationService.requestJoinGroup(
            data.conversationId,
            data.newUserId,
            `Được ${userId} giới thiệu`
          );
          const added = await this.accountModel.findById(data.newUserId);
          const addedName = added ? `${added.firstName} ${added.lastName}` : 'Ai đó';

          this.server.to(`room:${data.conversationId}`).emit('group:joinRequested', {
            conversationId: data.conversationId,
            user: {
              _id: data.newUserId,
              firstName: added?.firstName,
              lastName: added?.lastName,
              username: added?.username,
              avatar: added?.avatar,
            },
            description: `Được giới thiệu bởi thành viên`,
            requestedAt: new Date(),
          });

          return {
            success: true,
            requireApproval: true,
            message: 'Yêu cầu đã được gửi để chờ duyệt',
          };
        }
      }

      const updated = await this.conversationService.addMember(
        data.conversationId,
        userId,
        data.newUserId
      );

      const adder = await this.accountModel.findById(userId);
      const added = await this.accountModel.findById(data.newUserId);
      const adderName = adder ? `${adder.firstName} ${adder.lastName}` : 'Ai đó';
      const addedName = added ? `${added.firstName} ${added.lastName}` : 'Ai đó';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${adderName} đã thêm ${addedName} vào nhóm`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:member:added', {
        conversation: updated,
        newUserId: data.newUserId,
      });

      this.server.to(`user:${data.newUserId}`).emit('conversation:created', updated);
      this.server.to(`user:${data.newUserId}`).emit('conversation:member:added', {
        conversation: updated,
        newUserId: data.newUserId,
      });

      this.joinUserSocketsToConversationRoom(data.newUserId, data.conversationId);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  /**
   * Bulk add members - O(1) DB queries thay vì O(N).
   * Frontend chỉ cần emit 1 event với memberIds[] thay vì loop emit từng người.
   */
  @SubscribeMessage('conversation:member:addBulk')
  async handleAddMembersBulk(
    @MessageBody() data: { conversationId: string; newUserIds: string[] },
    @ConnectedSocket() client: Socket,
  ) {
    const userId = client.data.userId;
    if (!userId) return { success: false, error: 'User not authenticated' };

    if (!data?.newUserIds || !Array.isArray(data.newUserIds) || data.newUserIds.length === 0) {
      return { success: false, error: 'Danh sách thành viên trống' };
    }

    try {
      const conversation = await this.conversationService.findById(data.conversationId);
      if (!conversation) {
        return { success: false, error: 'Không tìm thấy nhóm' };
      }

      // requireApproval: nếu bật và người gọi không phải admin/creator -> tạo join requests
      const isCreator = conversation.creator?.toString() === userId;
      const isAdmin =
        isCreator ||
        conversation.participants.some(
          (p: any) =>
            this.getParticipantUserId(p) === userId && p.isAdmin && !p.kickedAt && !p.leftAt,
        );

      if (conversation.settings?.requireApproval && !isAdmin) {
        // Tạo join requests song song (mỗi yêu cầu là 1 doc/op độc lập, không có cách nào gộp DB)
        await Promise.all(
          data.newUserIds.map((newId) =>
            this.conversationService
              .requestJoinGroup(data.conversationId, newId, `Được ${userId} giới thiệu`)
              .catch(() => null),
          ),
        );

        // Lấy account info 1 query duy nhất
        const accounts = await this.accountModel
          .find({ _id: { $in: data.newUserIds.map((id) => new Types.ObjectId(id)) } })
          .select('firstName lastName username avatar')
          .lean();

        for (const acc of accounts as any[]) {
          this.server.to(`room:${data.conversationId}`).emit('group:joinRequested', {
            conversationId: data.conversationId,
            user: {
              _id: acc._id.toString(),
              firstName: acc.firstName,
              lastName: acc.lastName,
              username: acc.username,
              avatar: acc.avatar,
            },
            description: 'Được giới thiệu bởi thành viên',
            requestedAt: new Date(),
          });
        }

        return {
          success: true,
          requireApproval: true,
          requestedCount: data.newUserIds.length,
        };
      }

      const result = await this.conversationService.addMembers(
        data.conversationId,
        userId,
        data.newUserIds,
      );

      // Bulk fetch user names cho system message (1 query duy nhất)
      const involvedIds = [
        userId,
        ...result.addedUserIds,
        ...result.rejoinedUserIds,
      ].filter((id) => Types.ObjectId.isValid(id));
      const accounts = await this.accountModel
        .find({ _id: { $in: involvedIds.map((id) => new Types.ObjectId(id)) } })
        .select('firstName lastName username')
        .lean();
      const nameMap = new Map<string, string>();
      for (const acc of accounts as any[]) {
        const id = acc._id.toString();
        nameMap.set(id, `${acc.firstName || ''} ${acc.lastName || ''}`.trim() || acc.username || 'Ai đó');
      }
      const adderName = nameMap.get(userId) || 'Ai đó';
      const newlyAddedIds = [...result.addedUserIds, ...result.rejoinedUserIds];
      const addedNames = newlyAddedIds.map((id) => nameMap.get(id) || 'Ai đó');

      // 1 system message duy nhất cho cả batch (thay vì N message)
      if (addedNames.length > 0) {
        const summary =
          addedNames.length === 1
            ? `${adderName} đã thêm ${addedNames[0]} vào nhóm`
            : `${adderName} đã thêm ${addedNames.slice(0, -1).join(', ')} và ${addedNames.slice(-1)[0]} vào nhóm`;
        const systemMsg = await this.chatService.sendSystemMessage(data.conversationId, summary);
        this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);
      }

      // 1 emit broadcast duy nhất chứa toàn bộ danh sách
      this.server.to(`room:${data.conversationId}`).emit('conversation:member:added', {
        conversation: result.conversation,
        newUserIds: newlyAddedIds,
      });

      // Notify mỗi member mới được add (chỉ socket emit, không có DB)
      for (const newId of newlyAddedIds) {
        this.server.to(`user:${newId}`).emit('conversation:created', result.conversation);
        this.server.to(`user:${newId}`).emit('conversation:member:added', {
          conversation: result.conversation,
          newUserIds: newlyAddedIds,
        });
        this.joinUserSocketsToConversationRoom(newId, data.conversationId);
      }

      return {
        success: true,
        conversation: result.conversation,
        addedUserIds: result.addedUserIds,
        rejoinedUserIds: result.rejoinedUserIds,
        alreadyActiveUserIds: result.alreadyActiveUserIds,
      };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('conversation:member:remove')
  async handleRemoveMember(
    @MessageBody() data: { conversationId: string; targetUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const conversationBefore = await this.conversationService.findById(data.conversationId);
      const targetBefore = conversationBefore?.participants?.find(
        (p) => this.getParticipantUserId(p) === data.targetUserId
      );

      if (!targetBefore || targetBefore.kickedAt || targetBefore.leftAt) {
        return {
          success: true,
          idempotent: true,
          message: 'Thành viên đã rời hoặc đã bị xóa trước đó',
          conversation: conversationBefore,
        };
      }

      const updated = await this.conversationService.removeMember(
        data.conversationId,
        userId,
        data.targetUserId
      );

      // Bulk fetch kicker + kicked trong 1 query (thay vì 2 findById)
      const accs = await this.accountModel
        .find({
          _id: { $in: [new Types.ObjectId(userId), new Types.ObjectId(data.targetUserId)] },
        })
        .select('firstName lastName')
        .lean();
      const kicker: any = accs.find((a: any) => a._id.toString() === userId);
      const kicked: any = accs.find((a: any) => a._id.toString() === data.targetUserId);
      const kickerName = kicker ? `${kicker.firstName} ${kicker.lastName}` : 'Ai đó';
      const kickedName = kicked ? `${kicked.firstName} ${kicked.lastName}` : 'Ai đó';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${kickerName} đã xóa ${kickedName} khỏi nhóm`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:member:removed', {
        conversation: updated,
        removedUserId: data.targetUserId,
        removedByUserId: userId,
      });

      this.emitToUser(data.targetUserId, 'conversation:kicked', {
        conversationId: data.conversationId,
        kickedByUserId: userId,
        kickedByName: kickerName,
      });
      this.server.in(`user:${data.targetUserId}`).socketsLeave(`room:${data.conversationId}`);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }
  @SubscribeMessage('conversation:leave')
  async handleLeaveGroup(
    @MessageBody()
    data: { conversationId: string; transferToUserId?: string; transferToRandom?: boolean },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const conversationBefore = await this.conversationService.findById(data.conversationId);
      const participantBefore = conversationBefore?.participants?.find(
        (p) => this.getParticipantUserId(p) === userId
      );

      if (!participantBefore || participantBefore.leftAt || participantBefore.kickedAt) {
        client.leave(`room:${data.conversationId}`);
        return {
          success: true,
          idempotent: true,
          message: 'Bạn đã rời hoặc không còn trong nhóm này',
          conversation: conversationBefore,
        };
      }

      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      const leaveResult = await this.conversationService.leaveGroup(data.conversationId, userId, {
        transferToUserId: data.transferToUserId,
        transferToRandom: data.transferToRandom,
      });
      const updated = leaveResult.conversation;

      if (leaveResult.newCreatorId) {
        const newOwner = await this.accountModel.findById(leaveResult.newCreatorId);
        const newOwnerName = newOwner ? `${newOwner.firstName} ${newOwner.lastName}` : 'thành viên khác';
        const transferMsg = await this.chatService.sendSystemMessage(
          data.conversationId,
          `${userName} đã chuyển quyền trưởng nhóm cho ${newOwnerName}`
        );
        this.server.to(`room:${data.conversationId}`).emit('message:new', transferMsg);

        this.server.to(`room:${data.conversationId}`).emit('conversation:owner:transferred', {
          conversation: updated,
          oldOwnerId: userId,
          newOwnerId: leaveResult.newCreatorId,
        });
      }

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã rời khỏi nhóm`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:member:left', {
        conversation: updated,
        leftUserId: userId,
      });

      client.leave(`room:${data.conversationId}`);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('conversation:owner:transfer')
  async handleTransferOwnership(
    @MessageBody() data: { conversationId: string; targetUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.transferOwnership(
        data.conversationId,
        userId,
        data.targetUserId
      );

      const oldOwner = await this.accountModel.findById(userId);
      const newOwner = await this.accountModel.findById(data.targetUserId);
      const oldOwnerName = oldOwner ? `${oldOwner.firstName} ${oldOwner.lastName}` : 'Ai đó';
      const newOwnerName = newOwner ? `${newOwner.firstName} ${newOwner.lastName}` : 'thành viên khác';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${oldOwnerName} đã chuyển quyền trưởng nhóm cho ${newOwnerName}`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:owner:transferred', {
        conversation: updated,
        oldOwnerId: userId,
        newOwnerId: data.targetUserId,
      });

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Phân quyền admin
  @SubscribeMessage('conversation:dissolve')
  async handleDissolveGroup(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.dissolveGroup(data.conversationId, userId);
      const deletedPayload = {
        conversationId: data.conversationId,
        reason: 'dissolved',
        byUserId: userId,
        conversationName: (updated as any)?.nickname || '',
      };

      const participantIds = Array.from(
        new Set(
          ((updated as any)?.participants || [])
            .map((participant: any) => this.getParticipantUserId(participant))
            .filter(Boolean)
        )
      );

      participantIds.forEach((participantId) => {
        this.server.to(`user:${participantId}`).emit('conversation:deleted', deletedPayload);
      });

      const roomSockets = await this.server.in(`room:${data.conversationId}`).fetchSockets();
      roomSockets.forEach((socket) => {
        socket.leave(`room:${data.conversationId}`);
      });

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('conversation:admin')
  async handleAdminChange(
    @MessageBody() data: { conversationId: string; targetUserId: string; isAdmin: boolean },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateAdminStatus(
        data.conversationId,
        userId,
        data.targetUserId,
        data.isAdmin
      );

      // Send system message about deputy assignment
      const creator = await this.accountModel.findById(userId);
      const target = await this.accountModel.findById(data.targetUserId);
      const creatorName = creator ? `${creator.firstName} ${creator.lastName}` : 'Ai đó';
      const targetName = target ? `${target.firstName} ${target.lastName}` : 'Ai đó';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        data.isAdmin
          ? `${creatorName} đã bổ nhiệm ${targetName} làm phó nhóm`
          : `${creatorName} đã gỡ bỏ quyền phó nhóm của ${targetName}`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('conversation:admin:updated', updated);
      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Thay đổi nickname của member
  @SubscribeMessage('conversation:nickname')
  async handleNicknameChange(
    @MessageBody() data: { conversationId: string; targetUserId: string; nickname: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateMemberNickname(
        data.conversationId,
        userId,
        data.targetUserId,
        data.nickname
      );

      this.server.to(`room:${data.conversationId}`).emit('conversation:nickname:updated', {
        conversation: updated,
        targetUserId: data.targetUserId,
        nickname: data.nickname,
      });

      const user = await this.accountModel.findById(userId);
      const target = await this.accountModel.findById(data.targetUserId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';
      const targetName = target ? `${target.firstName} ${target.lastName}` : 'Ai đó';
      const nicknameText = data.nickname ? `thành "${data.nickname}"` : '(đã xóa biệt danh)';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã đổi biệt danh của ${targetName} ${nicknameText}`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Cập nhật settings nhóm
  @SubscribeMessage('conversation:settings')
  async handleUpdateSettings(
    @MessageBody()
    data: {
      conversationId: string;
      settings: {
        allowMembersToAdd?: boolean;
        onlyAdminCanChat?: boolean;
        requireApproval?: boolean;
        allowMembersToChangeName?: boolean;
        allowMembersToPin?: boolean;
        allowMembersToCreateNote?: boolean;
        allowMembersToCreatePoll?: boolean;
        markAdminMessages?: boolean;
        allowNewMembersToReadHistory?: boolean;
      };
    },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateSettings(
        data.conversationId,
        userId,
        data.settings
      );

      // Chỉ gửi system message cho những settings thực sự thay đổi
      const changedSettings = (updated as any).changedSettings;
      if (changedSettings && Object.keys(changedSettings).length > 0) {
        const user = await this.accountModel.findById(userId);
        const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

        const settingMessages: Record<string, (enabled: boolean) => string> = {
          allowMembersToAdd: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên thêm người mới`,
          onlyAdminCanChat: (v) =>
            `${userName} đã ${v ? 'bật' : 'tắt'} chế độ chỉ quản trị viên được nhắn tin`,
          requireApproval: (v) =>
            `${userName} đã ${v ? 'bật' : 'tắt'} chế độ duyệt thành viên trước khi tham gia nhóm`,
          allowMembersToChangeName: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên thay đổi tên & ảnh nhóm`,
          allowMembersToPin: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên ghim tin nhắn`,
          allowMembersToCreateNote: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên tạo ghi chú, nhắc hẹn`,
          allowMembersToCreatePoll: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên tạo bình chọn`,
          markAdminMessages: (v) =>
            `${userName} đã ${v ? 'bật' : 'tắt'} đánh dấu tin nhắn từ trưởng/phó nhóm`,
          allowNewMembersToReadHistory: (v) =>
            `${userName} đã ${v ? 'cho phép' : 'không cho phép'} thành viên mới đọc tin nhắn gần nhất`,
        };

        const pendingMessages: string[] = [];

        for (const [key, messageFn] of Object.entries(settingMessages)) {
          if (changedSettings[key] !== undefined) {
            pendingMessages.push(messageFn(changedSettings[key]));
          }
        }

        if (pendingMessages.length > 0) {
          // 1 insertMany + 1 lastMessage update thay vì N×2 calls
          const inserted = await this.chatService.sendSystemMessages(
            data.conversationId,
            pendingMessages,
          );
          for (const msg of inserted) {
            this.server.to(`room:${data.conversationId}`).emit('message:new', msg);
          }
        }
      }

      this.server.to(`room:${data.conversationId}`).emit('conversation:settings:updated', {
        conversation: updated,
        settings: data.settings,
      });

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Yêu cầu tham gia nhóm
  @SubscribeMessage('group:requestJoin')
  async handleRequestJoinGroup(
    @MessageBody() data: { conversationId: string; description?: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.requestJoinGroup(
        data.conversationId,
        userId,
        data.description
      );

      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      // Thông báo cho admin/creator trong phòng
      this.server.to(`room:${data.conversationId}`).emit('group:joinRequested', {
        conversationId: data.conversationId,
        user: {
          _id: userId,
          firstName: user?.firstName,
          lastName: user?.lastName,
          username: user?.username,
          avatar: user?.avatar,
        },
        description: data.description || '',
        requestedAt: new Date(),
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Duyệt yêu cầu tham gia nhóm
  @SubscribeMessage('group:approveJoin')
  async handleApproveJoinGroup(
    @MessageBody() data: { conversationId: string; requestUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.approveJoinRequest(
        data.conversationId,
        userId,
        data.requestUserId
      );

      const admin = await this.accountModel.findById(userId);
      const added = await this.accountModel.findById(data.requestUserId);
      const adminName = admin ? `${admin.firstName} ${admin.lastName}` : 'Ai đó';
      const addedName = added ? `${added.firstName} ${added.lastName}` : 'Ai đó';

      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${adminName} đã duyệt ${addedName} vào nhóm`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      this.server.to(`room:${data.conversationId}`).emit('group:joinApproved', {
        conversation: updated,
        requestUserId: data.requestUserId,
      });

      this.server.to(`user:${data.requestUserId}`).emit('conversation:created', updated);
      this.server.to(`user:${data.requestUserId}`).emit('conversation:member:added', {
        conversation: updated,
        newUserId: data.requestUserId,
      });
      this.server.to(`user:${data.requestUserId}`).emit('group:joinApproved', {
        conversation: updated,
        requestUserId: data.requestUserId,
      });

      this.joinUserSocketsToConversationRoom(data.requestUserId, data.conversationId);

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Từ chối yêu cầu tham gia nhóm
  @SubscribeMessage('group:rejectJoin')
  async handleRejectJoinGroup(
    @MessageBody() data: { conversationId: string; requestUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.rejectJoinRequest(
        data.conversationId,
        userId,
        data.requestUserId
      );

      this.server.to(`room:${data.conversationId}`).emit('group:joinRejected', {
        conversationId: data.conversationId,
        requestUserId: data.requestUserId,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Lấy danh sách yêu cầu tham gia nhóm
  @SubscribeMessage('group:getJoinRequests')
  async handleGetJoinRequests(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const requests = await this.conversationService.getJoinRequests(data.conversationId, userId);
      return { success: true, joinRequests: requests };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Ghim hội thoại cho user
  @SubscribeMessage('conversation:pin')
  async handlePinConversation(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.pinConversationForUser(
        data.conversationId,
        userId
      );

      if (!updated) {
        return { success: false, error: 'Failed to pin conversation' };
      }

      // Emit immediately to requesting client
      client.emit('conversation:pinned', {
        conversationId: data.conversationId,
        isPinned: true,
      });

      // Also emit to conversation room for multi-tab sync
      client.to(`room:${data.conversationId}`).emit('conversation:pinned', {
        conversationId: data.conversationId,
        isPinned: true,
        userId: userId,
      });

      return { success: true, conversation: updated };
    } catch (err: any) {
      this.logger.error('Failed to pin conversation:', err);
      return { success: false, error: err.message };
    }
  }

  // Bỏ ghim hội thoại cho user
  @SubscribeMessage('conversation:unpin')
  async handleUnpinConversation(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.unpinConversationForUser(
        data.conversationId,
        userId
      );

      if (!updated) {
        return { success: false, error: 'Failed to unpin conversation' };
      }

      // Emit immediately to requesting client
      client.emit('conversation:pinned', {
        conversationId: data.conversationId,
        isPinned: false,
      });

      // Also emit to conversation room for multi-tab sync
      client.to(`room:${data.conversationId}`).emit('conversation:pinned', {
        conversationId: data.conversationId,
        isPinned: false,
        userId: userId,
      });

      return { success: true, conversation: updated };
    } catch (err: any) {
      this.logger.error('Failed to unpin conversation:', err);
      return { success: false, error: err.message };
    }
  }

  // Xóa hội thoại cho user (soft delete)
  @SubscribeMessage('conversation:delete')
  async handleDeleteConversation(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.conversationService.deleteConversationForUser(data.conversationId, userId);

      // Rời khỏi room
      client.leave(`room:${data.conversationId}`);

      client.emit('conversation:deleted', {
        conversationId: data.conversationId,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Khôi phục hội thoại đã ẩn cho user
  @SubscribeMessage('conversation:restore')
  async handleRestoreConversation(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const conversation = await this.conversationService.restoreConversationForUser(
        data.conversationId,
        userId
      );

      // Join room back after restore so client receives new events for this conversation
      client.join(`room:${data.conversationId}`);

      // Push to all user sessions to keep multi-device list in sync
      this.server.to(`user:${userId}`).emit('conversation:created', conversation);

      return { success: true, conversation };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Xóa lịch sử trò chuyện cho user (giữ conversation, ẩn messages cũ)
  @SubscribeMessage('conversation:deleteHistory')
  async handleDeleteHistory(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.conversationService.deleteHistoryForUser(data.conversationId, userId);

      client.emit('conversation:historyDeleted', {
        conversationId: data.conversationId,
      });

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('conversation:quick-reaction')
  async handleQuickReaction(
    @MessageBody() data: { conversationId: string; emoji: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateQuickReaction(
        data.conversationId,
        userId,
        data.emoji
      );
      this.emitQuickReactionUpdated(data.conversationId, data.emoji);

      const userName = await this.getUserDisplayName(userId);
      await this.sendSystemMessage(
        data.conversationId,
        `${userName} đã đổi biểu tượng cảm xúc nhanh thành ${data.emoji}`
      );

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // @deprecated - Use 'conversation:changeTheme' instead (primary handler at line 879)
  // Keeping for backward compatibility. Both do the same thing.
  @SubscribeMessage('conversation:theme')
  async handleThemeChange(
    @MessageBody() data: { conversationId: string; theme: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.updateTheme(
        data.conversationId,
        userId,
        data.theme
      );
      this.emitThemeUpdated(data.conversationId, data.theme);

      const userName = await this.getUserDisplayName(userId);
      await this.sendSystemMessage(
        data.conversationId,
        `${userName} đã đổi chủ đề cuộc trò chuyện`
      );

      return { success: true, conversation: updated };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  }

  // Tạo nhóm với nhiều thành viên (tối thiểu 3 người)
  @SubscribeMessage('conversation:create-group')
  async handleCreateGroup(
    @MessageBody() data: { memberIds: string[]; groupName?: string; avatar?: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    if (!data.memberIds || !Array.isArray(data.memberIds) || data.memberIds.length < 2) {
      return { success: false, error: 'Cần ít nhất 2 thành viên khác để tạo nhóm' };
    }

    try {
      const newGroup = await this.conversationService.createGroup(
        userId,
        data.memberIds,
        data.groupName,
        data.avatar
      );

      if (!newGroup) {
        return { success: false, error: 'Không thể tạo nhóm' };
      }

      // Create system message immediately (also updates lastMessage + lastMessageAt)
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';
      const groupName = newGroup.nickname || '';
      const systemMsg = await this.chatService.sendSystemMessage(
        newGroup._id.toString(),
        `Nhóm ${groupName} vừa được ${userName} tạo.`
      );
      console.log('📝 System message created:', systemMsg._id);

      // Refetch conversation with populated lastMessage
      const updatedGroup = await this.conversationService.findById(newGroup._id.toString());
      if (!updatedGroup) {
        this.logger.error('Failed to refetch group after update');
        return { success: false, error: 'Failed to refetch group' };
      }
      console.log(
        '🔄 Refetched group:',
        updatedGroup._id,
        'lastMessage:',
        updatedGroup.lastMessage
      );

      // Join creator to room
      client.join(`room:${newGroup._id.toString()}`);

      // Join all members to room if online and emit conversation:created
      for (const memberId of data.memberIds) {
        this.joinUserSocketsToConversationRoom(memberId, newGroup._id.toString());
        this.server.to(`user:${memberId}`).emit('conversation:created', updatedGroup);
      }

      this.server.to(`user:${userId}`).emit('conversation:created', updatedGroup);
      console.log('📤 Emitted conversation:created to all members');

      // Emit system message to room
      this.server.to(`room:${newGroup._id.toString()}`).emit('message:new', systemMsg);
      console.log('📤 Emitted message:new to room');

      return { success: true, conversation: updatedGroup };
    } catch (err: any) {
      this.logger.error('Failed to create group:', err);
      return { success: false, error: err.message };
    }
  }

  // Toggle mute notification for a conversation
  @SubscribeMessage('conversation:toggle-mute')
  async handleToggleMute(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const result = await this.conversationService.toggleMuteNotification(
        data.conversationId,
        userId
      );

      this.server.to(`user:${userId}`).emit('conversation:mute:updated', {
        conversationId: data.conversationId,
        userId,
        isMuted: result.isMuted,
      });

      return { success: true, isMuted: result.isMuted };
    } catch (err: any) {
      this.logger.error('Failed to toggle mute', err);
      return { success: false, error: err.message };
    }
  }

  // ============ ACTIVITY STATUS TOGGLE ============
  @SubscribeMessage('activity:toggle')
  async handleActivityToggle(
    @MessageBody() data: { showActivityStatus: boolean },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) return;

    const account = await this.accountModel.findById(userId).select('status lastActive lastLogin');
    if (!account) return;

    if (data.showActivityStatus) {
      if (account.status === 'ACTIVE') {
        this.server.emit('user:online', {
          userId,
          status: 'ACTIVE',
          lastLogin: account.lastLogin,
        });
      } else {
        this.server.emit('user:offline', {
          userId,
          status: 'DEACTIVE',
          lastActive: account.lastActive,
        });
      }
    } else {
      this.server.emit('user:offline', {
        userId,
        status: 'HIDDEN',
        lastActive: null,
      });
    }

    this.logger.log(`User ${userId} toggled activity status to ${data.showActivityStatus}`);
    return { success: true };
  }

  // ============ VIDEO CALL EVENTS ============

  @SubscribeMessage('call:start')
  async handleCallStart(@MessageBody() data: CallPayload, @ConnectedSocket() client: Socket) {
    const fromUserId = client.data.userId;
    const callerProfile = await this.getSenderProfile(fromUserId);

    // Save pending call for reliability/refresh
    await this.setPendingCall(data.toUserId, {
      fromUserId,
      offer: data.offer,
      conversationId: data.conversationId,
      timestamp: Date.now(),
    });

    if (await this.hasUserSocket(data.toUserId)) {
      this.emitToUser(data.toUserId, 'call:incoming', {
        fromUserId,
        callerName: callerProfile.name,
        callerAvatar: callerProfile.avatar,
        offer: data.offer,
        conversationId: data.conversationId,
      });
      return { success: true };
    }

    return { success: false, reason: 'User offline (Calling...)' };
  }

  @SubscribeMessage('call:answer')
  async handleCallAnswer(@MessageBody() data: AnswerPayload, @ConnectedSocket() client: Socket) {
    const fromUserId = client.data.userId;

    // Call accepted, remove pending
    await this.deletePendingCall(fromUserId);

    this.emitToUser(data.toUserId, 'call:accepted', {
      fromUserId,
      answer: data.answer,
    });
  }

  @SubscribeMessage('call:ice-candidate')
  async handleIceCandidate(
    @MessageBody() data: IceCandidatePayload,
    @ConnectedSocket() client: Socket
  ) {
    const fromUserId = client.data.userId;
    this.emitToUser(data.toUserId, 'call:ice-candidate', {
      fromUserId,
      candidate: data.candidate,
    });
  }

  @SubscribeMessage('call:end')
  async handleCallEnd(
    @MessageBody() data: { toUserId: string },
    @ConnectedSocket() client: Socket
  ) {
    const fromUserId = client.data.userId;

    // Remove pending call if exists
    await this.deletePendingCall(data.toUserId);
    await this.deletePendingCall(fromUserId);

    this.emitToUser(data.toUserId, 'call:ended', { fromUserId });
  }

  // ============ GROUP CALL EVENTS ============

  @SubscribeMessage('group-call:start')
  async handleGroupCallStart(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const conversation = await this.conversationService.findById(data.conversationId);

    if (!conversation) {
      return { success: false, error: 'Conversation not found' };
    }

    const callerProfile = await this.getSenderProfile(userId);
    client.join(this.getGroupCallRoom(data.conversationId));

    // Notify all participants in the group
    conversation.participants.forEach((p: any) => {
      const pId = p.user._id.toString();
      if (pId === userId) return;

      this.emitToUser(pId, 'group-call:incoming', {
        conversationId: data.conversationId,
        callerName: callerProfile.name,
        callerAvatar: callerProfile.avatar,
        fromUserId: userId,
        isGroup: true,
      });
    });

    return { success: true };
  }

  @SubscribeMessage('group-call:join')
  async handleGroupCallJoin(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const participantsList = (await this.getGroupCallParticipantIds(data.conversationId)).filter(
      (id) => id !== userId
    );

    for (const participantId of participantsList) {
      this.emitToUser(participantId, 'group-call:user-joined', { userId });
    }

    client.join(this.getGroupCallRoom(data.conversationId));
    return { success: true, users: participantsList };
  }

  @SubscribeMessage('group-call:leave')
  async handleGroupCallLeave(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const participantsList = (await this.getGroupCallParticipantIds(data.conversationId)).filter(
      (id) => id !== userId
    );

    client.leave(this.getGroupCallRoom(data.conversationId));

    for (const participantId of participantsList) {
      this.emitToUser(participantId, 'group-call:user-left', { userId });
    }
  }

  @SubscribeMessage('call:signal')
  async handleCallSignal(
    @MessageBody() data: { toUserId: string; signal: any; conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const fromUserId = client.data.userId;
    this.emitToUser(data.toUserId, 'call:signal', {
      fromUserId,
      signal: data.signal,
      conversationId: data.conversationId,
    });
  }

  // ==================== POLL / BÌNH CHỌN ====================

  @SubscribeMessage('poll:create')
  async handleCreatePoll(
    @MessageBody()
    data: {
      conversationId: string;
      question: string;
      options: string[];
      allowMultiple?: boolean;
      isAnonymous?: boolean;
      closedAt?: string;
    },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) return { success: false, error: 'User not authenticated' };
    if (!data.question?.trim() || !data.options || data.options.length < 2) {
      return { success: false, error: 'Cần ít nhất 2 lựa chọn' };
    }

    try {
      const pollOptions = data.options.map((text, i) => ({
        id: new Types.ObjectId().toString(),
        text: text.trim(),
        voters: [],
      }));

      const pollMessage = new this.messageModel({
        conversationId: data.conversationId,
        senderId: userId,
        type: MessageType.POLL,
        content: data.question.trim(),
        pollData: {
          question: data.question.trim(),
          options: pollOptions,
          allowMultiple: data.allowMultiple || false,
          isAnonymous: data.isAnonymous || false,
          closedAt: data.closedAt ? new Date(data.closedAt) : undefined,
        },
      });

      const saved = await pollMessage.save();
      const populated = await this.messageModel.findById(saved._id).lean().exec();

      // Broadcast to conversation room
      this.server.to(`room:${data.conversationId}`).emit('message:new', populated);

      // Update conversation lastMessage
      await this.conversationService.updateLastMessage(data.conversationId, saved._id.toString());

      return { success: true, message: populated };
    } catch (error) {
      this.logger.error('Poll create error:', error);
      return { success: false, error: 'Không thể tạo bình chọn' };
    }
  }

  @SubscribeMessage('poll:vote')
  async handlePollVote(
    @MessageBody()
    data: {
      messageId: string;
      optionId: string;
      conversationId: string;
    },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) return { success: false, error: 'User not authenticated' };

    try {
      const message = await this.messageModel.findById(data.messageId);
      if (!message || message.type !== MessageType.POLL || !message.pollData) {
        return { success: false, error: 'Bình chọn không tồn tại' };
      }

      // Check if poll is closed
      if (message.pollData.closedAt && new Date(message.pollData.closedAt) < new Date()) {
        return { success: false, error: 'Bình chọn đã kết thúc' };
      }

      const option = message.pollData.options.find((o) => o.id === data.optionId);
      if (!option) return { success: false, error: 'Lựa chọn không hợp lệ' };

      const userObjId = new Types.ObjectId(userId);

      if (!message.pollData.allowMultiple) {
        // Single vote: remove from all other options first
        message.pollData.options.forEach((opt) => {
          opt.voters = opt.voters.filter((v) => v.toString() !== userId);
        });
      }

      // Toggle vote on selected option
      const voterIdx = option.voters.findIndex((v) => v.toString() === userId);
      if (voterIdx >= 0) {
        option.voters.splice(voterIdx, 1);
      } else {
        option.voters.push(userObjId);
      }

      message.markModified('pollData');
      await message.save();

      const updated = await this.messageModel.findById(data.messageId).lean().exec();

      // Broadcast updated poll to room
      this.server.to(`room:${data.conversationId}`).emit('poll:updated', updated);

      return { success: true, message: updated };
    } catch (error) {
      this.logger.error('Poll vote error:', error);
      return { success: false, error: 'Không thể bình chọn' };
    }
  }

  // ==================== LIVESTREAM ====================

  @SubscribeMessage('livestream:join')
  async handleLivestreamJoin(
    @MessageBody() data: { postId: string; broadcasterId?: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const roomName = `livestream:${data.postId}`;
    client.join(roomName);

    const isBroadcaster = data.broadcasterId && data.broadcasterId === userId;

    if (isBroadcaster) {
      await this.setLivestreamBroadcaster(data.postId, userId);
      this.logger.log(`[Livestream] Broadcaster ${userId} joined room ${data.postId}`);
    } else {
      await this.addLivestreamViewer(data.postId, userId);
      this.logger.log(`[Livestream] Viewer ${userId} joined room ${data.postId}`);
    }

    const viewerCount = await this.getLivestreamViewerCount(data.postId);

    // Emit to entire room
    this.server.to(roomName).emit('livestream:viewers', {
      postId: data.postId,
      count: viewerCount,
    });

    // Also emit directly to broadcaster
    const broadcasterId = await this.getLivestreamBroadcaster(data.postId);
    if (broadcasterId) {
      this.emitToUser(broadcasterId, 'livestream:viewers', {
        postId: data.postId,
        count: viewerCount,
      });
    }
  }

  @SubscribeMessage('livestream:leave')
  async handleLivestreamLeave(
    @MessageBody() data: { postId: string; broadcasterId?: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const roomName = `livestream:${data.postId}`;
    client.leave(roomName);

    this.logger.log(`[Livestream] User ${userId} left room ${data.postId}`);

    await this.removeLivestreamViewer(data.postId, userId);

    const viewerCount = await this.getLivestreamViewerCount(data.postId);

    // Emit to entire room
    this.server.to(roomName).emit('livestream:viewers', {
      postId: data.postId,
      count: viewerCount,
    });

    // Also emit directly to broadcaster
    const broadcasterId = await this.getLivestreamBroadcaster(data.postId);
    if (broadcasterId) {
      this.emitToUser(broadcasterId, 'livestream:viewers', {
        postId: data.postId,
        count: viewerCount,
      });
    }
  }

  @SubscribeMessage('livestream:signal')
  async handleLivestreamSignal(
    @MessageBody() data: { toUserId: string; signal: any; postId: string },
    @ConnectedSocket() client: Socket
  ) {
    const fromUserId = client.data.userId;
    this.emitToUser(data.toUserId, 'livestream:signal', {
      fromUserId,
      signal: data.signal,
      postId: data.postId,
    });
  }

  @SubscribeMessage('livestream:end')
  async handleLivestreamEnd(
    @MessageBody() data: { postId: string },
    @ConnectedSocket() client: Socket
  ) {
    this.logger.log(`[Livestream] Ending livestream ${data.postId}`);

    // Notify all viewers in the room
    this.server.to(`livestream:${data.postId}`).emit('livestream:ended', { postId: data.postId });

    // Clear room
    this.server.in(`livestream:${data.postId}`).socketsLeave(`livestream:${data.postId}`);

    // Cleanup shared livestream metadata
    await this.deleteLivestreamBroadcaster(data.postId);
    await this.deleteLivestreamViewers(data.postId);
  }

  @SubscribeMessage('livestream:viewer-count')
  async handleLivestreamViewerCount(
    @MessageBody() data: { postId: string },
    @ConnectedSocket() client: Socket
  ) {
    try {
      const viewerCount = await this.getLivestreamViewerCount(data.postId);
      return { success: true, viewerCount };
    } catch (err) {
      this.logger.error('[Livestream] Error in viewer-count:', err);
      return { success: false, viewerCount: 0 };
    }
  }

  // ==================== MESSAGE SOCKET EVENTS ====================

  @SubscribeMessage('message:delete')
  async handleDeleteMessage(
    @MessageBody() data: { messageId: string; conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const deletedMessage = await this.chatService.deleteMessage(data.messageId, userId);
      this.server.to(`room:${data.conversationId}`).emit('message:deleted', deletedMessage);
      return { success: true, message: deletedMessage };
    } catch (err: any) {
      this.logger.error('Failed to delete message', err);
      return { success: false, error: err.message };
    }
  }

  // ==================== PIN MESSAGE SOCKET EVENTS ====================

  @SubscribeMessage('message:pin')
  async handlePinMessage(
    @MessageBody() data: { conversationId: string; messageId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const updated = await this.conversationService.pinMessage(
        data.conversationId,
        data.messageId,
        userId
      );

      if (!updated) {
        return { success: false, error: 'Failed to pin message' };
      }

      // Get the pinned message details
      const pinnedMessage = await this.chatService.findMessageById(data.messageId);

      // Get user info for notification
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      // Send system message
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã ghim một tin nhắn`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      // Emit pinned message update to all users in conversation
      this.server.to(`room:${data.conversationId}`).emit('message:pinned', {
        conversationId: data.conversationId,
        pinnedMessage,
        pinnedBy: userId,
        pinnedAt: updated?.pinnedAt || new Date(),
      });

      return { success: true, pinnedMessage };
    } catch (err: any) {
      this.logger.error('Failed to pin message', err);
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('message:unpin')
  async handleUnpinMessage(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      await this.conversationService.unpinMessage(data.conversationId, userId);

      // Get user info for notification
      const user = await this.accountModel.findById(userId);
      const userName = user ? `${user.firstName} ${user.lastName}` : 'Ai đó';

      // Send system message
      const systemMsg = await this.chatService.sendSystemMessage(
        data.conversationId,
        `${userName} đã bỏ ghim tin nhắn`
      );
      this.server.to(`room:${data.conversationId}`).emit('message:new', systemMsg);

      // Emit unpinned update to all users in conversation
      this.server.to(`room:${data.conversationId}`).emit('message:unpinned', {
        conversationId: data.conversationId,
      });

      return { success: true };
    } catch (err: any) {
      this.logger.error('Failed to unpin message', err);
      return { success: false, error: err.message };
    }
  }

  @SubscribeMessage('conversation:getPinnedMessage')
  async handleGetPinnedMessage(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    if (!userId) {
      return { success: false, error: 'User not authenticated' };
    }

    try {
      const pinnedData = await this.conversationService.getPinnedMessage(
        data.conversationId,
        userId
      );

      if (!pinnedData) {
        return { success: true, pinnedMessage: null };
      }

      return { success: true, pinnedMessage: pinnedData.message };
    } catch (err: any) {
      this.logger.error('Failed to get pinned message', err);
      return { success: false, error: err.message };
    }
  }
}
