import axios from "@/config/axios";
import { APIResponse } from "@/types/common";
import { ConversationResponseData } from "@/types/conversation";

class ConversationService {
    async getConversationByUserId(
        userId: string
    ): Promise<APIResponse<ConversationResponseData[]>> {
        const response = await axios.get<
            APIResponse<ConversationResponseData[]>
        >("/conversation/" + userId);
        return response.data;
    }
    async updateQuickReaction(conversationId: string, emoji: string) {
        const response = await axios.patch(`/conversation/${conversationId}`, {
            quickReaction: emoji,
        });
        return response.data;
    }
}

export const conversationService = new ConversationService();
