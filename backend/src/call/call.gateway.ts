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
    }
  >();

  constructor(
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<Conversation>
  ) {}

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
    if (callData) {
      callData.answered = true;
      callData.answerTime = Date.now();
    }

    this.server.to(`user:${callerId}`).emit('call:answered', {
      answererId,
      conversationId,
    });
    return { success: true };
  }
  @SubscribeMessage('call:reject')
  async handleRejectCall(@MessageBody() data: RejectCallDto, @ConnectedSocket() client: Socket) {
    const rejecterId = client.data.userId;
    const callerId = data.callerId;
    const conversationId = data.conversationId;

    // Get call data
    const callData = this.activeCalls.get(conversationId);

    // For GROUP calls, don't create REJECTED message (other members may still join)
    // Only create REJECTED message for DIRECT calls
    if (callData && !callData.isGroup) {
      try {
        const message = await this.messageModel.create({
          conversationId: new Types.ObjectId(conversationId),
          senderId: new Types.ObjectId(callerId),
          type: MessageType.CALL,
          content: '',
          callData: {
            callType: callData.callType,
            callStatus: data.reason === 'busy' ? CallStatus.MISSED : CallStatus.REJECTED,
          },
        });

        // Update conversation's lastMessage
        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        // Emit to chat namespace so frontend displays the message
        this.server.of('/').to(`room:${conversationId}`).emit('message:new', message);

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

    if (callData) {
      try {
        let callStatus: CallStatus;
        let callDuration: number | undefined;

        if (callData.answered && callData.answerTime) {
          // Call was answered - it's an ENDED call with duration
          callStatus = CallStatus.ENDED;
          callDuration = Math.floor((Date.now() - callData.answerTime) / 1000); // seconds
        } else {
          // Call was not answered - caller cancelled
          callStatus = CallStatus.CANCELLED;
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

        // Update conversation's lastMessage
        await this.conversationModel.findByIdAndUpdate(conversationId, {
          lastMessage: message._id,
          updatedAt: new Date(),
        });

        // Emit to chat namespace so frontend displays the message
        this.server.of('/').to(`room:${conversationId}`).emit('message:new', message);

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
  @SubscribeMessage('call:offer')
  async handleOffer(@MessageBody() data: SdpDto, @ConnectedSocket() client: Socket) {
    const callerId = client.data.userId;
    this.server.to(`user:${data.targetUserId}`).emit('call:offer', {
      callerId,
      conversationId: data.conversationId,
      sdp: data.sdp,
    });
    return { success: true };
  }
  @SubscribeMessage('call:answer-sdp')
  async handleAnswerSdp(@MessageBody() data: SdpDto, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;

    this.server.to(`user:${data.targetUserId}`).emit('call:answer-sdp', {
      answererId,
      conversationId: data.conversationId,
      sdp: data.sdp,
    });
    return { success: true };
  }
  @SubscribeMessage('call:ice-candidate')
  async handleIceCandidate(
    @MessageBody() data: IceCandidateDto,
    @ConnectedSocket() client: Socket
  ) {
    const senderId = client.data.userId;

    this.server.to(`user:${data.targetUserId}`).emit('call:ice-candidate', {
      senderId,
      conversationId: data.conversationId,
      candidate: data.candidate,
    });
    return { success: true };
  }
}
