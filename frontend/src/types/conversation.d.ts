import { MessageType } from "@/types/chat";

export type ConversationTypeEnum = "DIRECT" | "GROUP";

export interface ConversationParticipantUser {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
    status?: string;
    lastActive?: string;
}

export interface ConversationResponseData {
    _id: string;
    type: ConversationTypeEnum;
    isBlocked: boolean;
    quickReaction: string;
    unreadCount?: number;
    participants: Array<{
        user: ConversationParticipantUser;
        joinedAt: Date;
        isAdmin: boolean;
        nickname: string;
        isMuted?: boolean;
    }>;
    lastMessage?: {
        _id: string;
        type: MessageType;
        content: string;
        createdAt: Date;
        senderId?: string;
    };
    lastMessageAt?: Date;
}
