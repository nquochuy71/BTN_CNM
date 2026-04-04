import axiosClient from '../api/axiosClient';
import { BaseService } from './baseService';

class ConversationService extends BaseService<any> {
    constructor() {
        super('/conversation'); // Endpoint chính: /api/v1/conversation
    }

    /**
     * Lấy danh sách đoạn chat (Inbox) của User hiện tại (lấy từ token)
     */
    async getMyConversations() {
        const response = await axiosClient.get(`${this.endpoint}`);
        return response.data?.data || response.data;
    }

    /**
     * Lấy danh sách đoạn chat của một user cụ thể (nếu cần)
     */
    async getUserConversations(userId: string) {
        const response = await axiosClient.get(`${this.endpoint}/${userId}`);
        return response.data?.data || response.data;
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
        const response = await axiosClient.post(`${this.endpoint}/alone`, {
            targetUserId: userId
        });
        return response.data?.data || response.data;
    }

    /**
     * Tạo nhóm chat mới
     */
    async createGroup(memberIds: string[], groupName?: string) {
        const response = await axiosClient.post(`${this.endpoint}/group`, {
            memberIds,
            groupName
        });
        return response.data?.data || response.data;
    }
}

export const conversationService = new ConversationService();
