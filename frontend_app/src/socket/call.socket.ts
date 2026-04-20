import { io, Socket } from "socket.io-client";
import { API_CONFIG } from "../config/api.config";
import {
  CallAnsweredPayload,
  CallAnswerSdpPayload,
  CallEndedPayload,
  CallIceCandidatePayload,
  CallIncomingPayload,
  CallOfferPayload,
  CallRejectedPayload,
  CallType,
  GroupCallEndedPayload,
  GroupCallExistingParticipantsPayload,
  GroupCallNewPeerPayload,
  GroupCallPeerLeftPayload,
  GroupCallRelayPayload,
  GroupCallRelayType,
  GroupCallStatusResponse,
} from "../types/call";

const CALL_SOCKET_URL = API_CONFIG.SOCKET_URLs.CALL;

interface AckResponse {
  success: boolean;
  error?: string;
  sessionId?: string;
}

type CallSocketEventPayloadMap = {
  "call:incoming": CallIncomingPayload;
  "call:answered": CallAnsweredPayload;
  "call:rejected": CallRejectedPayload;
  "call:ended": CallEndedPayload;
  "call:offer": CallOfferPayload;
  "call:answer-sdp": CallAnswerSdpPayload;
  "call:ice-candidate": CallIceCandidatePayload;
  "group-call:existing-participants": GroupCallExistingParticipantsPayload;
  "group-call:new-peer": GroupCallNewPeerPayload;
  "group-call:relay": GroupCallRelayPayload;
  "group-call:peer-left": GroupCallPeerLeftPayload;
  "group-call:ended": GroupCallEndedPayload;
};

type CallSocketEventName = keyof CallSocketEventPayloadMap;
type CallSocketEventCallback<T extends CallSocketEventName> = (
  data: CallSocketEventPayloadMap[T],
) => void;

class CallSocket {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;
  private listeners: {
    [K in CallSocketEventName]: Set<CallSocketEventCallback<K>>;
  } = {
    "call:incoming": new Set(),
    "call:answered": new Set(),
    "call:rejected": new Set(),
    "call:ended": new Set(),
    "call:offer": new Set(),
    "call:answer-sdp": new Set(),
    "call:ice-candidate": new Set(),
    "group-call:existing-participants": new Set(),
    "group-call:new-peer": new Set(),
    "group-call:relay": new Set(),
    "group-call:peer-left": new Set(),
    "group-call:ended": new Set(),
  };

  connect(userId: string, token: string) {
    if (this.socket && this.currentUserId === userId) {
      this.socket.auth = { token };

      if (this.socket.connected) {
        console.log("[CallSocket] Already connected for user:", userId);
        return;
      }

      console.log(
        "[CallSocket] Reconnecting existing socket for user:",
        userId,
      );
      this.socket.connect();
      return;
    }

    if (this.socket) {
      this.disconnect();
    }

    console.log("[CallSocket] Connecting for user:", userId);
    this.currentUserId = userId;

    this.socket = io(CALL_SOCKET_URL, {
      query: { userId },
      auth: { token },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: API_CONFIG.SOCKET_RECONNECTION_ATTEMPTS,
      reconnectionDelay: API_CONFIG.SOCKET_RECONNECTION_DELAY,
    });

    this.setupListeners();
    this.attachManagedListeners();
  }

  private setupListeners() {
    if (!this.socket) return;

    this.socket.on("connect", () => {
      console.log("[CallSocket] Connected with socket ID:", this.socket?.id);
    });

    this.socket.on("disconnect", (reason) => {
      console.log("[CallSocket] Disconnected:", reason);
    });

    this.socket.on("connect_error", (err) => {
      console.error("[CallSocket] Connection error:", err);
    });
  }

  private attachManagedListeners() {
    if (!this.socket) return;

    for (const [eventName, callbacks] of Object.entries(
      this.listeners,
    ) as Array<
      [CallSocketEventName, Set<CallSocketEventCallback<CallSocketEventName>>]
    >) {
      callbacks.forEach((callback) => {
        this.socket?.on(eventName, callback as any);
      });
    }
  }

  private addEventListener<T extends CallSocketEventName>(
    eventName: T,
    callback: CallSocketEventCallback<T>,
  ) {
    const callbacks = this.listeners[eventName] as Set<
      CallSocketEventCallback<T>
    >;
    const hadCallback = callbacks.has(callback);
    callbacks.add(callback);

    if (!hadCallback) {
      this.socket?.on(eventName, callback as any);
    }
  }

  private removeEventListener<T extends CallSocketEventName>(
    eventName: T,
    callback: CallSocketEventCallback<T>,
  ) {
    const callbacks = this.listeners[eventName] as Set<
      CallSocketEventCallback<T>
    >;
    if (!callbacks.has(callback)) return;

    callbacks.delete(callback);
    this.socket?.off(eventName, callback as any);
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
    this.addEventListener("call:incoming", callback);
  }

  offIncomingCall(callback: (data: CallIncomingPayload) => void) {
    this.removeEventListener("call:incoming", callback);
  }

  onCallAnswered(callback: (data: CallAnsweredPayload) => void) {
    this.addEventListener("call:answered", callback);
  }

  offCallAnswered(callback: (data: CallAnsweredPayload) => void) {
    this.removeEventListener("call:answered", callback);
  }

  onCallRejected(callback: (data: CallRejectedPayload) => void) {
    this.addEventListener("call:rejected", callback);
  }

