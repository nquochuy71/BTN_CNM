import React, { Suspense } from "react";
import { Box } from "@mui/material";
import ChatPageClient from "@/components/chats/ChatPageClient";
import { getServerConversations } from "@/services/server/conversation.server";

export default async function ChatPage() {
    // SSR: Fetch conversations on the server
    const conversationResponse = await getServerConversations();
    const initialConversations = conversationResponse?.data || [];

    return (
        <Suspense fallback={<Box sx={{ display: 'flex', height: '100vh', width: '100vw', alignItems: 'center', justifyContent: 'center' }}>Đang tải...</Box>}>
            <ChatPageClient initialConversations={initialConversations} />
        </Suspense>
    );
}
