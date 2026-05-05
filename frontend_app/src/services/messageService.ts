import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';
import { CHAT_REST_ENDPOINTS } from '../contracts/chat.contract';

type MessageQueryFilters = {
    senderId?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
};

class MessageService extends BaseService<any> {
    constructor() {
        super('/chat');
    }

    // Gửi tin nhắn vào cuộc trò chuyện
    // Backend: POST /chat/messages
    async sendMessage(
        conversationId: string,
        content: string,
        type: string = 'TEXT',
        options: Record<string, any> = {}
    ) {
        const payload = await axiosClient.post(CHAT_REST_ENDPOINTS.chat.messages, {
            conversationId,
            content,
            type,
            ...options,
        });
        return payload?.data || payload;
    }

    // Lấy lịch sử tin nhắn của 1 cuộc trò chuyện
    // Backend: GET /chat/messages/:id
    async getMessages(
        conversationId: string,
        page: number = 1,
        limit: number = 20,
        before?: string,
        after?: string
    ) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messagesByConversation(conversationId), {
            params: { page, limit, before, after }
        });
        return payload?.data || payload;
    }

    async getMessagesAround(conversationId: string, messageId: string, limit: number = 30) {
        const payload = await axiosClient.get(
            CHAT_REST_ENDPOINTS.chat.messagesAround(conversationId, messageId),
            { params: { limit } }
        );
        return payload?.data || payload;
    }

    async getMediaMessages(
        conversationId: string,
        page: number = 1,
        limit: number = 20,
        filters: MessageQueryFilters = {}
    ) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messagesMedia(conversationId), {
            params: {
                page,
                limit,
                senderId: filters.senderId,
                startDate: filters.startDate,
                endDate: filters.endDate,
                search: filters.search,
            },
        });
        return payload?.data || payload;
    }

    async getFileMessages(
        conversationId: string,
        page: number = 1,
        limit: number = 20,
        filters: MessageQueryFilters = {}
    ) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messagesFiles(conversationId), {
            params: {
                page,
                limit,
                senderId: filters.senderId,
                startDate: filters.startDate,
                endDate: filters.endDate,
                search: filters.search,
            },
        });
        return payload?.data || payload;
    }

    async getLinkMessages(
        conversationId: string,
        page: number = 1,
        limit: number = 20,
        filters: MessageQueryFilters = {}
    ) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messagesLinks(conversationId), {
            params: {
                page,
                limit,
                senderId: filters.senderId,
                startDate: filters.startDate,
                endDate: filters.endDate,
                search: filters.search,
            },
        });
        return payload?.data || payload;
    }

    async searchMessages(
        conversationId: string,
        q: string,
        page: number = 1,
        limit: number = 20,
        filters: MessageQueryFilters = {}
    ) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messagesSearch(conversationId), {
            params: {
                q,
                page,
                limit,
                senderId: filters.senderId,
                startDate: filters.startDate,
                endDate: filters.endDate,
            },
        });
        return payload?.data || payload;
    }

    async getMessageById(messageId: string) {
        const payload = await axiosClient.get(CHAT_REST_ENDPOINTS.chat.messageById(messageId));
        return payload?.data || payload;
    }

    async updateMessageById(messageId: string, data: Record<string, any>) {
        const payload = await axiosClient.patch(CHAT_REST_ENDPOINTS.chat.messagePatchById(messageId), data);
        return payload?.data || payload;
    }

    // Đánh dấu đã đọc
    async markAsRead(conversationId: string, messageId?: string) {
        const payload = await axiosClient.put(CHAT_REST_ENDPOINTS.chat.conversationRead(conversationId), {
            messageId
        });
        return payload?.data || payload;
    }
}

export const messageService = new MessageService();
