export type EmotionType = "LIKE" | "LOVE" | "FUNNY" | "SAD" | "ANGRY" | "WOW";

export type MessageType =
  | "TEXT"
  | "IMAGE"
  | "VIDEO"
  | "FILE"
  | "POST"
  | "SYSTEM"
  | "STORY_REPLY"
  | "CHATBOT";

export type MessageStatus = "SENT" | "DELIVERED" | "READ";

export interface AttachmentData {
  url: string;
  fileName: string;
  fileSize: number;
  mediaType: "IMAGE" | "VIDEO" | "RAW";
}

export interface MessageResponse {
  _id: string;

  conversationId: Types.ObjectId;

  senderId: Types.ObjectId;

  type: MessageType;

  content: string;

  emotions?: {
    userId: Types.ObjectId;
    emotionType: EmotionType; // Loại cảm xúc, ví dụ: 'LIKE', 'LOVE', 'FUNNY', 'SAD', 'ANGRY'
  };

  attachments?: AttachmentData[]; // Danh sách file đính kèm

  replyTo?: Types.ObjectId; // Tin nhắn được reply

  postId?: Types.ObjectId;

  // postData?: any;

  status?: MessageStatus;

  readBy?: Types.ObjectId[];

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
}

export interface PaginatedMessagesResponse {
  messages: MessageResponse[];
  hasMore: boolean;
  nextCursor: string | null;
}
