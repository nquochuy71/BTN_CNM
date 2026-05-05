import axios from "@/config/axios";
import { APIResponse } from "@/types/common";
import { ConversationResponseData } from "@/types/conversation";

class ConversationService {
  async getConversationByUserId(
    userId: string,
  ): Promise<APIResponse<ConversationResponseData[]>> {
    const response = await axios.get<APIResponse<ConversationResponseData[]>>(
      "/conversation/" + userId,
    );
    return response.data;
  }
  async updateQuickReaction(conversationId: string, emoji: string) {
    const response = await axios.patch(`/conversation/${conversationId}`, {
      quickReaction: emoji,
    });
    return response.data;
  }

  async getAllConversations(params?: {
    filter?: 'all' | 'unread' | 'group' | 'direct';
    search?: string;
  }): Promise<APIResponse<ConversationResponseData[]>> {
    const queryParams = new URLSearchParams();
    if (params?.filter && params.filter !== 'all') queryParams.append('filter', params.filter);
    if (params?.search) queryParams.append('search', params.search);
    const qs = queryParams.toString();
    const response = await axios.get<APIResponse<ConversationResponseData[]>>(
      `/conversation${qs ? `?${qs}` : ''}`,
    );
    return response.data;
  }
  async createChatbotConversation(): Promise<ConversationResponseData> {
    const response = await axios.post<APIResponse<ConversationResponseData>>(
      "/conversation/chatbot",
    );
    return response.data.data;
  }

  async createAloneConversation(): Promise<ConversationResponseData> {
    const response = await axios.post<APIResponse<ConversationResponseData>>(
      "/conversation/alone",
    );
    return response.data.data;
  }

  async getAloneConversation(): Promise<ConversationResponseData> {
    const response = await axios.get<APIResponse<ConversationResponseData>>(
      "/conversation/alone",
    );
    return response.data.data;
  }

  async addMemberToConversation(conversationId: string, userId: string) {
    const response = await axios.post<APIResponse<ConversationResponseData>>(
      `/conversation/${conversationId}/members`,
      { userId },
    );
    return response.data.data;
  }

  async createGroup(
    memberIds: string[],
    groupName?: string,
  ): Promise<ConversationResponseData> {
    const response = await axios.post<APIResponse<ConversationResponseData>>(
      "/conversation/group",
      { memberIds, groupName },
    );
    return response.data.data;
  }

  async updateGroupName(
    conversationId: string,
    name: string,
  ): Promise<ConversationResponseData> {
    const response = await axios.patch<APIResponse<ConversationResponseData>>(
      `/conversation/${conversationId}/group-name`,
      { name },
    );
    return response.data.data;
  }

  async updateGroupAvatar(
    conversationId: string,
    avatarUrl: string,
  ): Promise<ConversationResponseData> {
    const response = await axios.patch<APIResponse<ConversationResponseData>>(
      `/conversation/${conversationId}/group-avatar`,
      { avatarUrl },
    );
    return response.data.data;
  }

  async deleteConversation(conversationId: string): Promise<void> {
    await axios.delete(`/conversation/${conversationId}`);
  }

  async getGroups(params?: {
    sort?: string;
    search?: string;
  }): Promise<APIResponse<ConversationResponseData[]>> {
    const queryParams = new URLSearchParams();
    if (params?.sort) queryParams.append("sort", params.sort);
    if (params?.search) queryParams.append("search", params.search);
    const qs = queryParams.toString();
    const response = await axios.get<APIResponse<ConversationResponseData[]>>(
      `/conversation/groups${qs ? `?${qs}` : ""}`,
    );
    return response.data;
  }

  async getGroupByInviteLink(shortId: string) {
    const response = await axios.get(`/conversation/join/${shortId}`);
    return response.data;
  }

  async joinGroupByInviteLink(shortId: string, description?: string) {
    const response = await axios.post(`/conversation/join/${shortId}`, {
      description,
    });
    return response.data;
  }

  async findOrCreateDirectConversation(
    targetUserId: string,
  ): Promise<ConversationResponseData> {
    const response = await axios.post<APIResponse<ConversationResponseData>>(
      "/conversation/alone",
      { targetUserId },
    );
    return response.data.data;
  }
}

export const conversationService = new ConversationService();