  offCallRejected(callback: (data: CallRejectedPayload) => void) {
    this.removeEventListener("call:rejected", callback);
  }

  onCallEnded(callback: (data: CallEndedPayload) => void) {
    this.addEventListener("call:ended", callback);
  }

  offCallEnded(callback: (data: CallEndedPayload) => void) {
    this.removeEventListener("call:ended", callback);
  }

  onCallOffer(callback: (data: CallOfferPayload) => void) {
    this.addEventListener("call:offer", callback);
  }

  offCallOffer(callback: (data: CallOfferPayload) => void) {
    this.removeEventListener("call:offer", callback);
  }

  onCallAnswerSdp(callback: (data: CallAnswerSdpPayload) => void) {
    this.addEventListener("call:answer-sdp", callback);
  }

  offCallAnswerSdp(callback: (data: CallAnswerSdpPayload) => void) {
    this.removeEventListener("call:answer-sdp", callback);
  }

  onCallIceCandidate(callback: (data: CallIceCandidatePayload) => void) {
    this.addEventListener("call:ice-candidate", callback);
  }

  offCallIceCandidate(callback: (data: CallIceCandidatePayload) => void) {
    this.removeEventListener("call:ice-candidate", callback);
  }

  onGroupCallExistingParticipants(
    callback: (data: GroupCallExistingParticipantsPayload) => void,
  ) {
    this.addEventListener("group-call:existing-participants", callback);
  }

  offGroupCallExistingParticipants(
    callback: (data: GroupCallExistingParticipantsPayload) => void,
  ) {
    this.removeEventListener("group-call:existing-participants", callback);
  }

  onGroupCallNewPeer(callback: (data: GroupCallNewPeerPayload) => void) {
    this.addEventListener("group-call:new-peer", callback);
  }

  offGroupCallNewPeer(callback: (data: GroupCallNewPeerPayload) => void) {
    this.removeEventListener("group-call:new-peer", callback);
  }

  onGroupCallRelay(callback: (data: GroupCallRelayPayload) => void) {
    this.addEventListener("group-call:relay", callback);
  }

  offGroupCallRelay(callback: (data: GroupCallRelayPayload) => void) {
    this.removeEventListener("group-call:relay", callback);
  }

  onGroupCallPeerLeft(callback: (data: GroupCallPeerLeftPayload) => void) {
    this.addEventListener("group-call:peer-left", callback);
  }

  offGroupCallPeerLeft(callback: (data: GroupCallPeerLeftPayload) => void) {
    this.removeEventListener("group-call:peer-left", callback);
  }

  onGroupCallEnded(callback: (data: GroupCallEndedPayload) => void) {
    this.addEventListener("group-call:ended", callback);
  }

  offGroupCallEnded(callback: (data: GroupCallEndedPayload) => void) {
    this.removeEventListener("group-call:ended", callback);
  }

  emitInitiateCall(
    data: { targetUserId: string; conversationId: string; callType: CallType },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:initiate", data, callback);
    } else {
      this.socket?.emit("call:initiate", data);
    }
  }

  emitAnswerCall(
    data: { callerId: string; conversationId: string; sessionId?: string },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:answer", data, callback);
    } else {
      this.socket?.emit("call:answer", data);
    }
  }

  emitRejectCall(
    data: {
      callerId: string;
      conversationId: string;
      sessionId?: string;
      reason?: "busy" | "declined" | "timeout";
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:reject", data, callback);
    } else {
      this.socket?.emit("call:reject", data);
    }
  }

  emitEndCall(
    data: {
      targetUserId: string;
      conversationId: string;
      sessionId?: string;
      reason?: "hangup" | "timeout";
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:end", data, callback);
    } else {
      this.socket?.emit("call:end", data);
    }
  }

  emitOffer(
    data: {
      targetUserId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:offer", data, callback);
    } else {
      this.socket?.emit("call:offer", data);
    }
  }

  emitAnswerSdp(
    data: {
      targetUserId: string;
      conversationId: string;
      sessionId?: string;
      sdp: { type: string | null; sdp: string };
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:answer-sdp", data, callback);
    } else {
      this.socket?.emit("call:answer-sdp", data);
    }
  }

  emitIceCandidate(
    data: {
      targetUserId: string;
      conversationId: string;
      sessionId?: string;
      candidate: {
        candidate?: string;
        sdpMLineIndex?: number | null;
        sdpMid?: string | null;
      };
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("call:ice-candidate", data, callback);
    } else {
      this.socket?.emit("call:ice-candidate", data);
    }
  }

  emitGroupCallRelay(
    data: {
      targetUserId: string;
      conversationId: string;
      type: GroupCallRelayType;
      payload: any;
    },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("group-call:relay", data, callback);
    } else {
      this.socket?.emit("group-call:relay", data);
    }
  }

  emitGroupCallLeave(
    data: { conversationId: string },
    callback?: (response: AckResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("group-call:leave", data, callback);
    } else {
      this.socket?.emit("group-call:leave", data);
    }
  }

  emitGroupCallStatus(
    data: { conversationId: string },
    callback?: (response: GroupCallStatusResponse) => void,
  ) {
    if (callback) {
      this.socket?.emit("group-call:status", data, callback);
    } else {
      this.socket?.emit("group-call:status", data);
    }
  }
}

export const callSocket = new CallSocket();
