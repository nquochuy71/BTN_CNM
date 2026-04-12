import { AttachmentData, MessageType, MessageResponse } from "@/types/chat";

export type ConversationTypeEnum = "DIRECT" | "GROUP" | "CHATBOT" | "ALONE";

export interface ConversationParticipantUser {
    _id: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    avatar?: string;
    role?: string;
    status?: string;
    lastActive?: string;
}

export interface ConversationParticipant {
    user: ConversationParticipantUser;
    joinedAt: Date;
    isAdmin: boolean;
    nickname: string;
    isMuted?: boolean;
    kickedAt?: Date;
    leftAt?: Date;
    isPinned?: boolean; // Ghim conversation cho user
    pinnedAt?: Date; // Thời điểm ghim
    deletedAt?: Date; // Soft delete cho user
}

export interface ConversationSettings {
    allowMembersToAdd?: boolean; // Cho phép thành viên thêm người mới
    onlyAdminCanChat?: boolean; // Chỉ admin mới được nhắn tin
    requireApproval?: boolean; // Yêu cầu duyệt trước khi tham gia nhóm
    allowMembersToChangeName?: boolean; // Cho phép thành viên đổi tên & ảnh nhóm
    allowMembersToPin?: boolean; // Cho phép thành viên ghim tin nhắn
    allowMembersToCreateNote?: boolean; // Cho phép tạo ghi chú, nhắc hẹn
    allowMembersToCreatePoll?: boolean; // Cho phép tạo bình chọn
    markAdminMessages?: boolean; // Đánh dấu tin nhắn từ trưởng/phó nhóm
    allowNewMembersToReadHistory?: boolean; // Cho phép thành viên mới đọc tin nhắn cũ
}

export interface JoinRequest {
    user: ConversationParticipantUser;
    description?: string;
    requestedAt: Date;
}

export interface PinnedMessageData {
    message: MessageResponse;
    pinnedBy: string;
    pinnedAt: Date;
}

export interface ConversationResponseData {
    _id: string;
    type: ConversationTypeEnum;
    isBlocked: boolean;
    blockedByMe?: boolean;
    isDeleted?: boolean;
    creator: string; // ID của người tạo nhóm
    nickname?: string; // Tên nhóm
    avatar?: string; // Avatar nhóm
    deletedAt?: Date; // Thời điểm giải tán
    quickReaction: string;
    unreadCount?: number; // Unread count for current user
    settings?: ConversationSettings; // Group settings
    joinRequests?: JoinRequest[]; // Danh sách yêu cầu tham gia nhóm
    mutedBy?: string[]; // Array of userIds who muted this conversation
    theme?: string; // Theme color for chat background
    pinnedMessage?: string; // ID of pinned message
    pinnedBy?: string; // ID of user who pinned
    pinnedAt?: Date; // When message was pinned
    participants: Array<ConversationParticipant>;
    lastMessage?: {
        _id: string;
        type: MessageType;
        content: string;
        createdAt: Date;
        senderId?: string;
        attachments?: AttachmentData[];
        isForwarded?: boolean;
    };
    lastMessageAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}
