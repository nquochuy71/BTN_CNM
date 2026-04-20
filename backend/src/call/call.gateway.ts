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
import { Message, MessageType, CallStatus } from '../chat/entities/message.entity';
import { Conversation } from '../conversation/entities/conversation.entity';
import {
  AnswerCallDto,
  EndCallDto,
  IceCandidateDto,
  InitiateCallDto,
  RejectCallDto,
  SdpDto,
} from './dto/call.dto';

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/call',
})
export class CallGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private logger = new Logger('CallGateway');

  // Track active calls: Map<conversationId, callData>
  private activeCalls = new Map<
    string,
    {
      startTime: number;
      callerId: string;
      callType: 'video' | 'audio';
      answered: boolean;
      answerTime?: number;
      isGroup: boolean;
      startMessageId?: string;
    }
  >();

  // Track group call participants: Map<conversationId, Set<userId>>
  private groupCallParticipants = new Map<string, Set<string>>();

  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<Conversation>
  ) {}

  private isConversationActiveMember(conversation: Conversation | null, userId: string) {
    if (!conversation || !userId) return false;
    return conversation.participants.some(
      (participant) =>
        participant.user?.toString?.() === userId && !participant.kickedAt && !participant.leftAt
    );
  }

  private async finalizeGroupCallIfEmpty(conversationId: string) {
    const participants = this.groupCallParticipants.get(conversationId);
    if (participants && participants.size > 0) {
      return;
    }

    const callData = this.activeCalls.get(conversationId);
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

    this.activeCalls.delete(conversationId);
    this.groupCallParticipants.delete(conversationId);
  }

  private async handleDisconnectFromGroupCalls(userId: string) {
    if (!userId) return;

    for (const [conversationId, participants] of this.groupCallParticipants.entries()) {
      if (!participants.has(userId)) {
        continue;
      }

      participants.delete(userId);

      for (const participantId of participants) {
        this.server.to(`user:${participantId}`).emit('group-call:peer-left', {
          userId,
          conversationId,
        });
      }

      this.logger.log(
        `User ${userId} disconnected from group call ${conversationId}. Remaining: ${participants.size}`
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

    const existingCall = this.activeCalls.get(data.conversationId);
    if (existingCall?.isGroup) {
      return {
        success: true,
        alreadyActive: true,
        active: true,
        callerId: existingCall.callerId,
        callType: existingCall.callType,
      };
    }

    const isGroup = conversation.type === 'GROUP';

    // Track this call (use conversationId as key)
    this.activeCalls.set(data.conversationId, {
      startTime: Date.now(),
      callerId,
      callType: data.callType,
      answered: false,
      isGroup,
    });

    if (isGroup) {
      // Initialize group call participants with the caller
      this.groupCallParticipants.set(data.conversationId, new Set([callerId]));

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

        const activeCall = this.activeCalls.get(data.conversationId);
        if (activeCall) {
          activeCall.startMessageId = startMessage._id.toString();
        }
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
          isGroupCall: true,
        });
      }

      this.logger.log(`Group call initiated to ${activeParticipants.length} participants`);
    } else {
      // For DIRECT calls, emit to the target user only
      this.server.to(`user:${data.targetUserId}`).emit('call:incoming', {
        callerId,
        conversationId: data.conversationId,
        callType: data.callType,
        isGroupCall: false,
      });
    }

    return { success: true };
  }

  @SubscribeMessage('call:answer')
  async handleAnswerCall(@MessageBody() data: AnswerCallDto, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;
    const callerId = data.callerId;
    const conversationId = data.conversationId;
    this.logger.log(`User ${answererId} answered call from ${callerId}`);

    // Mark call as answered and update start time for duration tracking
    const callData = this.activeCalls.get(conversationId);
    if (!callData) {
      return { success: false, error: 'Call is no longer active' };
    }

    if (callData.isGroup) {
      const conversation = await this.conversationModel.findById(conversationId);
      if (!this.isConversationActiveMember(conversation as any, answererId)) {
        return { success: false, error: 'You are not in this conversation' };
      }
    }

    if (!callData.answered) {
      callData.answered = true;
      callData.answerTime = Date.now();
    }

    if (callData.isGroup) {
      // Group call: notify existing participants about new joiner
      let participants = this.groupCallParticipants.get(conversationId);
      if (!participants) {
        participants = new Set([callData.callerId]);
        this.groupCallParticipants.set(conversationId, participants);
      }

      // Idempotent behavior for repeated join calls.
      if (participants.has(answererId)) {
        const existingUsers = Array.from(participants).filter(
          (participantUserId) => participantUserId !== answererId
        );

        this.server.to(`user:${answererId}`).emit('group-call:existing-participants', {
          conversationId,
          participants: existingUsers,
          answerTime: callData.answerTime,
        });

        for (const existingUserId of existingUsers) {
          this.server.to(`user:${existingUserId}`).emit('group-call:new-peer', {
            conversationId,
            userId: answererId,
          });
        }

        return { success: true, alreadyJoined: true, rejoined: true };
      }

      const existingUsers = Array.from(participants);

      // Tell the new joiner about all existing participants
      this.server.to(`user:${answererId}`).emit('group-call:existing-participants', {
        conversationId,
        participants: existingUsers,
        answerTime: callData.answerTime,
      });

      // Tell each existing participant about the new joiner
      for (const existingUserId of existingUsers) {
        this.server.to(`user:${existingUserId}`).emit('group-call:new-peer', {
          conversationId,
          userId: answererId,
        });
      }

      // Add the new participant
      participants.add(answererId);
    } else {
      // 1-1 call: notify caller
      this.server.to(`user:${callerId}`).emit('call:answered', {
        answererId,
        conversationId,
      });
    }
    return { success: true };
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

    const callData = this.activeCalls.get(data.conversationId);
    if (!callData || !callData.isGroup) {
      return { success: true, active: false };
    }

    return {
      success: true,
      active: true,
      conversationId: data.conversationId,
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
    const callData = this.activeCalls.get(conversationId);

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

      this.activeCalls.delete(conversationId);
    }

    this.server.to(`user:${callerId}`).emit('call:rejected', {
      rejecterId,
      conversationId,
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
    const callData = this.activeCalls.get(conversationId);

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

      const joinedParticipants = this.groupCallParticipants.get(conversationId);
      if (joinedParticipants) {
        for (const participantId of joinedParticipants) {
          if (participantId && participantId !== userId) {
            notifyUserIds.add(participantId);
          }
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
        });
      }

      this.groupCallParticipants.delete(conversationId);
      this.activeCalls.delete(conversationId);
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

      this.activeCalls.delete(conversationId);
    }

    this.server.to(`user:${targetUserId}`).emit('call:ended', {
      endedBy: userId,
      conversationId: data.conversationId,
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

    const callData = this.activeCalls.get(data.conversationId);
    if (!callData?.isGroup) {
      return { success: false, error: 'Group call is no longer active' };
    }

    const participants = this.groupCallParticipants.get(data.conversationId);
    if (!participants?.has(fromUserId)) {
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
    const participants = this.groupCallParticipants.get(data.conversationId);

    if (participants && participants.has(userId)) {
      participants.delete(userId);

      // Notify remaining participants
      for (const participantId of participants) {
        this.server.to(`user:${participantId}`).emit('group-call:peer-left', {
          userId,
          conversationId: data.conversationId,
        });
      }

      this.logger.log(
        `User ${userId} left group call ${data.conversationId}. Remaining: ${participants.size}`
      );

      // Keep group call active while at least one participant is still inside.
      // End only when no one is left in the room.
      await this.finalizeGroupCallIfEmpty(data.conversationId);
    }

    return { success: true };
  }
  @SubscribeMessage('call:offer')
  async handleOffer(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    const callerId = client.data.userId;
    this.logger.log(`[Signaling] Relaying OFFER from ${callerId} to ${data.targetUserId}`);
    this.server.to(`user:${data.targetUserId}`).emit('call:offer', {
      callerId,
      conversationId: data.conversationId,
      sdp: data.sdp,
    });
    return { success: true };
  }
  @SubscribeMessage('call:answer-sdp')
  async handleAnswerSdp(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;
    this.logger.log(`[Signaling] Relaying ANSWER-SDP from ${answererId} to ${data.targetUserId}`);

    this.server.to(`user:${data.targetUserId}`).emit('call:answer-sdp', {
      answererId,
      conversationId: data.conversationId,
      sdp: data.sdp,
    });
    return { success: true };
  }
  @SubscribeMessage('call:ice-candidate')
  async handleIceCandidate(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    const senderId = client.data.userId;
    this.logger.log(
      `[Signaling] Relaying ICE-CANDIDATE from ${senderId} to userId=${data.targetUserId}. Full payload: ${JSON.stringify(data)}`
    );

    if (data.targetUserId) {
      this.server.to(`user:${data.targetUserId}`).emit('call:ice-candidate', {
        senderId,
        conversationId: data.conversationId,
        candidate: data.candidate,
      });
    } else {
      this.logger.error(`[Signaling] Missing targetUserId for ICE candidate from ${senderId}`);
    }
    return { success: true };
  }

  @SubscribeMessage('call:error:log')
  async handleClientErrorLog(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    this.logger.error(`[FRONTEND_ERROR] from User ${client.data.userId}: ${data.error}`);
  }
}
