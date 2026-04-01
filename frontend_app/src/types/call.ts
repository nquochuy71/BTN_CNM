export type CallType = 'video' | 'audio';

export type CallRole = 'caller' | 'callee';

export type CallLifecycle =
  | 'dialing'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'ended'
  | 'failed';

export interface CallIncomingPayload {
  callerId: string;
  conversationId: string;
  callType: CallType;
  isGroupCall?: boolean;
}

export interface CallAnsweredPayload {
  answererId: string;
  conversationId: string;
}

export interface CallRejectedPayload {
  rejecterId: string;
  conversationId: string;
  reason?: 'busy' | 'declined' | 'timeout';
}

export interface CallEndedPayload {
  endedBy: string;
  conversationId: string;
}

export interface CallOfferPayload {
  callerId: string;
  conversationId: string;
  sdp: {
    type: string | null;
    sdp: string;
  };
}

export interface CallAnswerSdpPayload {
  answererId: string;
  conversationId: string;
  sdp: {
    type: string | null;
    sdp: string;
  };
}

export interface CallIceCandidatePayload {
  senderId: string;
  conversationId: string;
  candidate: {
    candidate?: string;
    sdpMLineIndex?: number | null;
    sdpMid?: string | null;
  };
}
