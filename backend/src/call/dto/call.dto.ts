// Khi User A gọi cho User B
export class InitiateCallDto {
  targetUserId: string; // ID của User B
  conversationId: string; // ID conversation
  callType: 'video' | 'audio'; // Loại cuộc gọi
}
// Khi User B bắt máy
export class AnswerCallDto {
  callerId: string; // ID của User A (người gọi)
  conversationId: string;
  sessionId?: string;
}
// Khi User B từ chối
export class RejectCallDto {
  callerId: string;
  conversationId: string;
  sessionId?: string;
  reason?: 'busy' | 'declined' | 'timeout';
}
// Khi kết thúc cuộc gọi
export class EndCallDto {
  targetUserId: string;
  conversationId: string;
  sessionId?: string;
  reason?: 'hangup' | 'timeout';
}
// ICE Candidate - đường đi kết nối giữa 2 browser
export class IceCandidateDto {
  targetUserId: string;
  conversationId: string;
  sessionId?: string;
  candidate: RTCIceCandidateInit; // Type có sẵn trong TypeScript
}
// SDP - mô tả khả năng media (codec, resolution...)
export class SdpDto {
  targetUserId: string;
  conversationId: string;
  sessionId?: string;
  sdp: RTCSessionDescriptionInit; // Type có sẵn trong TypeScript
}
