import { BaseService } from './baseService';

class ChatService extends BaseService<any> {
    constructor() {
        super('/conversation'); // Endpoint: /api/v1/conversation
    }

    // Lấy danh sách tin nhắn của 1 cuộc trò chuyện
    async getMessages(conversationId: string, page: number = 1) {
        // Logic gọi API lấy tin nhắn
    }
}

export const chatService = new ChatService();
