import { MessageResponse } from "@/types/chat";
import { ConversationResponseData } from "@/types/conversation";
import { getAvatarFallback, normalizeAvatarUrl } from "@/utils/avatarFallback";

interface GetMessageAvatarDataParams {
    selectedConversation: ConversationResponseData;
    displayAvatar: string;
    directFallbackAvatar: any;
}

/**
 * Trả về dữ liệu avatar cho một tin nhắn (URL và fallback).
 * Xử lý cả trường hợp tin nhắn từ AI Bot.
 */
export const getMessageAvatarData = (
    senderId: any,
    message: MessageResponse | undefined,
    params: GetMessageAvatarDataParams
) => {
    const { selectedConversation, displayAvatar, directFallbackAvatar } = params;
    
    // AI Bot detection (using senderInfo from message or populated senderId or hardcoded known IDs)
    const senderObj = typeof senderId === 'object' ? senderId : (message as any)?.senderInfo;
    const sId = typeof senderId === 'object' ? senderId?._id : senderId;

    const isAiBot = sId === 'ai_assistant' ||
        senderObj?.username === 'ai_assistant' ||
        senderObj?.role === 'BOT';

    if (isAiBot) {
        return {
            avatarUrl: 'https://cdn-icons-png.flaticon.com/512/4712/4712035.png', // Robot icon
            fallback: { backgroundColor: '#0068ff', initials: 'AI' },
        };
    }

    const actualSenderId = sId;

    if (selectedConversation.type !== 'GROUP') {
        return {
            avatarUrl: displayAvatar,
            fallback: {
                ...directFallbackAvatar,
                backgroundColor: directFallbackAvatar.backgroundColor || '#6e6e6e'
            },
        };
    }

    const sender = selectedConversation.participants?.find((participant) => participant.user._id === actualSenderId)?.user;
    const avatarUrl = normalizeAvatarUrl(sender?.avatar);
    const fallback = getAvatarFallback({
        firstName: sender?.firstName,
        lastName: sender?.lastName,
        username: sender?.username,
        seed: sender?._id || sId || selectedConversation._id,
    });

    return { avatarUrl, fallback };
};
