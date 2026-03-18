import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';

class MessageService extends BaseService<any> {
    constructor() {
        super('/chat'); // Endpoint chính: /api/v1/chat
    }

    // Gửi tin nhắn vào cuộc trò chuyện
    // Backend: POST /chat/messages
    async sendMessage(conversationId: string, content: string, type: string = 'TEXT') {
        const response = await axiosClient.post(`${this.endpoint}/messages`, {
            conversationId,
            content,
            type
        });
        return response.data?.data || response.data;
    }

    // Lấy lịch sử tin nhắn của 1 cuộc trò chuyện
    // Backend: GET /chat/messages/:id
    async getMessages(conversationId: string, page: number = 1, limit: number = 20, before?: string) {
        const response = await axiosClient.get(`${this.endpoint}/messages/${conversationId}`, {
            params: { page, limit, before }
        });
        return response.data?.data; // Returns { data: Message[], pagination: {...} }
    }

    // Đánh dấu đã đọc
    async markAsRead(conversationId: string, messageId?: string) {
        const response = await axiosClient.put(`${this.endpoint}/conversations/${conversationId}/read`, {
            messageId
        });
        return response.data?.data || response.data;
    }
}

export const messageService = new MessageService();
