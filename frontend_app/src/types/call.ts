export type CallType = "video" | "audio";

export type CallRole = "caller" | "callee";

export type CallLifecycle =
  | "dialing"
  | "ringing"
  | "connecting"
  | "connected"
  | "ended"
  | "failed";

export interface CallIncomingPayload {
  callerId: string;
  conversationId: string;
  callType: CallType;
  sessionId?: string;
  isGroupCall?: boolean;
}

export interface CallAnsweredPayload {
  answererId: string;
  conversationId: string;
  sessionId?: string;
}

export interface CallRejectedPayload {
  rejecterId: string;
  conversationId: string;
  sessionId?: string;
  reason?: "busy" | "declined" | "timeout";
}

export interface CallEndedPayload {
  endedBy: string;
  conversationId: string;
  sessionId?: string;
}

export interface CallOfferPayload {
  callerId: string;
  conversationId: string;
  sessionId?: string;
  sdp: {
    type: string | null;
    sdp: string;
  };
}

export interface CallAnswerSdpPayload {
  answererId: string;
  conversationId: string;
  sessionId?: string;
  sdp: {
    type: string | null;
    sdp: string;
  };
}

export interface CallIceCandidatePayload {
  senderId: string;
  conversationId: string;
  sessionId?: string;
  candidate: {
    candidate?: string;
    sdpMLineIndex?: number | null;
    sdpMid?: string | null;
  };
}

export type GroupCallRelayType = "offer" | "answer" | "ice-candidate";

export interface GroupCallExistingParticipantsPayload {
  conversationId: string;
  sessionId?: string;
  participants: string[];
  answerTime?: number;
}

export interface GroupCallNewPeerPayload {
  conversationId: string;
  sessionId?: string;
  userId: string;
}

export interface GroupCallRelayPayload {
  fromUserId: string;
  conversationId: string;
  type: GroupCallRelayType;
  payload: any;
}

export interface GroupCallPeerLeftPayload {
  userId: string;
  conversationId: string;
}

export interface GroupCallEndedPayload {
  endedBy: string;
  conversationId: string;
  sessionId?: string;
  reason?: string;
}

export interface GroupCallStatusResponse {
  success: boolean;
  active: boolean;
  conversationId?: string;
  sessionId?: string;
  callerId?: string;
  callType?: CallType;
  answerTime?: number;
  startTime?: number;
  error?: string;
}
