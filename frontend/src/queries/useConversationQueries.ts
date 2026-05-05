import { QUERY_KEYS } from "@/constants/query-keys";
import { conversationService } from "@/services/conversation.service";
import { useQuery } from "@tanstack/react-query";
import { APIResponse } from "@/types/common";
import { ConversationResponseData } from "@/types/conversation";


export function useConversationByUserId(userId: string, options?: any) {
  return useQuery<APIResponse<ConversationResponseData[]>>({
    queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, userId],
    queryFn: async () => {
      const result = await conversationService.getConversationByUserId(userId);
      return result;
    },
    enabled: !!userId,
    ...options,
  });
}



export function useGetAllConversations(params?: {
  filter?: 'all' | 'unread' | 'group' | 'direct';
  search?: string;
}) {
  return useQuery({
    queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, "all", params?.filter || 'all', params?.search || ''],
    queryFn: () => conversationService.getAllConversations(params),
  });
}

export function useGetGroupConversations(params?: {
  sort?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: [
      QUERY_KEYS.CONVERSATION_BY_USER,
      "groups",
      params?.sort,
      params?.search,
    ],
    queryFn: () => conversationService.getGroups(params),
  });
}
