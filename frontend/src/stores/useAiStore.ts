import { create } from "zustand";

interface AiStreamState {
  content: string;
  streamId: string;
  done: boolean;
}

interface AiState {
  thinkingConversations: { [conversationId: string]: boolean };
  streamingConversations: { [conversationId: string]: AiStreamState };
  setThinking: (conversationId: string, isThinking: boolean) => void;
  appendToken: (
    conversationId: string,
    streamId: string,
    token: string,
  ) => void;
  finishStream: (conversationId: string) => void;
  clearStream: (conversationId: string) => void;
}

export const useAiStore = create<AiState>((set) => ({
  thinkingConversations: {},
  streamingConversations: {},
  setThinking: (conversationId, isThinking) =>
    set((state) => ({
      thinkingConversations: {
        ...state.thinkingConversations,
        [conversationId]: isThinking,
      },
    })),
  appendToken: (conversationId, streamId, token) =>
    set((state) => {
      const existing = state.streamingConversations[conversationId];
      return {
        streamingConversations: {
          ...state.streamingConversations,
          [conversationId]: {
            content: (existing?.content || "") + token,
            streamId,
            done: false,
          },
        },
        thinkingConversations: {
          ...state.thinkingConversations,
          [conversationId]: false,
        },
      };
    }),
  finishStream: (conversationId) =>
    set((state) => {
      const existing = state.streamingConversations[conversationId];
      if (!existing) return state;
      return {
        streamingConversations: {
          ...state.streamingConversations,
          [conversationId]: { ...existing, done: true },
        },
      };
    }),
  clearStream: (conversationId) =>
    set((state) => {
      const { [conversationId]: _, ...rest } = state.streamingConversations;
      return { streamingConversations: rest };
    }),
}));
