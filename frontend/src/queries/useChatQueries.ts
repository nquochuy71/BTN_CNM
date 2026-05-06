import { QUERY_KEYS } from "@/constants/query-keys";
import { chatService, MessagesResponse } from "@/services/chat.service";
import { MessageResponse, SendMessagePayload } from "@/types/chat";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";

export function useChatByConversationId(conversationId: string) {
  return useInfiniteQuery<MessagesResponse, Error>({
    queryKey: [QUERY_KEYS.CHATS, conversationId],
    queryFn: ({ pageParam }) => {
      // pageParam can be:
      // - undefined: initial load (latest messages)
      // - { before: string }: load older messages
      // - { after: string }: load newer messages
      const param = pageParam as { before?: string; after?: string } | undefined;
      return chatService.getMessagesByConversationId(
        conversationId,
        15,
        param?.before,
        param?.after
      );
    },
    initialPageParam: undefined as { before?: string; after?: string } | undefined,
    getNextPageParam: (lastPage) => {
      // lastPage = the most recent page (newest messages)
      // If there are more newer messages available, return cursor
      if (!lastPage.pagination.hasMoreAfter) return undefined;
      const messages = lastPage.data;
      if (messages.length === 0) return undefined;
      return { after: messages[messages.length - 1]._id };
    },
    getPreviousPageParam: (firstPage) => {
      // firstPage = the oldest loaded page
      // If there are more older messages, return cursor
      if (!firstPage.pagination.hasMore) return undefined;
      const messages = firstPage.data;
      if (messages.length === 0) return undefined;
      return { before: messages[0]._id };
    },
    enabled: !!conversationId,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnReconnect: true,
    gcTime: Infinity,
  });
}

export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SendMessagePayload) =>
      chatService.sendMessage(payload),
    onSuccess: (data, variables) => {
      // Invalidate để refresh data mới
      queryClient.invalidateQueries({
        queryKey: [QUERY_KEYS.CHATS, variables.conversationId],
      });
    },
    onError: (error) => {
      console.error("Error sending message:", error);
      toast.error("Đã xảy ra lỗi khi gửi tin nhắn.");
    },
  });
}
