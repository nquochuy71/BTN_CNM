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
    const targetUserId = data.targetUserId;
    this.logger.log(`User ${callerId} calling ${targetUserId}`);

    this.server.to(`user:${targetUserId}`).emit('call:incoming', {
      callerId,
      conversationId: data.conversationId,
      callType: data.callType,
    });

    return { success: true };
  }

  @SubscribeMessage('call:answer')
  async handleAnswerCall(@MessageBody() data: AnswerCallDto, @ConnectedSocket() client: Socket) {
    const answererId = client.data.userId;
    const callerId = data.callerId;
    const conversationId = data.conversationId;
    this.logger.log(`User ${answererId} answered call from ${callerId}`);
    this.server.to(`user:${callerId}`).emit('call:answered', {
      answererId,
      conversationId,
    });
    return { success: true };
  }
  @SubscribeMessage('call:reject')
  async handleRejectCall(@MessageBody() data: RejectCallDto, @ConnectedSocket() client: Socket) {
    const rejecterId = client.data.userId;

    this.server.to(`user:${data.callerId}`).emit('call:rejected', {
      rejecterId,
      conversationId: data.conversationId,
      reason: data.reason || 'declined',
    });
    return { success: true };
  }
  @SubscribeMessage('call:end')
  async handleEndCall(@MessageBody() data: EndCallDto, @ConnectedSocket() client: Socket) {
    const userId = client.data.userId;

    this.server.to(`user:${data.targetUserId}`).emit('call:ended', {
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
