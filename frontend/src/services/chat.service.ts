import axios from "@/config/axios";
import { MessageResponse, SendMessagePayload } from "@/types/chat";
import { APIResponse } from "@/types/common";

export interface MessagesResponse {
  data: MessageResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
    hasMoreAfter?: boolean;
  };
}

class ChatService {
  async getMessagesByConversationId(
    conversationId: string,
    limit: number = 15,
    before?: string,
    after?: string,
  ): Promise<MessagesResponse> {
    const params = new URLSearchParams();
    params.append("limit", limit.toString());
    if (before) params.append("before", before);
    if (after) params.append("after", after);

    const response = await axios.get(
      `/chat/messages/${conversationId}?${params.toString()}`,
    );
    // Backend wraps response in { data: actualData }
    const result = response.data?.data || response.data;
    return result;
  }

  async getMediaMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters?: { senderId?: string; startDate?: string; endDate?: string },
  ): Promise<MessagesResponse> {
    const params = new URLSearchParams();
    params.append("page", page.toString());
    params.append("limit", limit.toString());
    if (filters?.senderId) params.append("senderId", filters.senderId);
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);
    const response = await axios.get(
      `/chat/messages/${conversationId}/media?${params.toString()}`,
    );
    return response.data?.data || response.data;
  }

  async getFileMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters?: {
      senderId?: string;
      startDate?: string;
      endDate?: string;
      search?: string;
    },
  ): Promise<MessagesResponse> {
    const params = new URLSearchParams();
    params.append("page", page.toString());
    params.append("limit", limit.toString());
    if (filters?.senderId) params.append("senderId", filters.senderId);
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);
    if (filters?.search) params.append("search", filters.search);
    const response = await axios.get(
      `/chat/messages/${conversationId}/files?${params.toString()}`,
    );
    return response.data?.data || response.data;
  }

  async getLinkMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters?: { senderId?: string; startDate?: string; endDate?: string; search?: string },
  ): Promise<MessagesResponse> {
    const params = new URLSearchParams();
    params.append("page", page.toString());
    params.append("limit", limit.toString());
    if (filters?.senderId) params.append("senderId", filters.senderId);
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);
    if (filters?.search) params.append("search", filters.search);
    const response = await axios.get(
      `/chat/messages/${conversationId}/links?${params.toString()}`,
    );
    return response.data?.data || response.data;
  }

  async sendMessage(
    payload: SendMessagePayload,
  ): Promise<APIResponse<MessageResponse[]>> {
    const response = await axios.post<APIResponse<MessageResponse[]>>(
      "/chat/messages",
      payload,
    );
    return response.data;
  }

  async getMessageById(id: string): Promise<APIResponse<MessageResponse>> {
    const response = await axios.get<APIResponse<MessageResponse>>(
      "/chat/" + id,
    );
    return response.data;
  }

  async searchMessages(
    conversationId: string,
    query: string,
    filters?: {
      senderId?: string;
      startDate?: string;
      endDate?: string;
    },
    page: number = 1,
    limit: number = 20,
  ): Promise<MessagesResponse> {
    const params = new URLSearchParams();
    params.append("q", query);
    params.append("page", page.toString());
    params.append("limit", limit.toString());
    if (filters?.senderId) params.append("senderId", filters.senderId);
    if (filters?.startDate) params.append("startDate", filters.startDate);
    if (filters?.endDate) params.append("endDate", filters.endDate);

    const response = await axios.get(
      `/chat/messages/${conversationId}/search?${params.toString()}`,
    );
    return response.data?.data || response.data;
  }

  async getMessagesAround(
    conversationId: string,
    messageId: string,
    limit: number = 30,
  ): Promise<{
    data: MessageResponse[];
    targetMessageId: string;
    pagination: {
      total: number;
      hasMoreBefore: boolean;
      hasMoreAfter: boolean;
    };
  }> {
    const response = await axios.get(
      `/chat/messages/${conversationId}/around/${messageId}?limit=${limit}`,
    );
    return response.data?.data || response.data;
  }

  async markAsRead(conversationId: string, messageId?: string): Promise<void> {
    await axios.put(`/chat/conversations/${conversationId}/read`, {
      ...(messageId ? { messageId } : {}),
    });
  }
}

export const chatService = new ChatService();
