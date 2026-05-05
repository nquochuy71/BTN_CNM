import axiosClient from '../api/axiosClient';
import { BaseService } from './baseService';
import { CHAT_REST_ENDPOINTS } from '../contracts/chat.contract';

export interface GroupInvitePreviewMember {
    _id: string;
    firstName?: string;
    lastName?: string;
    avatar?: string;
}

export interface GroupInvitePreviewResponse {
    _id: string;
    conversationId?: string;
    shortId?: string;
    type?: string;
    nickname?: string;
    avatar?: string;
    memberCount: number;
    requireApproval: boolean;
    alreadyMember?: boolean;
    members: GroupInvitePreviewMember[];
}

export interface JoinGroupByInviteResponse {
    conversationId: string;
    shortId?: string;
    requireApproval: boolean;
    status?: 'joined' | 'request-sent';
    joined?: boolean;
    requestSent?: boolean;
    result?: any;
}

export type GroupSortOption = 'recent' | 'oldest' | 'name-asc' | 'name-desc';

class ConversationService extends BaseService<any> {
    constructor() {
        super(CHAT_REST_ENDPOINTS.conversation.root);
    }

    /**
     * Lấy danh sách đoạn chat (Inbox) của User hiện tại (lấy từ token)
     */
    async getMyConversations(options?: { filter?: 'all' | 'unread' | 'group' | 'direct'; search?: string }) {
        const params: Record<string, string> = {};
        if (options?.filter && options.filter !== 'all') params.filter = options.filter;
        if (options?.search) params.search = options.search;
        const payload = await axiosClient.get(`${this.endpoint}`, {
            params: Object.keys(params).length > 0 ? params : undefined,
        });
        return payload?.data || payload;
    }

    async getGroupConversations(options?: { sort?: GroupSortOption; search?: string }) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.conversation.groups, {
            params: {
                sort: options?.sort,
                search: options?.search,
            },
        });
        return payload?.data || payload;
    }

    /**
     * Lấy danh sách đoạn chat của một user cụ thể (nếu cần)
     */
    async getUserConversations(userId: string) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.conversation.byId(userId));
        return payload?.data || payload;
    }

    /**
     * Lấy thông tin chi tiết của 1 cuộc hội thoại
     * Ưu tiên endpoint chi tiết để vẫn lấy được dữ liệu ngay cả khi hội thoại đang bị ẩn khỏi list.
     */
    async getById(id: string) {
        try {
            const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.conversation.detailById(id));
            const data = payload?.data || payload;
            if (data && data._id) {
                return data;
            }
        } catch {
            // Fallback for older backend deployments.
        }

        const conversations = await this.getMyConversations();
        if (Array.isArray(conversations)) {
            return conversations.find((c) => c._id === id);
        }
        return conversations;
    }

    /**
     * Lấy hoặc tạo đoạn chat 1-1 với 1 user
     */
    async getOrCreateAloneConversation(userId: string) {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.conversation.alone, {
            targetUserId: userId
        });
        return payload?.data || payload;
    }

    /**
     * Tạo nhóm chat mới
     */
    async createGroup(memberIds: string[], groupName?: string) {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.conversation.group, {
            memberIds,
            groupName
        });
        return payload?.data || payload;
    }

    async addMember(conversationId: string, userId: string) {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.conversation.addMember(conversationId), {
            userId,
        });
        return payload?.data || payload;
    }

    async updateGroupName(conversationId: string, name: string) {
        const payload = await axiosClient.patch(CHAT_REST_ENDPOINTS.conversation.groupName(conversationId), {
            name,
        });
        return payload?.data || payload;
    }

    async updateGroupAvatar(conversationId: string, avatarUrl: string) {
        const payload = await axiosClient.patch(
            CHAT_REST_ENDPOINTS.conversation.groupAvatar(conversationId),
            { avatarUrl }
        );
        return payload?.data || payload;
    }

    async getGroupByInviteLink(shortId: string): Promise<GroupInvitePreviewResponse> {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.conversation.joinByShortId(shortId));
        const data = payload?.data || payload;
        return {
            ...data,
            conversationId: data?.conversationId || data?._id,
            members: Array.isArray(data?.members) ? data.members : [],
            memberCount: Number(data?.memberCount || 0),
            requireApproval: Boolean(data?.requireApproval),
            alreadyMember: Boolean(data?.alreadyMember),
        };
    }

    async joinGroupByInviteLink(shortId: string, description?: string): Promise<JoinGroupByInviteResponse> {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.conversation.joinByShortId(shortId), {
            description,
        });
        const data = payload?.data || payload;
        return {
            ...data,
            conversationId: data?.conversationId || data?.result?._id,
            requireApproval: Boolean(data?.requireApproval),
            joined: data?.joined ?? !Boolean(data?.requireApproval),
            requestSent: data?.requestSent ?? Boolean(data?.requireApproval),
        };
    }
}

export const conversationService = new ConversationService();
