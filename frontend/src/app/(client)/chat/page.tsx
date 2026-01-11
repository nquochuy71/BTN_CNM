"use client";
import React, { useState, useEffect } from "react";
import { Box } from "@mui/material";
import { useAuthStore } from "@/stores/useAuthStore";
import { useConversationByUserId } from "@/queries/useConversationQueries";
import AreaChatMessages from "@/components/chats/AreaChatMessage";
import ChatSidebar from "@/components/chats/ChatSidebar";
import { useSocket } from "@/contexts/SocketContext";
import { useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { ConversationResponseData } from "@/types/conversation";
import { MessageResponse } from "@/types/chat";
import { playNotificationSound } from "@/utils/sound";

interface SelectedConversation {
    _id: string;
    fullName: string;
    avatar: string;
    status: "online" | "offline";
    otherId: string;
    lastActive?: string;
    quickReaction?: string;
    nickname?: string;
    myNickname?: string;
    isMuted?: boolean;
}

export default function ChatPage() {
    const user = useAuthStore((state) => state.user);
    const [selectedConversation, setSelectConversation] = useState<SelectedConversation | null>(null);
    const { socketChat } = useSocket();
    const queryClient = useQueryClient();

    const { data: listConversation, isLoading: isLoadingConversations } = useConversationByUserId(user?.id || "");

    // Listen for new messages to update sidebar lastMessage
    useEffect(() => {
        if (!socketChat) return;

        const handleNewMessage = (msg: MessageResponse) => {
            // Play notification sound for new message from other user (if not muted)
            const isFromOther = msg.senderId !== user?.id;
            if (isFromOther) {
                // Check if conversation is muted
                const conversation = listConversation?.data?.find(c => c._id === msg.conversationId);
                const myParticipant = conversation?.participants?.find(p => p.user._id === user?.id);
                const isMuted = myParticipant?.isMuted ?? false;

                if (!isMuted) {
                    console.log('🔔 Playing notification sound for message from:', msg.senderId);
                    playNotificationSound();
                } else {
                    console.log('🔇 Notification muted for conversation:', msg.conversationId);
                }
            }

            // Update conversation lastMessage in query cache
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;

                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === msg.conversationId) {
                            const isNotSelected = selectedConversation?._id !== msg.conversationId;
                            const newUnreadCount = isFromOther && isNotSelected
                                ? (conv.unreadCount || 0) + 1
                                : conv.unreadCount || 0;

                            return {
                                ...conv,
                                lastMessage: {
                                    _id: msg._id,
                                    type: msg.type,
                                    content: msg.content,
                                    createdAt: msg.createdAt,
                                    senderId: msg.senderId,
                                },
                                lastMessageAt: msg.createdAt,
                                unreadCount: newUnreadCount,
                            };
                        }
                        return conv;
                    });

                    // Sort by lastMessageAt (most recent first)
                    updatedConversations.sort((a, b) => {
                        const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
                        const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
                        return timeB - timeA;
                    });

                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle conversation marked as read - set unreadCount to 0
        const handleConversationRead = (data: { conversationId: string; userId: string }) => {
            if (data.userId !== user?.id) return; // Only update for current user

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;

                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversationId) {
                            return { ...conv, unreadCount: 0 };
                        }
                        return conv;
                    });

                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle conversation muted/unmuted
        const handleConversationMuted = (data: { conversationId: string; isMuted: boolean }) => {
            console.log('🔇 Mute status changed:', data);
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;

                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversationId) {
                            // Update isMuted for current user's participant
                            const updatedParticipants = conv.participants.map(p => {
                                if (p.user._id === user?.id) {
                                    return { ...p, isMuted: data.isMuted };
                                }
                                return p;
                            });
                            return { ...conv, participants: updatedParticipants };
                        }
                        return conv;
                    });

                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        socketChat.on("message:new", handleNewMessage);
        socketChat.on("conversation:read", handleConversationRead);
        socketChat.on("conversation:muted", handleConversationMuted);

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("conversation:read", handleConversationRead);
            socketChat.off("conversation:muted", handleConversationMuted);
        };
    }, [socketChat, user?.id, queryClient, selectedConversation, listConversation]);

    return (
        <Box
            suppressHydrationWarning
            sx={{
                display: "flex",
                height: "100vh",
                bgcolor: "#f0f2f5",
                overflow: "hidden"
            }}
        >
            {/* Sidebar */}
            <ChatSidebar
                conversations={listConversation?.data || []}
                isLoading={isLoadingConversations}
                selectedConversationId={selectedConversation?._id}
                onSelectConversation={setSelectConversation}
            />

            {/* Main Chat Area */}
            {selectedConversation ? (
                <AreaChatMessages
                    selectedConversation={selectedConversation}
                    userId={user?.id || ""}
                    userFullName={user?.fullName || ""}
                    userAvatar={user?.avatar || ""}
                />
            ) : (
                <Box
                    sx={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        bgcolor: "white",
                    }}
                >
                    <Box sx={{ textAlign: "center", color: "#65676b" }}>
                        <svg
                            width="100"
                            height="100"
                            viewBox="0 0 100 100"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            style={{ margin: "0 auto 20px" }}
                        >
                            <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="3" />
                            <path
                                d="M30 60 Q35 45, 50 50 T70 60"
                                stroke="currentColor"
                                strokeWidth="3"
                                fill="none"
                            />
                            <circle cx="35" cy="40" r="3" fill="currentColor" />
                            <circle cx="65" cy="40" r="3" fill="currentColor" />
                        </svg>
                        <p style={{ fontSize: "20px", fontWeight: 600, marginBottom: "8px", color: "#050505" }}>
                            Chọn một cuộc trò chuyện
                        </p>
                        <p style={{ fontSize: "14px", color: "#65676b" }}>
                            Chọn một người từ danh sách để bắt đầu trò chuyện
                        </p>
                    </Box>
                </Box>
            )}
        </Box>
    );
}
