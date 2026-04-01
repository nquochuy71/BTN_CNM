import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '../config/api.config';
import {
    CallAnsweredPayload,
    CallAnswerSdpPayload,
    CallEndedPayload,
    CallIceCandidatePayload,
    CallIncomingPayload,
    CallOfferPayload,
    CallRejectedPayload,
    CallType,
} from '../types/call';

const CALL_SOCKET_URL = API_CONFIG.SOCKET_URLs.CALL;

interface AckResponse {
  success: boolean;
  error?: string;
}

class CallSocket {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;

  connect(userId: string, token: string) {
    if (this.socket && this.socket.connected && this.currentUserId === userId) {
      console.log('[CallSocket] Already connected for user:', userId);
      return;
    }

    if (this.socket) {
      this.disconnect();
    }

    console.log('[CallSocket] Connecting for user:', userId);
    this.currentUserId = userId;

    this.socket = io(CALL_SOCKET_URL, {
      query: { userId },
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: API_CONFIG.SOCKET_RECONNECTION_ATTEMPTS,
      reconnectionDelay: API_CONFIG.SOCKET_RECONNECTION_DELAY,
    });

    this.setupListeners();
  }

  private setupListeners() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      console.log('[CallSocket] Connected with socket ID:', this.socket?.id);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('[CallSocket] Disconnected:', reason);
    });

    this.socket.on('connect_error', (err) => {
      console.error('[CallSocket] Connection error:', err);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
      this.currentUserId = null;
    }
  }

  isConnected() {
    return Boolean(this.socket?.connected);
  }

  onIncomingCall(callback: (data: CallIncomingPayload) => void) {
    this.socket?.on('call:incoming', callback);
  }

  offIncomingCall(callback: (data: CallIncomingPayload) => void) {
    this.socket?.off('call:incoming', callback);
  }

  onCallAnswered(callback: (data: CallAnsweredPayload) => void) {
    this.socket?.on('call:answered', callback);
  }

  offCallAnswered(callback: (data: CallAnsweredPayload) => void) {
    this.socket?.off('call:answered', callback);
  }

  onCallRejected(callback: (data: CallRejectedPayload) => void) {
    this.socket?.on('call:rejected', callback);
  }

  offCallRejected(callback: (data: CallRejectedPayload) => void) {
    this.socket?.off('call:rejected', callback);
  }

  onCallEnded(callback: (data: CallEndedPayload) => void) {
    this.socket?.on('call:ended', callback);
  }

  offCallEnded(callback: (data: CallEndedPayload) => void) {
    this.socket?.off('call:ended', callback);
  }

  onCallOffer(callback: (data: CallOfferPayload) => void) {
    this.socket?.on('call:offer', callback);
  }

  offCallOffer(callback: (data: CallOfferPayload) => void) {
    this.socket?.off('call:offer', callback);
  }

  onCallAnswerSdp(callback: (data: CallAnswerSdpPayload) => void) {
    this.socket?.on('call:answer-sdp', callback);
  }

  offCallAnswerSdp(callback: (data: CallAnswerSdpPayload) => void) {
    this.socket?.off('call:answer-sdp', callback);
  }

  onCallIceCandidate(callback: (data: CallIceCandidatePayload) => void) {
    this.socket?.on('call:ice-candidate', callback);
  }

  offCallIceCandidate(callback: (data: CallIceCandidatePayload) => void) {
    this.socket?.off('call:ice-candidate', callback);
  }

  emitInitiateCall(
    data: { targetUserId: string; conversationId: string; callType: CallType },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:initiate', data, callback);
  }

  emitAnswerCall(
    data: { callerId: string; conversationId: string },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:answer', data, callback);
  }

  emitRejectCall(
    data: { callerId: string; conversationId: string; reason?: 'busy' | 'declined' | 'timeout' },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:reject', data, callback);
  }

  emitEndCall(
    data: { targetUserId: string; conversationId: string },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:end', data, callback);
  }

  emitOffer(
    data: {
      targetUserId: string;
      conversationId: string;
      sdp: { type: string | null; sdp: string };
    },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:offer', data, callback);
  }

  emitAnswerSdp(
    data: {
      targetUserId: string;
      conversationId: string;
      sdp: { type: string | null; sdp: string };
    },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:answer-sdp', data, callback);
  }

  emitIceCandidate(
    data: {
      targetUserId: string;
      conversationId: string;
      candidate: {
        candidate?: string;
        sdpMLineIndex?: number | null;
        sdpMid?: string | null;
      };
    },
    callback?: (response: AckResponse) => void
  ) {
    this.socket?.emit('call:ice-candidate', data, callback);
  }
}

export const callSocket = new CallSocket();
