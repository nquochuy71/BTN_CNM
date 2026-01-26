import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

class ConversationService extends BaseService<any> {
    constructor() {
        super('/conversation'); // Endpoint chính: /api/v1/conversation
    }

    // Lấy danh sách đoạn chat (Inbox) của User hiện tại
    // Backend: GET /conversation/:userId (backend code đang dùng userId làm param thay vì lấy từ token)
    async getUserConversations(userId: string) {
        const response = await axiosClient.get(`${this.endpoint}/${userId}`);
        return response.data?.data || response.data;
    }
}

export const conversationService = new ConversationService();
