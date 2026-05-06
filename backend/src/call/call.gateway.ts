import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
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
import { Message, MessageType, CallStatus } from '../chat/entities/message.entity';
import { Conversation } from '../conversation/entities/conversation.entity';
import { RedisService } from '../redis/redis.service';
import {
  AnswerCallDto,
  EndCallDto,
  IceCandidateDto,
  InitiateCallDto,
  RejectCallDto,
  SdpDto,
} from './dto/call.dto';

type ActiveCallData = {
  sessionId: string;
  startTime: number;
  callerId: string;
  targetUserId?: string;
  callType: 'video' | 'audio';
  answered: boolean;
  answerTime?: number;
  isGroup: boolean;
  startMessageId?: string;
};

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/call',
})
export class CallGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private logger = new Logger('CallGateway');

  // Track active calls: Map<conversationId, callData>
  private activeCalls = new Map<string, ActiveCallData>();

  // Track group call participants: Map<conversationId, Set<userId>>
  private groupCallParticipants = new Map<string, Set<string>>();

  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<Conversation>,
    private readonly redisService: RedisService
  ) {}

  private readonly activeCallTtlSeconds = 60 * 60 * 6;

  private isConversationActiveMember(conversation: Conversation | null, userId: string) {
    if (!conversation || !userId) return false;
    return conversation.participants.some(
      (participant) =>
        participant.user?.toString?.() === userId && !participant.kickedAt && !participant.leftAt
    );
  }

  private activeCallKey(conversationId: string) {
    return `call:active:${conversationId}`;
  }

  private groupCallParticipantsKey(conversationId: string) {
    return `call:participants:${conversationId}`;
  }

  private async getActiveCall(conversationId: string): Promise<ActiveCallData | null> {
    const sharedCall = await this.redisService.getJson<ActiveCallData>(
      this.activeCallKey(conversationId)
    );
    return sharedCall || this.activeCalls.get(conversationId) || null;
  }

  private async setActiveCall(conversationId: string, callData: ActiveCallData): Promise<void> {
    this.activeCalls.set(conversationId, callData);
    await this.redisService.setJson(
      this.activeCallKey(conversationId),
      callData,
      this.activeCallTtlSeconds
    );
  }

  private async patchActiveCall(
    conversationId: string,
    patch: Partial<ActiveCallData>
  ): Promise<ActiveCallData | null> {
    const current = await this.getActiveCall(conversationId);
    if (!current) return null;

    const next = { ...current, ...patch };
    await this.setActiveCall(conversationId, next);
    return next;
  }

  private async deleteActiveCall(conversationId: string): Promise<void> {
    this.activeCalls.delete(conversationId);
    await this.redisService.deleteKey(this.activeCallKey(conversationId));
  }

  private async getGroupCallParticipants(conversationId: string): Promise<Set<string>> {
    const sharedMembers = await this.redisService.getSetMembers(
      this.groupCallParticipantsKey(conversationId)
    );
    if (sharedMembers.length > 0) return new Set(sharedMembers);
    return this.groupCallParticipants.get(conversationId) || new Set<string>();
  }

  private async addGroupCallParticipant(conversationId: string, userId: string): Promise<void> {
    if (!this.groupCallParticipants.has(conversationId)) {
      this.groupCallParticipants.set(conversationId, new Set());
    }
    this.groupCallParticipants.get(conversationId)!.add(userId);
    await this.redisService.addSetMembers(
      this.groupCallParticipantsKey(conversationId),
      [userId],
      this.activeCallTtlSeconds
    );
  }

  private async removeGroupCallParticipant(conversationId: string, userId: string): Promise<void> {
    this.groupCallParticipants.get(conversationId)?.delete(userId);
    await this.redisService.removeSetMember(this.groupCallParticipantsKey(conversationId), userId);
  }

  private async deleteGroupCallParticipants(conversationId: string): Promise<void> {
    this.groupCallParticipants.delete(conversationId);
    await this.redisService.deleteKey(this.groupCallParticipantsKey(conversationId));
  }

  private getActiveParticipantIds(conversation: Conversation): string[] {
    return conversation.participants
      .filter((participant) => !participant.kickedAt && !participant.leftAt)
      .map((participant) => participant.user?.toString?.() || '')
      .filter(Boolean);
  }

  private resolveDirectTargetUserId(conversation: Conversation, callerId: string, requestedTargetId?: string) {
    const participantIds = this.getActiveParticipantIds(conversation);
    if (requestedTargetId && participantIds.includes(requestedTargetId) && requestedTargetId !== callerId) {
      return requestedTargetId;
    }

    return participantIds.find((participantId) => participantId !== callerId) || '';
  }

  private isSameSession(callData: ActiveCallData | null, sessionId?: string) {
    return !callData?.sessionId || !sessionId || callData.sessionId === sessionId;
  }

  private async finalizeGroupCallIfEmpty(conversationId: string) {
    const participants = await this.getGroupCallParticipants(conversationId);
    if (participants && participants.size > 0) {
      return;
    }

    const callData = await this.getActiveCall(conversationId);
    if (callData?.isGroup) {
      try {
        const callDuration = callData.answerTime
          ? Math.floor((Date.now() - callData.answerTime) / 1000)
          : undefined;

        const callStatus = callData.answered ? CallStatus.ENDED : CallStatus.CANCELLED;

        const message = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(callData.callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: callData.callType,
            callStatus,
            ...(callDuration !== undefined && { callDuration }),
          },
        });

        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        (this.server as any).server
          .of('/')
          .to(`room:${conversationId}`)
          .emit('message:new', message);
      } catch (error) {
        this.logger.error('Error creating call end message:', error);
      }
    }

    await this.deleteActiveCall(conversationId);
    await this.deleteGroupCallParticipants(conversationId);
  }

  private async handleDisconnectFromGroupCalls(userId: string) {
    if (!userId) return;

    for (const [conversationId, participants] of this.groupCallParticipants.entries()) {
      if (!participants.has(userId)) {
        continue;
      }

      await this.removeGroupCallParticipant(conversationId, userId);
      const remainingParticipants = await this.getGroupCallParticipants(conversationId);

      for (const participantId of remainingParticipants) {
        this.server.to(`user:${participantId}`).emit('group-call:peer-left', {
          userId,
          conversationId,
        });
      }

      this.logger.log(
        `User ${userId} disconnected from group call ${conversationId}. Remaining: ${remainingParticipants.size}`
      );

      await this.finalizeGroupCallIfEmpty(conversationId);
    }
  }

  async handleConnection(client: Socket) {
    try {
      const userId = client.handshake.query.userId as string;

      if (!userId) {
        this.logger.warn(`Client ${client.id} connected without userId`);
        client.disconnect();
        return;
      }

      // Store userId in client data for later use
      client.data.userId = userId;

      // Join user's personal room
      client.join(`user:${userId}`);

      this.logger.log(`Call socket connected: ${client.id} for user ${userId}`);
    } catch (error) {
      this.logger.error('Connection error:', error);
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const userId = client.data.userId;
      await this.handleDisconnectFromGroupCalls(userId);
      this.logger.log(`Call socket disconnected: ${client.id} for user ${userId}`);
    } catch (error) {
      this.logger.error('Disconnect error:', error);
    }
  }

  @SubscribeMessage('call:initiate')
  async handleInitialCall(@MessageBody() data: InitiateCallDto, @ConnectedSocket() client: Socket) {
    const callerId = client.data.userId;
    this.logger.log(`User ${callerId} initiating call in conversation ${data.conversationId}`);

    // Get conversation to check type and participants
    const conversation = await this.conversationModel.findById(data.conversationId);
    if (!conversation) {
      return { success: false, error: 'Conversation not found' };
    }

    if (!this.isConversationActiveMember(conversation as any, callerId)) {
      return { success: false, error: 'You are not an active member of this conversation' };
    }

    const existingCall = await this.getActiveCall(data.conversationId);
    if (existingCall?.isGroup) {
      return {
        success: true,
        alreadyActive: true,
        active: true,
        sessionId: existingCall.sessionId,
        callerId: existingCall.callerId,
        callType: existingCall.callType,
      };
    }

    if (existingCall && !existingCall.isGroup) {
      return { success: false, error: 'Cuộc gọi đang diễn ra', active: true };
    }

    const isGroup = conversation.type === 'GROUP';
    const sessionId = randomUUID();
    const targetUserId = isGroup
      ? undefined
      : this.resolveDirectTargetUserId(conversation, callerId, data.targetUserId);

    if (!isGroup && !targetUserId) {
      return { success: false, error: 'Không tìm thấy người nhận cuộc gọi' };
    }

    // Track this call (use conversationId as key)
    await this.setActiveCall(data.conversationId, {
      sessionId,
      startTime: Date.now(),
      callerId,
      targetUserId,
      callType: data.callType,
      answered: false,
      isGroup,
    });

    if (isGroup) {
      // Initialize group call participants with the caller
      await this.addGroupCallParticipant(data.conversationId, callerId);

      // Create an ONGOING call log so members can tap and join while call is active.
      try {
        const startMessage = await this.messageModel.create({
          conversationId: new Types.ObjectId(data.conversationId),
          senderId: new Types.ObjectId(callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: data.callType,
            callStatus: CallStatus.ONGOING,
          },
        });

        await this.conversationModel.findByIdAndUpdate(data.conversationId, {
          lastMessage: startMessage._id,
          updatedAt: new Date(),
        });

        (this.server as any).server
          .of('/')
          .to(`room:${data.conversationId}`)
          .emit('message:new', startMessage);

        await this.patchActiveCall(data.conversationId, {
          startMessageId: startMessage._id.toString(),
        });
      } catch (error) {
        this.logger.error('Error creating ongoing group call message:', error);
      }

      // For GROUP calls, emit to all active participants except caller
      const activeParticipants = conversation.participants.filter(
        (p) => !p.kickedAt && !p.leftAt && p.user.toString() !== callerId
      );

      for (const participant of activeParticipants) {
        this.server.to(`user:${participant.user.toString()}`).emit('call:incoming', {
          callerId,
          conversationId: data.conversationId,
          callType: data.callType,
          sessionId,
          isGroupCall: true,
        });
      }

      this.logger.log(`Group call initiated to ${activeParticipants.length} participants`);
    } else {
      // For DIRECT calls, emit to the target user only
      this.server.to(`user:${targetUserId}`).emit('call:incoming', {
        callerId,
        conversationId: data.conversationId,
        callType: data.callType,
        sessionId,
        isGroupCall: false,
      });
    }

    return { success: true, sessionId };
  }

  @SubscribeMessage('call:answer')
  async handleAnswerCall(@MessageBody() data: AnswerCallDto, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;
    const callerId = data.callerId;
    const conversationId = data.conversationId;
    this.logger.log(`User ${answererId} answered call from ${callerId}`);

    // Mark call as answered and update start time for duration tracking
    let callData = await this.getActiveCall(conversationId);
    if (!callData) {
      return { success: false, error: 'Call is no longer active' };
    }

    if (!this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    if (callData.isGroup) {
      const conversation = await this.conversationModel.findById(conversationId);
      if (!this.isConversationActiveMember(conversation as any, answererId)) {
        return { success: false, error: 'You are not in this conversation' };
      }
    }

    if (!callData.answered) {
      callData = await this.patchActiveCall(conversationId, {
        answered: true,
        answerTime: Date.now(),
      });
      if (!callData) {
        return { success: false, error: 'Call is no longer active' };
      }
    }

    if (callData.isGroup) {
      // Group call: notify existing participants about new joiner
      const participants = await this.getGroupCallParticipants(conversationId);
      if (participants.size === 0) {
        participants.add(callData.callerId);
        await this.addGroupCallParticipant(conversationId, callData.callerId);
      }

      // Idempotent behavior for repeated join calls.
      if (participants.has(answererId)) {
        const existingUsers = Array.from(participants).filter(
          (participantUserId) => participantUserId !== answererId
        );

        this.server.to(`user:${answererId}`).emit('group-call:existing-participants', {
          conversationId,
          participants: existingUsers,
          sessionId: callData.sessionId,
          answerTime: callData.answerTime,
        });

        for (const existingUserId of existingUsers) {
          this.server.to(`user:${existingUserId}`).emit('group-call:new-peer', {
            conversationId,
            sessionId: callData.sessionId,
            userId: answererId,
          });
        }

        return { success: true, alreadyJoined: true, rejoined: true, sessionId: callData.sessionId };
      }

      const existingUsers = Array.from(participants);

      // Tell the new joiner about all existing participants
      this.server.to(`user:${answererId}`).emit('group-call:existing-participants', {
        conversationId,
        participants: existingUsers,
        sessionId: callData.sessionId,
        answerTime: callData.answerTime,
      });

      // Tell each existing participant about the new joiner
      for (const existingUserId of existingUsers) {
        this.server.to(`user:${existingUserId}`).emit('group-call:new-peer', {
          conversationId,
          sessionId: callData.sessionId,
          userId: answererId,
        });
      }

      // Add the new participant
      await this.addGroupCallParticipant(conversationId, answererId);
    } else {
      // 1-1 call: notify caller
      this.server.to(`user:${callerId}`).emit('call:answered', {
        answererId,
        conversationId,
        sessionId: callData.sessionId,
      });
    }
    return { success: true, sessionId: callData.sessionId };
  }

  @SubscribeMessage('group-call:status')
  async handleGroupCallStatus(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const conversation = await this.conversationModel.findById(data.conversationId);

    if (!conversation) {
      return { success: false, error: 'Conversation not found', active: false };
    }

    const isMember = conversation.participants.some(
      (participant) =>
        participant.user.toString() === userId && !participant.kickedAt && !participant.leftAt
    );

    if (!isMember) {
      return { success: false, error: 'You are not in this conversation', active: false };
    }

    const callData = await this.getActiveCall(data.conversationId);
    if (!callData || !callData.isGroup) {
      return { success: true, active: false };
    }

    return {
      success: true,
      active: true,
      conversationId: data.conversationId,
      sessionId: callData.sessionId,
      callerId: callData.callerId,
      callType: callData.callType,
      answerTime: callData.answerTime,
      startTime: callData.startTime,
    };
  }

  @SubscribeMessage('call:reject')
  async handleRejectCall(@MessageBody() data: RejectCallDto, @ConnectedSocket() client: Socket) {
    const rejecterId = client.data.userId;
    const callerId = data.callerId;
    const conversationId = data.conversationId;

    // Get call data
    const callData = await this.getActiveCall(conversationId);

    if (callData && !this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    // Group call reject should not end the room call. Emit a chat message instead of hard-failing caller UI.
    if (callData?.isGroup) {
      const conversation = await this.conversationModel.findById(conversationId);
      if (!this.isConversationActiveMember(conversation as any, rejecterId)) {
        return { success: false, error: 'You are not in this conversation' };
      }

      try {
        const systemMessage = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(rejecterId),
          type: MessageType.SYSTEM,
          content: 'Có thành viên đã từ chối cuộc gọi nhóm',
        });

        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: systemMessage._id,
          updatedAt: new Date(),
        });

        (this.server as any).server
          .of('/')
          .to(`room:${conversationId}`)
          .emit('message:new', systemMessage);
      } catch (error) {
        this.logger.error('Error creating group call reject message:', error);
      }

      this.server.to(`user:${callerId}`).emit('group-call:member-rejected', {
        rejecterId,
        conversationId,
        sessionId: callData.sessionId,
        reason: data.reason || 'declined',
      });

      return { success: true };
    }

    if (callData && !callData.isGroup) {
      try {
        const shouldMarkAsMissed = data.reason === 'busy' || data.reason === 'timeout';
        const message = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: callData.callType,
            callStatus: shouldMarkAsMissed ? CallStatus.MISSED : CallStatus.REJECTED,
          },
        });

        // Update conversation's lastMessage
        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        // Emit to chat namespace so frontend displays the message
        (this.server as any).server
          .of('/')
          .to(`room:${conversationId}`)
          .emit('message:new', message);

        this.logger.log(`Created CALL message for rejected call: ${message._id}`);
      } catch (error) {
        this.logger.error('Error creating call message:', error);
      }

      await this.deleteActiveCall(conversationId);
    }

    this.server.to(`user:${callerId}`).emit('call:rejected', {
      rejecterId,
      conversationId,
      sessionId: callData?.sessionId || data.sessionId,
      reason: data.reason || 'declined',
    });
    return { success: true };
  }
  @SubscribeMessage('call:end')
  async handleEndCall(@MessageBody() data: EndCallDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;
    const targetUserId = data.targetUserId;
    const conversationId = data.conversationId;

    // Get call data
    const callData = await this.getActiveCall(conversationId);

    if (callData && !this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    if (callData?.isGroup) {
      // Group call: only the initiator can end for everyone
      if (userId !== callData.callerId) {
        this.logger.warn(`User ${userId} tried to end group call but is not the initiator`);
        return { success: false, error: 'Only the initiator can end the group call' };
      }

      try {
        let callDuration: number | undefined;
        const isTimeoutEnd = data.reason === 'timeout';
        if (callData.answered && callData.answerTime) {
          callDuration = Math.floor((Date.now() - callData.answerTime) / 1000);
        }

        const message = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(callData.callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: callData.callType,
            callStatus: callData.answered
              ? CallStatus.ENDED
              : isTimeoutEnd
                ? CallStatus.MISSED
                : CallStatus.CANCELLED,
            ...(callDuration !== undefined && { callDuration }),
          },
        });

        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        (this.server as any).server
          .of('/')
          .to(`room:${conversationId}`)
          .emit('message:new', message);
      } catch (error) {
        this.logger.error('Error creating group call message:', error);
      }

      // Notify all active participants (including users who have not answered yet)
      const notifyUserIds = new Set<string>();

      const joinedParticipants = await this.getGroupCallParticipants(conversationId);
      for (const participantId of joinedParticipants) {
        if (participantId && participantId !== userId) {
          notifyUserIds.add(participantId);
        }
      }

      const conversationForNotify = await this.conversationModel.findById(conversationId);
      if (conversationForNotify) {
        for (const participant of conversationForNotify.participants) {
          const participantId = participant.user?.toString?.() || '';
          if (!participantId || participantId === userId) continue;
          if (participant.kickedAt || participant.leftAt) continue;
          notifyUserIds.add(participantId);
        }
      }

      for (const participantId of notifyUserIds) {
        this.server.to(`user:${participantId}`).emit('group-call:ended', {
          endedBy: userId,
          conversationId,
          sessionId: callData.sessionId,
        });
      }

      await this.deleteGroupCallParticipants(conversationId);
      await this.deleteActiveCall(conversationId);
      return { success: true };
    }

    // 1-1 call end (existing logic)
    if (callData) {
      try {
        let callStatus: CallStatus;
        let callDuration: number | undefined;
        const isTimeoutEnd = data.reason === 'timeout';

        if (callData.answered && callData.answerTime) {
          callStatus = CallStatus.ENDED;
          callDuration = Math.floor((Date.now() - callData.answerTime) / 1000);
        } else {
          callStatus = isTimeoutEnd ? CallStatus.MISSED : CallStatus.CANCELLED;
        }

        const message = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(callData.callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: callData.callType,
            callStatus,
            ...(callDuration !== undefined && { callDuration }),
          },
        });

        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        (this.server as any).server
          .of('/')
          .to(`room:${conversationId}`)
          .emit('message:new', message);

        this.logger.log(
          `Created CALL message: ${message._id}, status: ${callStatus}, duration: ${callDuration || 0}s`
        );
      } catch (error) {
        this.logger.error('Error creating call message:', error);
      }

      await this.deleteActiveCall(conversationId);
    }

    this.server.to(`user:${targetUserId}`).emit('call:ended', {
      endedBy: userId,
      conversationId: data.conversationId,
      sessionId: callData?.sessionId || data.sessionId,
    });
    return { success: true };
  }

  // ============ GROUP CALL SIGNALING ============

  @SubscribeMessage('group-call:relay')
  async handleGroupCallRelay(
    @MessageBody()
    data: {
      targetUserId: string;
      conversationId: string;
      type: 'offer' | 'answer' | 'ice-candidate';
      payload: any;
    },
    @ConnectedSocket() client: Socket
  ) {
    const fromUserId = client.data.userId;

    const callData = await this.getActiveCall(data.conversationId);
    if (!callData?.isGroup) {
      return { success: false, error: 'Group call is no longer active' };
    }

    const participants = await this.getGroupCallParticipants(data.conversationId);
    if (!participants.has(fromUserId)) {
      return { success: false, error: 'Sender is not in this group call' };
    }

    if (!participants.has(data.targetUserId)) {
      return { success: false, error: 'Target is not in this group call' };
    }

    this.server.to(`user:${data.targetUserId}`).emit('group-call:relay', {
      fromUserId,
      conversationId: data.conversationId,
      type: data.type,
      payload: data.payload,
    });
    return { success: true };
  }

  @SubscribeMessage('group-call:leave')
  async handleGroupCallLeave(
    @MessageBody() data: { conversationId: string },
    @ConnectedSocket() client: Socket
  ) {
    const userId = client.data.userId;
    const participants = await this.getGroupCallParticipants(data.conversationId);

    if (participants.has(userId)) {
      await this.removeGroupCallParticipant(data.conversationId, userId);
      const remainingParticipants = await this.getGroupCallParticipants(data.conversationId);

      // Notify remaining participants
      for (const participantId of remainingParticipants) {
        this.server.to(`user:${participantId}`).emit('group-call:peer-left', {
          userId,
          conversationId: data.conversationId,
        });
      }

      this.logger.log(
        `User ${userId} left group call ${data.conversationId}. Remaining: ${remainingParticipants.size}`
      );

      // Keep group call active while at least one participant is still inside.
      // End only when no one is left in the room.
      await this.finalizeGroupCallIfEmpty(data.conversationId);
    }

    return { success: true };
  }
  @SubscribeMessage('call:offer')
  async handleOffer(@MessageBody() data: SdpDto, @ConnectedSocket() client: Socket) {
    const callerId = client.data.userId;
    this.logger.log(`[Signaling] Relaying OFFER from ${callerId} to ${data.targetUserId}`);

    const callData = await this.getActiveCall(data.conversationId);
    if (callData && !this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    const sessionId = callData?.sessionId || data.sessionId;
    this.server.to(`user:${data.targetUserId}`).emit('call:offer', {
      callerId,
      conversationId: data.conversationId,
      sessionId,
      sdp: data.sdp,
    });
    return { success: true, sessionId };
  }
  @SubscribeMessage('call:answer-sdp')
  async handleAnswerSdp(@MessageBody() data: SdpDto, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;
    this.logger.log(`[Signaling] Relaying ANSWER-SDP from ${answererId} to ${data.targetUserId}`);

    const callData = await this.getActiveCall(data.conversationId);
    if (callData && !this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    const sessionId = callData?.sessionId || data.sessionId;
    this.server.to(`user:${data.targetUserId}`).emit('call:answer-sdp', {
      answererId,
      conversationId: data.conversationId,
      sessionId,
      sdp: data.sdp,
    });
    return { success: true, sessionId };
  }
  @SubscribeMessage('call:ice-candidate')
  async handleIceCandidate(@MessageBody() data: IceCandidateDto, @ConnectedSocket() client: Socket) {
    const senderId = client.data.userId;
    this.logger.log(
      `[Signaling] Relaying ICE-CANDIDATE from ${senderId} to userId=${data.targetUserId}. Full payload: ${JSON.stringify(data)}`
    );

    const callData = await this.getActiveCall(data.conversationId);
    if (callData && !this.isSameSession(callData, data.sessionId)) {
      return { success: false, error: 'Stale call session' };
    }

    const sessionId = callData?.sessionId || data.sessionId;

    if (data.targetUserId) {
      this.server.to(`user:${data.targetUserId}`).emit('call:ice-candidate', {
        senderId,
        conversationId: data.conversationId,
        sessionId,
        candidate: data.candidate,
      });
    } else {
      this.logger.error(`[Signaling] Missing targetUserId for ICE candidate from ${senderId}`);
    }
    return { success: true, sessionId };
  }

  @SubscribeMessage('call:error:log')
  async handleClientErrorLog(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    this.logger.error(`[FRONTEND_ERROR] from User ${client.data.userId}: ${data.error}`);
  }
}
