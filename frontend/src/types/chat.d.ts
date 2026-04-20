export type EmotionType = "LIKE" | "LOVE" | "FUNNY" | "SAD" | "ANGRY" | "WOW";

export type MessageType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "FILE"
  | "POST"
  | "SYSTEM"
  | "EMOJI"
  | "STORY_REPLY"
  | "CHATBOT"
  | "CALL"
  | "POLL"
  | "SHARE_GROUP";

export type CallStatus =
  | "ONGOING"
  | "MISSED"
  | "CANCELLED"
  | "REJECTED"
  | "ENDED";

export interface CallData {
  callType: "video" | "audio";
  callStatus: CallStatus;
  callDuration?: number;
}

export interface PollOption {
  id: string;
  text: string;
  voters: string[];
}

export interface PollData {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
  isAnonymous?: boolean;
  closedAt?: string;
}

export type MessageStatus = "SENT" | "DELIVERED" | "READ";

export interface AttachmentData {
  url: string;
  fileName: string;
  fileSize: number;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
}

export interface MessageResponse {
  _id: string;

  isMuted?: boolean;

  isRestricted?: boolean;

  conversationId: Types.ObjectId;

  senderId: any; // ID người gửi (có thể được populate thông tin chi tiết)

  type: MessageType;

  content: string;

  emotions?: {
    userId: string;
    emotionType: EmotionType;
  }[];

  attachments?: AttachmentData[]; // Danh sách file đính kèm

  replyTo?: Types.ObjectId; // Tin nhắn được reply

  isForwarded?: boolean;

  originalSenderId?: string | Types.ObjectId;

  originalMessageId?: string | Types.ObjectId;

  postId?: Types.ObjectId;

  // postData?: any;

  senderInfo?: {
    username: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
    role?: string; // e.g., 'USER', 'BOT'
  };

  status?: MessageStatus;

  readBy?: Types.ObjectId[];

  isEdited?: boolean;

  isRecalled?: boolean; // Tin nhắn đã bị thu hồi

  recallType?: "SELF" | "EVERYONE"; // Loại thu hồi

  callData?: CallData; // Dữ liệu cuộc gọi khi type = CALL

  pollData?: PollData; // Dữ liệu bình chọn khi type = POLL

  emojiSize?: number; // Size của emoji (24-64px) tính từ thời gian hold

  createdAt: Date;
}

export interface SendMessagePayload {
  conversationId: string;
  senderId: string;
  type: MessageType;
  content: string;
  attachments?: AttachmentData[];
  replyTo?: string;
  postId?: string;
  emojiSize?: number; // Size của emoji khi type = EMOJI
  isForwarded?: boolean;
  originalSenderId?: string;
  originalMessageId?: string;
}

export interface PaginatedMessagesResponse {
  messages: MessageResponse[];
  hasMore: boolean;
  nextCursor: string | null;
}
export interface ReactMessagePayload {
  messageId: string;
  conversationId: string;
  emotionType: EmotionType | string;
}
export interface MessageReactedEvent {
  messageId: string;
  emotions: {
    userId: string;
    emotionType: EmotionType;
  }[];
}

export interface EditMessagePayload {
  messageId: string;
  conversationId: string;
  content: string;
}
export interface MessageEditedEvent {
  messageId: string;
  content: string;
  isEdited: boolean;
}
