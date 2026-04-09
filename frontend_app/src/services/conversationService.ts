import axiosClient from '../api/axiosClient';
import { BaseService } from './baseService';
import { CHAT_REST_ENDPOINTS } from '../contracts/chat.contract';

class ConversationService extends BaseService<any> {
    constructor() {
        super(CHAT_REST_ENDPOINTS.conversation.root);
    }

    /**
     * Lấy danh sách đoạn chat (Inbox) của User hiện tại (lấy từ token)
     */
    async getMyConversations() {
        const payload = await axiosClient.get(`${this.endpoint}`);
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
     * Vì backend không có endpoint direct GET /conversation/:id (hoặc logic bị sai),
     * ta sẽ lấy danh sách của mình và lọc ra.
     */
    async getById(id: string) {
        const conversations = await this.getMyConversations();
        if (Array.isArray(conversations)) {
            return conversations.find(c => c._id === id);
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

    async getGroupByInviteLink(shortId: string) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.conversation.joinByShortId(shortId));
        return payload?.data || payload;
    }

    async joinGroupByInviteLink(shortId: string, description?: string) {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.conversation.joinByShortId(shortId), {
            description,
        });
        return payload?.data || payload;
    }
}

export const conversationService = new ConversationService();
