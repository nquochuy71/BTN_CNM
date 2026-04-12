import { create } from 'zustand';

interface AiState {
    thinkingConversations: { [conversationId: string]: boolean };
    setThinking: (conversationId: string, isThinking: boolean) => void;
}

export const useAiStore = create<AiState>((set) => ({
    thinkingConversations: {},
    setThinking: (conversationId, isThinking) => set((state) => ({
        thinkingConversations: {
            ...state.thinkingConversations,
            [conversationId]: isThinking,
        }
    })),
}));
