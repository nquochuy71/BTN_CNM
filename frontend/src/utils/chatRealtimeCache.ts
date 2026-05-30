import { InfiniteData, QueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { MessagesResponse } from "@/services/chat.service";
import { MessageResponse } from "@/types/chat";

type RealtimeMessage = MessageResponse & { conversation?: { _id?: string } };

export function getRealtimeMessageConversationId(message: RealtimeMessage): string {
  const conversationId = message?.conversationId;

  if (conversationId && typeof conversationId === "object") {
    return String(conversationId._id || conversationId.toString?.() || "");
  }

  return String(conversationId || message?.conversation?._id || "");
}

export function syncRealtimeMessageToChatCache(
  queryClient: QueryClient,
  message: MessageResponse,
): "updated" | "invalidated" | "unchanged" {
  const conversationId = getRealtimeMessageConversationId(message);
  if (!conversationId || !message?._id) return "unchanged";

  const state: { status: "updated" | "invalidated" | "unchanged" } = { status: "unchanged" };

  queryClient.setQueryData<InfiniteData<MessagesResponse>>(
    [QUERY_KEYS.CHATS, conversationId],
    (oldData) => {
      if (!oldData?.pages?.length) {
        state.status = "invalidated";
        return oldData;
      }

      const messageExists = oldData.pages.some((page) =>
        page.data.some((existingMessage) => String(existingMessage._id) === String(message._id)),
      );

      if (messageExists) {
        return oldData;
      }

      const lastPage = oldData.pages[oldData.pages.length - 1];
      if (lastPage?.pagination?.hasMoreAfter) {
        state.status = "invalidated";
        return oldData;
      }

      const nextPages = [...oldData.pages];
      const lastIndex = nextPages.length - 1;
      nextPages[lastIndex] = {
        ...lastPage,
        data: [...lastPage.data, message],
        pagination: {
          ...lastPage.pagination,
          total: Number(lastPage.pagination?.total || 0) + 1,
          hasMoreAfter: false,
        },
      };

      state.status = "updated";
      return { ...oldData, pages: nextPages };
    },
  );

  if (state.status === "invalidated") {
    void queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CHATS, conversationId] });
  }

  return state.status;
}