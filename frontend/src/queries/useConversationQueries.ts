import { QUERY_KEYS } from "@/constants/query-keys";
import { conversationService } from "@/services/conversation.service";
import { useQuery } from "@tanstack/react-query";

export function useConversationByUserId(userId: string) {
  return useQuery({
    queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, userId],
    queryFn: async () => {
      const result = await conversationService.getConversationByUserId(userId);
      return result;
    },
    enabled: !!userId,
  });
}

export function useGetAllConversations() {
  return useQuery({
    queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, "all"],
    queryFn: () => conversationService.getAllConversations(),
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
