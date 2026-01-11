export type EmotionType = "LIKE" | "LOVE" | "FUNNY" | "SAD" | "ANGRY";

export type MessageType = "TEXT" | "IMAGE" | "VIDEO" | "FILE" | "POST";

export type MessageStatus = "SENT" | "DELIVERED" | "READ";

export interface MessageResponse {
    _id: string;

    conversationId: Types.ObjectId;

    senderId: Types.ObjectId;

    type: MessageType;

    content: string;

    emotions?: {
        userId: string;
        emotionType: EmotionType;
    }[];

    attachments?: string[]; // Danh sách file đính kèm

    replyTo?: Types.ObjectId; // Tin nhắn được reply

    postId?: Types.ObjectId;

    // postData?: any;

    status?: MessageStatus;

    readBy?: Types.ObjectId[];

    isEdited?: boolean;

    createdAt: Date;
}

export interface SendMessagePayload {
    conversationId: string;
    senderId: string;
    type: MessageType;
    content: string;
    attachments?: string[];
    replyTo?: string;
    postId?: string;
}

export interface PaginatedMessagesResponse {
    messages: MessageResponse[];
    hasMore: boolean;
    nextCursor: string | null;
}
export interface ReactMessagePayload {
    messageId: string;
    conversationId: string;
    emotionType: EmotionType;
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
