"use client";
import { useState, useEffect, useMemo } from "react";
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
import { useWebRTC } from "../../../../../hooks/useWebRTC";
import IncomingCallModal from "@/components/call/IncomingCallModal";
import VideoCallDialog from "@/components/call/VideoCallDialog";
import { useParams, useRouter } from "next/navigation";
import { normalizeAvatarUrl } from "@/utils/avatarFallback";
import { toast } from "sonner";

export default function ChatClient() {
    const user = useAuthStore((state) => state.user);
    const params = useParams();
    const router = useRouter();
    const conversationId = params.conversationId as string;

    const [selectedConversation, setSelectConversation] = useState<ConversationResponseData | null>(null);
    const { socketChat, socketCall } = useSocket();
    const queryClient = useQueryClient();
    const [callDialogOpen, setCallDialogOpen] = useState(false);
    const [incomingCallOpen, setIncomingCallOpen] = useState(false);
    const [incomingCallData, setIncomingCallData] = useState<{
        callerId: string;
        conversationId: string;
        callerName: string;
        callerAvatar: string;
        callType: "video" | "audio";
        startTime?: number;
    } | null>(null);
    const { data: listConversation, isLoading: isLoadingConversations } = useConversationByUserId(user?.id || "");

    // Computed helpers
    const otherParticipant = useMemo(() =>
        selectedConversation?.participants.find(p => p.user._id !== user?.id),
        [selectedConversation?.participants, user?.id]
    );
    const displayName = useMemo(() => {
        if (!selectedConversation) return '';
        if (selectedConversation.type === 'GROUP') return selectedConversation.nickname || 'Nhóm chat';
        if (selectedConversation.type === 'ALONE') return 'My Document';
        const u = otherParticipant?.user;
        return `${u?.firstName || ''} ${u?.lastName || ''}`.trim() || u?.username || '';
    }, [selectedConversation, otherParticipant]);
    const otherId = otherParticipant?.user._id || '';
    const displayAvatar = useMemo(() => {
        if (!selectedConversation) return '';
        if (selectedConversation.type === 'ALONE') return '';
        if (selectedConversation.type === 'GROUP') return normalizeAvatarUrl(selectedConversation.avatar);
        const u = otherParticipant?.user;
        return normalizeAvatarUrl(u?.avatar);
    }, [selectedConversation, otherParticipant]);

    // WebRTC hook
    const {
        localStream,
        localStreamRef,
        remoteStream,
        connectionState,
        startLocalStream,
        createPeerConnection,
        addLocalStream,
        createOffer,
        createAnswer,
        setRemoteAnswer,
        addIceCandidate,
        endCall,
        toggleMic,
        toggleCamera,
    } = useWebRTC();

    // Auto-select conversation based on URL param
    useEffect(() => {
        if (!conversationId || !listConversation?.data || isLoadingConversations) return;
        const conversation = listConversation.data.find(c => c._id === conversationId);
        const setUpSelectConversation = () => {
            if (conversation) {
                setSelectConversation(conversation);
            }
        }
        setUpSelectConversation();
    }, [conversationId, listConversation, isLoadingConversations]);

    // Handle conversation selection - update URL
    const handleSelectConversation = (conversation: ConversationResponseData) => {
        setSelectConversation(conversation);
        router.push(`/chat/${conversation._id}`);
    };

    const initiateCall = async (targetUserId: string, callType: "video" | "audio") => {
        try {
            const stream = await startLocalStream(callType === "video");
            console.log('Local stream started:', stream);
            setCallDialogOpen(true);
            socketCall?.emit("call:initiate", {
                targetUserId,
                conversationId: selectedConversation?._id,
                callType,
                startTime: Date.now(),
            });
        } catch (error) {
            console.error('Failed to start call:', error);
            toast.error('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
        }
    };

    const handleCallMessageAction = (callType: "video" | "audio") => {
        void initiateCall(otherId, callType);
    };

    const handleAnswerCall = async () => {
        if (!incomingCallData) return;
        try {
            const stream = await startLocalStream(incomingCallData.callType === "video");
            console.log('Local stream started:', stream);
            setIncomingCallOpen(false);
            setCallDialogOpen(true);
            socketCall?.emit("call:answer", {
                callerId: incomingCallData.callerId,
                conversationId: incomingCallData.conversationId,
            });
        } catch (error) {
            console.error('Failed to answer call:', error);
            toast.error('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
            setIncomingCallOpen(false);
        }
    };

    const handleRejectCall = () => {
        if (!incomingCallData) return;
        socketCall?.emit("call:reject", {
            callerId: incomingCallData.callerId,
            conversationId: incomingCallData.conversationId,
            reason: "declined",
        });
        setIncomingCallOpen(false);
        setIncomingCallData(null);
    };

    const handleEndCall = () => {
        socketCall?.emit("call:end", {
            targetUserId: otherId,
            conversationId: selectedConversation?._id,
        });
        endCall();
        setCallDialogOpen(false);
    };

    // Socket call events
    useEffect(() => {
        if (!socketCall) return;

        socketCall.on("call:incoming", (data) => {
            console.log("Incoming call:", data);
            const conversation = listConversation?.data?.find(c => c._id === data.conversationId);
            const callerParticipant = conversation?.participants?.find(p => p.user._id === data.callerId);
            const callerUser = callerParticipant?.user;
            const callerFullName = callerUser ?
                `${callerUser.firstName || ''} ${callerUser.lastName || ''}`.trim() || callerUser.username || "Người gọi"
                : "Người gọi";

            setIncomingCallData({
                callerId: data.callerId,
                conversationId: data.conversationId,
                callerName: callerFullName,
                callerAvatar: normalizeAvatarUrl(callerParticipant?.user?.avatar) || "",
                callType: data.callType,
                startTime: data.startTime,
            });

            if (conversation) {
                setSelectConversation(conversation);
            }

            setIncomingCallOpen(true);
        });

        socketCall.on("call:answered", async (data) => {
            console.log("Call answered:", data);
            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", {
                    targetUserId: data.answererId,
                    conversationId: data.conversationId,
                    candidate: candidate.toJSON(),
                });
            });
            if (localStreamRef.current) addLocalStream(localStreamRef.current);
            const offer = await createOffer();
            socketCall.emit("call:offer", {
                targetUserId: data.answererId,
                conversationId: data.conversationId,
                sdp: offer,
            });
        });

        socketCall.on("call:offer", async (data) => {
            console.log("Received offer:", data);
            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", {
                    targetUserId: data.callerId,
                    conversationId: data.conversationId,
                    candidate: candidate.toJSON(),
                });
            });
            if (localStreamRef.current) addLocalStream(localStreamRef.current);
            const answer = await createAnswer(data.sdp);
            socketCall.emit("call:answer-sdp", {
                targetUserId: data.callerId,
                conversationId: data.conversationId,
                sdp: answer,
            });
        });

        socketCall.on("call:answer-sdp", async (data) => {
            console.log("Received answer:", data);
            await setRemoteAnswer(data.sdp);
        });

        socketCall.on("call:ice-candidate", async (data) => {
            console.log("Received ICE candidate:", data);
            await addIceCandidate(data.candidate);
        });

        socketCall.on("call:rejected", (data) => {
            console.log("Call rejected:", data);
            endCall();
            setCallDialogOpen(false);
            toast.info("Cuộc gọi bị từ chối");
        });

        socketCall.on("call:ended", (data) => {
            console.log("Call ended:", data);
            endCall();
            setCallDialogOpen(false);
        });

        return () => {
            socketCall.off("call:incoming");
            socketCall.off("call:answered");
            socketCall.off("call:offer");
            socketCall.off("call:answer-sdp");
            socketCall.off("call:ice-candidate");
            socketCall.off("call:rejected");
            socketCall.off("call:ended");
        };
    }, [socketCall, localStream, createPeerConnection, addLocalStream, createOffer, createAnswer, setRemoteAnswer, addIceCandidate, endCall, listConversation, user?.id, localStreamRef]);

    // Socket chat events for updating sidebar
    useEffect(() => {
        if (!socketChat) return;

        const removeConversationFromCache = (conversationIdToRemove: string) => {
            if (!conversationIdToRemove) return;

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData?.data) return oldData;
                    return {
                        ...oldData,
                        data: oldData.data.filter((conversation) => conversation._id !== conversationIdToRemove),
                    };
                }
            );
        };

        const getUnreadCountForCurrentUser = (unreadCount: unknown): number => {
            if (typeof unreadCount === "number" && Number.isFinite(unreadCount)) return Math.max(0, unreadCount);
            if (unreadCount && typeof unreadCount === "object" && user?.id) {
                const value = Number((unreadCount as Record<string, unknown>)[user.id]);
                return Number.isFinite(value) ? Math.max(0, value) : 0;
            }
            return 0;
        };

        const handleNewMessage = (msg: MessageResponse) => {
            const isFromOther = msg.senderId !== user?.id;
            if (isFromOther) {
                const conversation = listConversation?.data?.find(c => c._id === msg.conversationId);
                const myParticipant = conversation?.participants?.find(p => p.user._id === user?.id);
                const isMuted = myParticipant?.isMuted ?? false;

                if (!isMuted) {
                    console.log('🔔 Playing notification sound for message from:', msg.senderId);
                    playNotificationSound();
                }
            }

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;

                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === msg.conversationId) {
                            const isNotSelected = selectedConversation?._id !== msg.conversationId;
                            const newUnreadCount = isFromOther && isNotSelected
                                ? getUnreadCountForCurrentUser(conv.unreadCount) + 1
                                : getUnreadCountForCurrentUser(conv.unreadCount);

                            return {
                                ...conv,
                                lastMessage: {
                                    _id: msg._id,
                                    type: msg.type,
                                    content: msg.content,
                                    createdAt: msg.createdAt,
                                    senderId: typeof msg.senderId === 'object' ? msg.senderId._id : msg.senderId,
                                },
                                lastMessageAt: msg.createdAt,
                                unreadCount: newUnreadCount,
                            };
                        }
                        return conv;
                    });

                    updatedConversations.sort((a, b) => {
                        const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
                        const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
                        return timeB - timeA;
                    });

                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        const handleConversationRead = (data: { conversationId: string; userId: string }) => {
            if (data.userId !== user?.id) return;
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversationId) {
                            return {
                                ...conv,
                                unreadCount: 0
                            };
                        }
                        return conv;
                    });
                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        const handleConversationMuted = (data: { conversationId: string; isMuted: boolean }) => {
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversationId) {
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

        const handleConversationCreated = (data: ConversationResponseData | { conversation?: ConversationResponseData }) => {
            const incomingConversation = ((data as any)?.conversation || data) as ConversationResponseData | undefined;
            const incomingConversationId = String(incomingConversation?._id || '');
            if (!incomingConversation || !incomingConversationId) return;

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData?.data) return oldData;

                    const previousConversations = oldData.data;
                    const existing = previousConversations.find((conversation) => conversation._id === incomingConversationId);
                    const merged = existing
                        ? {
                            ...existing,
                            ...incomingConversation,
                            participants: incomingConversation.participants || existing.participants,
                        }
                        : incomingConversation;

                    const withoutCurrent = previousConversations.filter((conversation) => conversation._id !== incomingConversationId);
                    return { ...oldData, data: [merged, ...withoutCurrent] };
                }
            );
        };

        const handleMemberRemoved = (data: { conversation?: ConversationResponseData; removedUserId?: string }) => {
            const removedConversationId = String(data?.conversation?._id || '');
            if (!removedConversationId) return;

            if (String(data?.removedUserId || '') === String(user?.id || '')) {
                removeConversationFromCache(removedConversationId);
                if (selectedConversation?._id === removedConversationId) {
                    setSelectConversation(null);
                    router.push('/chat');
                }
                return;
            }

            if (selectedConversation?._id === removedConversationId && data?.conversation?.participants) {
                setSelectConversation((prev) => prev ? { ...prev, participants: data.conversation!.participants } : prev);
            }
        };

        const handleKicked = (data: { conversationId: string }) => {
            removeConversationFromCache(data.conversationId);
            if (selectedConversation?._id === data.conversationId) {
                setSelectConversation(null);
                router.push('/chat');
            }
        };

        socketChat.on("message:new", handleNewMessage);
        socketChat.on("conversation:created", handleConversationCreated);
        socketChat.on("conversation:read", handleConversationRead);
        socketChat.on("conversation:muted", handleConversationMuted);
        socketChat.on("conversation:member:removed", handleMemberRemoved);
        socketChat.on("conversation:kicked", handleKicked);

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("conversation:created", handleConversationCreated);
            socketChat.off("conversation:read", handleConversationRead);
            socketChat.off("conversation:muted", handleConversationMuted);
            socketChat.off("conversation:member:removed", handleMemberRemoved);
            socketChat.off("conversation:kicked", handleKicked);
        };
    }, [socketChat, user?.id, queryClient, selectedConversation, listConversation, router]);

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
                onSelectConversation={handleSelectConversation}
            />

            {/* Main Chat Area */}
            {selectedConversation ? (
                <AreaChatMessages
                    selectedConversation={selectedConversation}
                    userId={user?.id || ""}
                    onVideoCall={() => initiateCall(otherId, 'video')}
                    onCallMessageAction={(callType) => handleCallMessageAction(callType)}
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
                            Đang tải cuộc trò chuyện...
                        </p>
                        <p style={{ fontSize: "14px", color: "#65676b" }}>
                            Vui lòng đợi trong giây lát
                        </p>
                    </Box>
                </Box>
            )}

            <VideoCallDialog
                open={callDialogOpen}
                onClose={() => setCallDialogOpen(false)}
                localStream={localStream}
                remoteStream={remoteStream}
                connectionState={connectionState}
                calleeName={displayName}
                calleeAvatar={displayAvatar}
                onEndCall={handleEndCall}
                onToggleMic={toggleMic}
                onToggleCamera={toggleCamera}
            />

            <IncomingCallModal
                open={incomingCallOpen}
                callerName={incomingCallData?.callerName || ""}
                callerAvatar={incomingCallData?.callerAvatar || ""}
                callType={incomingCallData?.callType || "video"}
                onAnswer={handleAnswerCall}
                onReject={handleRejectCall}
            />
        </Box>
    );
}
