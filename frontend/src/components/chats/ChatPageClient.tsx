"use client";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { Box } from "@mui/material";
import { toast } from "sonner";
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
import { useWebRTC } from "../../../hooks/useWebRTC";

import IncomingCallModal from "@/components/call/IncomingCallModal";
import VideoCallDialog from "@/components/call/VideoCallDialog";
import GroupCallDialog from "@/components/call/GroupCallDialog";
import { useRouter } from "next/navigation";
import { useSearchParams } from "next/navigation";
import LeftNavigationSidebar, { SidebarMode } from "@/components/chats/LeftNavigationSidebar";
import ContactsSidebar from "@/components/chats/ContactsSidebar";
import {
    getRealtimeMessageConversationId,
    syncRealtimeMessageToChatCache,
} from "@/utils/chatRealtimeCache";

interface ChatPageClientProps {
    initialConversations?: ConversationResponseData[];
}

export default function ChatPageClient({ initialConversations }: ChatPageClientProps) {
    const user = useAuthStore((state) => state.user);
    const router = useRouter();
    const searchParams = useSearchParams();
    const [selectedConversation, setSelectConversation] = useState<ConversationResponseData | null>(null);
    const [sidebarMode, setSidebarMode] = useState<SidebarMode>("chat");
    const { socketChat, socketCall } = useSocket();
    const queryClient = useQueryClient();
    const [callDialogOpen, setCallDialogOpen] = useState(false);
    const [incomingCallOpen, setIncomingCallOpen] = useState(false);
    const [groupCallOpen, setGroupCallOpen] = useState(false);
    const [isGroupCallInitiator, setIsGroupCallInitiator] = useState(false);
    const [groupCallType, setGroupCallType] = useState<"video" | "audio">("video");
    const callSessionIdRef = useRef<string>("");
    const [incomingCallData, setIncomingCallData] = useState<{
        callerId: string;
        conversationId: string;
        sessionId?: string;
        callerName: string;
        callerAvatar: string;
        callType: "video" | "audio";
        startTime?: number;
        isGroupCall?: boolean;
    } | null>(null);

    // Initial data sync
    const { data: listConversation, isLoading: isLoadingConversations, refetch: refetchConversations } = useConversationByUserId(user?.id || "", {
        initialData: initialConversations ? { data: initialConversations } : undefined
    });

    const conversations = useMemo<ConversationResponseData[]>(() => {
        const rawConversations = (listConversation as any)?.data ?? listConversation ?? initialConversations ?? [];
        return Array.isArray(rawConversations) ? rawConversations : [];
    }, [listConversation, initialConversations]);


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
    const showChatListOnMobile = sidebarMode === "chat" && !selectedConversation;
    const hideLeftNavOnSmall = sidebarMode === "chat" && Boolean(selectedConversation);

    const initiateCall = async (targetUserId: string, callType: "video" | "audio") => {
        const isGroup = selectedConversation?.type === "GROUP";
        try {
            await startLocalStream(callType === "video");
            if (isGroup) {
                setGroupCallType(callType);
                setIsGroupCallInitiator(true);
                setGroupCallOpen(true);
                socketCall?.emit("call:initiate", {
                    targetUserId: "",
                    conversationId: selectedConversation?._id,
                    callType,
                    startTime: Date.now(),
                });
            } else {
                callSessionIdRef.current = "";
                setCallDialogOpen(true);
                socketCall?.emit(
                    "call:initiate",
                    {
                        targetUserId,
                        conversationId: selectedConversation?._id,
                        callType,
                        startTime: Date.now(),
                    },
                    (response: { success?: boolean; error?: string; sessionId?: string }) => {
                        if (response?.success === false) {
                            endCall();
                            setCallDialogOpen(false);
                            toast.error(response.error || "Không thể bắt đầu cuộc gọi.");
                            return;
                        }

                        if (response?.sessionId) {
                            callSessionIdRef.current = response.sessionId;
                        }
                    }
                );
            }
        } catch (error) {
            console.error('Failed to start call:', error);
            toast.error('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
        }
    };

    const handleCallMessageAction = (callType: "video" | "audio") => {
        const conversation = selectedConversation;
        if (!conversation) return;

        if (conversation.type !== "GROUP" || !socketCall) {
            void initiateCall(otherId, callType);
            return;
        }

        socketCall.emit(
            "group-call:status",
            { conversationId: conversation._id },
            async (response: {
                success?: boolean;
                active?: boolean;
                callerId?: string;
                sessionId?: string;
                callType?: "video" | "audio";
                error?: string;
            }) => {
                if (response?.success === false) {
                    toast.error(response.error || "Không thể kiểm tra trạng thái cuộc gọi.");
                    return;
                }

                if (response?.active && response.callerId) {
                    const resolvedType = response.callType === "audio" ? "audio" : "video";

                    try {
                        await startLocalStream(resolvedType === "video");
                        setGroupCallType(resolvedType);
                        setIsGroupCallInitiator(false);
                        setGroupCallOpen(true);
                        setIncomingCallOpen(false);
                        setIncomingCallData(null);

                        socketCall.emit("call:answer", {
                            callerId: response.callerId,
                            conversationId: conversation._id,
                            sessionId: response.sessionId,
                        });
                    } catch (error) {
                        console.error("Failed to join active group call:", error);
                        toast.error("Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.");
                    }

                    return;
                }

                await initiateCall(otherId, callType);
            }
        );
    };

    const handleAnswerCall = async () => {
        if (!incomingCallData) return;
        try {
            await startLocalStream(incomingCallData.callType === "video");
            setIncomingCallOpen(false);
            if (incomingCallData.isGroupCall) {
                setGroupCallType(incomingCallData.callType);
                setIsGroupCallInitiator(false);
                setGroupCallOpen(true);
                socketCall?.emit("call:answer", {
                    callerId: incomingCallData.callerId,
                    conversationId: incomingCallData.conversationId,
                    sessionId: incomingCallData.sessionId,
                });
            } else {
                callSessionIdRef.current = incomingCallData.sessionId || "";
                setCallDialogOpen(true);
                socketCall?.emit("call:answer", {
                    callerId: incomingCallData.callerId,
                    conversationId: incomingCallData.conversationId,
                    sessionId: incomingCallData.sessionId,
                });
            }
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
            sessionId: incomingCallData.sessionId,
            reason: "declined",
        });
        setIncomingCallOpen(false);
        setIncomingCallData(null);
    };

    const handleEndCall = () => {
        socketCall?.emit("call:end", {
            targetUserId: otherId,
            conversationId: selectedConversation?._id,
            sessionId: callSessionIdRef.current,
        });
        callSessionIdRef.current = "";
        endCall();
        setCallDialogOpen(false);
    };

    useEffect(() => {
        const conversationId = searchParams.get('conversationId');
        if (conversationId) {
            // Redirect to proper path-based URL
            router.replace(`/chat/${conversationId}`);
            return;
        }
    }, [searchParams, router]);

    useEffect(() => {
        if (!socketCall) return;

        const shouldIgnoreSession = (sessionId?: string) =>
            Boolean(sessionId && callSessionIdRef.current && sessionId !== callSessionIdRef.current);

        const handleIncomingCall = (data: any) => {
            const conversation = conversations.find(c => c._id === data.conversationId);
            const callerParticipant = conversation?.participants?.find(p => p.user._id === data.callerId);
            const callerUser = callerParticipant?.user;
            const callerFullName = callerUser ? `${callerUser.firstName || ''} ${callerUser.lastName || ''}`.trim() || callerUser.username || "Người gọi" : "Người gọi";
            setIncomingCallData({
                callerId: data.callerId,
                conversationId: data.conversationId,
                sessionId: data.sessionId,
                callerName: callerFullName,
                callerAvatar: callerParticipant?.user?.avatar || "",
                callType: data.callType,
                startTime: data.startTime,
                isGroupCall: data.isGroupCall || false,
            });
            if (conversation) setSelectConversation(conversation);
            setIncomingCallOpen(true);
        };

        const handleCallAnswered = async (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            if (data.sessionId) callSessionIdRef.current = data.sessionId;

            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", {
                    targetUserId: data.answererId,
                    conversationId: data.conversationId,
                    sessionId: data.sessionId || callSessionIdRef.current,
                    candidate: candidate.toJSON(),
                });
            });
            if (localStreamRef.current) addLocalStream(localStreamRef.current);
            const offer = await createOffer();
            socketCall.emit("call:offer", { targetUserId: data.answererId, conversationId: data.conversationId, sessionId: data.sessionId || callSessionIdRef.current, sdp: offer });
        };

        const handleCallOffer = async (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            if (data.sessionId) callSessionIdRef.current = data.sessionId;

            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", { targetUserId: data.callerId, conversationId: data.conversationId, sessionId: data.sessionId || callSessionIdRef.current, candidate: candidate.toJSON() });
            });
            if (localStreamRef.current) addLocalStream(localStreamRef.current);
            const answer = await createAnswer(data.sdp);
            socketCall.emit("call:answer-sdp", { targetUserId: data.callerId, conversationId: data.conversationId, sessionId: data.sessionId || callSessionIdRef.current, sdp: answer });
        };

        const handleAnswerSdp = async (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            await setRemoteAnswer(data.sdp);
        };

        const handleIceCandidate = async (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            await addIceCandidate(data.candidate);
        };

        const handleCallRejected = (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            endCall();
            callSessionIdRef.current = "";
            setCallDialogOpen(false);
            toast.info("Cuộc gọi bị từ chối");
        };

        const handleGroupMemberRejected = () => { toast.info("Có thành viên đã từ chối cuộc gọi nhóm"); };

        const handleCallEnded = (data: any) => {
            if (shouldIgnoreSession(data.sessionId)) return;
            endCall();
            callSessionIdRef.current = "";
            setCallDialogOpen(false);
            setGroupCallOpen(false);
            setIncomingCallOpen(false);
            setIncomingCallData(null);
        };

        const handleGroupCallEnded = () => {
            endCall();
            callSessionIdRef.current = "";
            setGroupCallOpen(false);
            setIncomingCallOpen(false);
            setIncomingCallData(null);
        };

        socketCall.on("call:incoming", handleIncomingCall);
        socketCall.on("call:answered", handleCallAnswered);
        socketCall.on("call:offer", handleCallOffer);
        socketCall.on("call:answer-sdp", handleAnswerSdp);
        socketCall.on("call:ice-candidate", handleIceCandidate);
        socketCall.on("call:rejected", handleCallRejected);
        socketCall.on("group-call:member-rejected", handleGroupMemberRejected);
        socketCall.on("call:ended", handleCallEnded);
        socketCall.on("group-call:ended", handleGroupCallEnded);

        return () => {
            socketCall.off("call:incoming", handleIncomingCall);
            socketCall.off("call:answered", handleCallAnswered);
            socketCall.off("call:offer", handleCallOffer);
            socketCall.off("call:answer-sdp", handleAnswerSdp);
            socketCall.off("call:ice-candidate", handleIceCandidate);
            socketCall.off("call:rejected", handleCallRejected);
            socketCall.off("group-call:member-rejected", handleGroupMemberRejected);
            socketCall.off("call:ended", handleCallEnded);
            socketCall.off("group-call:ended", handleGroupCallEnded);
        };
    }, [socketCall, conversations, createPeerConnection, addLocalStream, createOffer, createAnswer, setRemoteAnswer, addIceCandidate, endCall, localStreamRef]);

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
                },
            );
        };

        const resolveMessageSenderId = (sender: unknown): string => {
            if (typeof sender === "string") return sender;
            if (sender && typeof sender === "object" && "_id" in sender) {
                return String((sender as { _id?: string })._id || "");
            }
            return "";
        };

        const getCurrentUserParticipant = (conversation: ConversationResponseData) => {
            return conversation.participants?.find((participant) => participant.user._id === user?.id);
        };

        const isPinnedForCurrentUser = (conversation: ConversationResponseData) => {
            return Boolean(getCurrentUserParticipant(conversation)?.isPinned);
        };

        const toTimestamp = (value: unknown): number => {
            if (!value) return 0;
            if (value instanceof Date) return value.getTime();

            if (typeof value === "number") {
                return Number.isFinite(value) ? value : 0;
            }

            const parsed = Date.parse(String(value));
            return Number.isNaN(parsed) ? 0 : parsed;
        };

        const sortConversationsWithPinnedLock = (
            nextConversations: ConversationResponseData[],
            previousConversations: ConversationResponseData[] = nextConversations,
        ) => {
            const previousPinnedOrder = new Map<string, number>();
            previousConversations.forEach((conversation, index) => {
                if (isPinnedForCurrentUser(conversation)) {
                    previousPinnedOrder.set(conversation._id, index);
                }
            });

            return [...nextConversations].sort((a, b) => {
                const aPinned = isPinnedForCurrentUser(a);
                const bPinned = isPinnedForCurrentUser(b);

                if (aPinned !== bPinned) {
                    return aPinned ? -1 : 1;
                }

                if (aPinned && bPinned) {
                    const aRef = previousPinnedOrder.get(a._id);
                    const bRef = previousPinnedOrder.get(b._id);

                    if (aRef !== undefined && bRef !== undefined) {
                        return aRef - bRef;
                    }
                    if (aRef !== undefined) return -1;
                    if (bRef !== undefined) return 1;

                    const aPinnedAt = toTimestamp(getCurrentUserParticipant(a)?.pinnedAt);
                    const bPinnedAt = toTimestamp(getCurrentUserParticipant(b)?.pinnedAt);
                    if (bPinnedAt !== aPinnedAt) {
                        return bPinnedAt - aPinnedAt;
                    }

                    return a._id.localeCompare(b._id);
                }

                const aActivity = Math.max(
                    toTimestamp(a.lastMessageAt),
                    toTimestamp(a.lastMessage?.createdAt),
                    toTimestamp(a.createdAt),
                );
                const bActivity = Math.max(
                    toTimestamp(b.lastMessageAt),
                    toTimestamp(b.lastMessage?.createdAt),
                    toTimestamp(b.createdAt),
                );

                if (bActivity !== aActivity) {
                    return bActivity - aActivity;
                }

                return b._id.localeCompare(a._id);
            });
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
            const senderId = resolveMessageSenderId(msg.senderId);
            const messageConversationId = getRealtimeMessageConversationId(msg);
            if (!messageConversationId) return;

            if (selectedConversation?._id !== messageConversationId) {
                syncRealtimeMessageToChatCache(queryClient, msg);
            }

            const isFromOther = senderId !== user?.id;
            if (isFromOther) {
                const conversation = conversations.find(c => c._id === messageConversationId);
                const myParticipant = conversation?.participants?.find(p => p.user._id === user?.id);
                if (!(myParticipant?.isMuted ?? false)) playNotificationSound();
            }

            let cacheHadConversation = false;
            queryClient.setQueryData<{ data: ConversationResponseData[] }>([QUERY_KEYS.CONVERSATION_BY_USER, user?.id], (oldData) => {
                if (!oldData?.data) return oldData;
                const previousConversations = oldData.data;
                cacheHadConversation = previousConversations.some((conv) => conv._id === messageConversationId);
                const updatedConversations = previousConversations.map(conv => {
                    if (conv._id === messageConversationId) {
                        const isNotSelected = selectedConversation?._id !== messageConversationId;
                        const unreadFromServer = (msg as any)?._unreadCount;

                        let newUnreadCount = getUnreadCountForCurrentUser(conv.unreadCount);
                        if (typeof unreadFromServer === "object" && unreadFromServer !== null && user?.id) {
                            const value = Number((unreadFromServer as Record<string, unknown>)[user.id]);
                            if (Number.isFinite(value)) {
                                newUnreadCount = Math.max(0, value);
                            } else if (isFromOther && isNotSelected) {
                                newUnreadCount += 1;
                            }
                        } else if (typeof unreadFromServer === "number" && Number.isFinite(unreadFromServer)) {
                            newUnreadCount = Math.max(0, unreadFromServer);
                        } else if (isFromOther && isNotSelected) {
                            newUnreadCount += 1;
                        }

                        const messageCreatedAt = (msg as any)?.createdAt || new Date().toISOString();

                        return {
                            ...conv,
                            lastMessage: {
                                _id: msg._id,
                                type: msg.type,
                                content: msg.content || "",
                                createdAt: new Date(messageCreatedAt),
                                senderId,
                                attachments: msg.attachments,
                            },
                            lastMessageAt: new Date(messageCreatedAt),
                            unreadCount: newUnreadCount,
                        };
                    }
                    return conv;
                });

                const sortedConversations = sortConversationsWithPinnedLock(updatedConversations, previousConversations);
                return { ...oldData, data: sortedConversations };
            });

            if (!cacheHadConversation) {
                void refetchConversations();
            }
        };

        // Handle conversation marked as read
        const handleConversationRead = (data: { conversationId: string; userId: string }) => {
            if (data.userId !== user?.id) return;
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

        // Handle conversation created (new group)
        const handleConversationCreated = (data: ConversationResponseData | { conversation?: ConversationResponseData }) => {
            const incomingConversation = ((data as any)?.conversation || data) as ConversationResponseData | undefined;
            const incomingConversationId = String(incomingConversation?._id || "");

            if (!incomingConversation || !incomingConversationId) {
                void refetchConversations();
                return;
            }

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData?.data) {
                        return oldData;
                    }

                    const previousConversations = oldData.data;
                    const existingConversation = previousConversations.find(
                        (conversation) => conversation._id === incomingConversationId,
                    );

                    const mergedConversation = existingConversation
                        ? {
                            ...existingConversation,
                            ...incomingConversation,
                            participants: incomingConversation.participants || existingConversation.participants,
                        }
                        : incomingConversation;

                    const withoutCurrent = previousConversations.filter(
                        (conversation) => conversation._id !== incomingConversationId,
                    );

                    const nextConversations = sortConversationsWithPinnedLock(
                        [mergedConversation, ...withoutCurrent],
                        previousConversations,
                    );

                    return { ...oldData, data: nextConversations };
                },
            );
        };

        // Handle member added
        const handleMemberAdded = async (data: { conversation: ConversationResponseData; newUserId: string }) => {
            await refetchConversations();
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation(prev => prev ? {
                    ...prev,
                    participants: data.conversation.participants,
                } : prev);
            }
        };

        // Handle member removed
        const handleMemberRemoved = async (data: { conversation: ConversationResponseData; removedUserId: string }) => {
            const removedUserId = String(data?.removedUserId || "");
            const isCurrentUserRemoved = removedUserId && removedUserId === user?.id;
            const removedConversationId = String(data?.conversation?._id || "");

            if (isCurrentUserRemoved && removedConversationId) {
                removeConversationFromCache(removedConversationId);

                if (selectedConversation?._id === removedConversationId) {
                    toast.error("Bạn không còn là thành viên của nhóm này");
                    setSelectConversation(null);
                    router.push('/chat');
                }

                return;
            }

            await refetchConversations();
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation(prev => prev ? {
                    ...prev,
                    participants: data.conversation.participants,
                } : prev);
            }
        };

        // Handle when current user is kicked from group
        const handleKicked = async (data: { conversationId: string; kickedByUserId: string; kickedByName: string }) => {
            removeConversationFromCache(data.conversationId);

            if (selectedConversation && data.conversationId === selectedConversation._id) {
                toast.error(`Bạn đã bị ${data.kickedByName || 'quản trị viên'} xóa khỏi nhóm`);
                setSelectConversation(null);
                router.push('/chat');
            }

            void refetchConversations();
        };

        // Handle member left
        const handleMemberLeft = async (data: { conversation: ConversationResponseData; leftUserId: string }) => {
            await refetchConversations();
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation(prev => prev ? {
                    ...prev,
                    participants: data.conversation.participants,
                } : prev);
            }
        };

        // Handle group name updated
        const handleGroupNameUpdated = (data: { conversation: ConversationResponseData; name: string }) => {
            if (selectedConversation && data.conversation?._id === selectedConversation._id) {
                setSelectConversation(prev => prev ? { ...prev, nickname: data.name } : prev);
            }
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversation?._id) {
                            return { ...conv, nickname: data.name };
                        }
                        return conv;
                    });
                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle group avatar updated
        const handleGroupAvatarUpdated = (data: { conversation: ConversationResponseData; updatedBy: string }) => {
            const eventConvId = String(data.conversation?._id);
            if (selectedConversation && eventConvId === selectedConversation._id) {
                setSelectConversation((prev) => prev ? {
                    ...prev,
                    avatar: data.conversation.avatar || prev.avatar,
                } : prev);
            }
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === eventConvId) {
                            return { ...conv, avatar: data.conversation.avatar };
                        }
                        return conv;
                    });
                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle conversation pinned/unpinned
        const handleConversationPinned = (data: { conversationId: string; isPinned: boolean; userId?: string }) => {
            const currentUserId = user?.id;
            if (!currentUserId) return;
            if (data.userId && data.userId !== currentUserId) return;

            if (selectedConversation && data.conversationId === selectedConversation._id) {
                setSelectConversation((prev) => {
                    if (!prev) return prev;
                    return {
                        ...prev,
                        participants: prev.participants?.map((p) =>
                            p.user._id === currentUserId ? { ...p, isPinned: data.isPinned } : p
                        ),
                    };
                });
            }
            refetchConversations();
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, currentUserId],
                (oldData) => {
                    if (!oldData?.data) return oldData;
                    const previousConversations = oldData.data;
                    const updatedConversations = previousConversations.map(conv => {
                        if (conv._id === data.conversationId) {
                            return {
                                ...conv,
                                participants: conv.participants?.map(p =>
                                    p.user._id === currentUserId ? { ...p, isPinned: data.isPinned } : p
                                ),
                            };
                        }
                        return conv;
                    });

                    const sortedConversations = sortConversationsWithPinnedLock(updatedConversations, previousConversations);
                    return { ...oldData, data: sortedConversations };
                }
            );
        };

        // Handle conversation deleted (remove from list)
        const handleConversationDeleted = (data: { conversationId: string; reason?: string; byUserId?: string }) => {
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.filter(conv => conv._id !== data.conversationId);
                    return { ...oldData, data: updatedConversations };
                }
            );
            if (data.reason === "dissolved" && data.byUserId !== user?.id) {
                toast.info("Nhóm này đã bị giải tán");
            }
            if (selectedConversation && data.conversationId === selectedConversation._id) {
                setSelectConversation(null);
                router.push('/chat');
            }
        };

        // Handle conversation history deleted (clear messages, keep conversation)
        const handleHistoryDeleted = () => {
            // Invalidate messages cache to refetch (will return empty after history deleted)
            queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATION_BY_USER] });
        };

        // Handle conversation settings updated
        const handleSettingsUpdated = (data: { conversation: ConversationResponseData; settings: { allowMembersToAdd?: boolean; onlyAdminCanChat?: boolean } }) => {
            if (selectedConversation && data.conversation?._id === selectedConversation._id) {
                setSelectConversation((prev) => prev ? {
                    ...prev,
                    settings: {
                        ...prev.settings,
                        ...data.settings,
                    },
                } : prev);
            }
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversation?._id) {
                            return {
                                ...conv,
                                settings: {
                                    allowMembersToAdd: data.settings.allowMembersToAdd ?? conv.settings?.allowMembersToAdd ?? true,
                                    onlyAdminCanChat: data.settings.onlyAdminCanChat ?? conv.settings?.onlyAdminCanChat ?? false,
                                },
                            };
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
        socketChat.on("conversation:created", handleConversationCreated);
        socketChat.on("conversation:member:added", handleMemberAdded);
        socketChat.on("conversation:member:removed", handleMemberRemoved);
        socketChat.on("conversation:member:left", handleMemberLeft);
        socketChat.on("conversation:kicked", handleKicked);
        socketChat.on("conversation:name:updated", handleGroupNameUpdated);
        socketChat.on("conversation:avatar:updated", handleGroupAvatarUpdated);
        socketChat.on("conversation:pinned", handleConversationPinned);
        socketChat.on("conversation:deleted", handleConversationDeleted);
        socketChat.on("conversation:historyDeleted", handleHistoryDeleted);
        socketChat.on("conversation:settings:updated", handleSettingsUpdated);

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("conversation:read", handleConversationRead);
            socketChat.off("conversation:muted", handleConversationMuted);
            socketChat.off("conversation:created", handleConversationCreated);
            socketChat.off("conversation:member:added", handleMemberAdded);
            socketChat.off("conversation:member:removed", handleMemberRemoved);
            socketChat.off("conversation:member:left", handleMemberLeft);
            socketChat.off("conversation:kicked", handleKicked);
            socketChat.off("conversation:name:updated", handleGroupNameUpdated);
            socketChat.off("conversation:avatar:updated", handleGroupAvatarUpdated);
            socketChat.off("conversation:pinned", handleConversationPinned);
            socketChat.off("conversation:deleted", handleConversationDeleted);
            socketChat.off("conversation:historyDeleted", handleHistoryDeleted);
            socketChat.off("conversation:settings:updated", handleSettingsUpdated);
        };
    }, [socketChat, user?.id, queryClient, selectedConversation, conversations, refetchConversations, router]);

    return (
        <>
            <LeftNavigationSidebar mode={sidebarMode} onModeChange={setSidebarMode} hideOnSmall={hideLeftNavOnSmall} />
            <Box
                suppressHydrationWarning
                sx={{
                    display: "flex",
                    height: "100dvh",
                    width: "100%",
                    boxSizing: "border-box",
                    bgcolor: "#f0f2f5",
                    overflow: "hidden",
                    position: "relative",
                    pl: {
                        xs: hideLeftNavOnSmall ? 0 : "52px",
                        sm: hideLeftNavOnSmall ? 0 : "56px",
                        md: "56px",
                        lg: "60px",
                        xl: "64px",
                    },
                }}
            >
                {sidebarMode === "chat" ? (
                    <Box
                        sx={{
                            display: {
                                xs: showChatListOnMobile ? "flex" : "none",
                                sm: showChatListOnMobile ? "flex" : "none",
                                md: "flex",
                            },
                            minWidth: 0,
                            maxWidth: "100%",
                            flexGrow: {
                                xs: showChatListOnMobile ? 1 : 0,
                                sm: showChatListOnMobile ? 1 : 0,
                                md: 0,
                            },
                            flexBasis: {
                                xs: showChatListOnMobile ? "100%" : "auto",
                                sm: showChatListOnMobile ? "100%" : "auto",
                                md: "auto",
                            },
                        }}
                    >
                        <ChatSidebar
                            conversations={conversations}
                            isLoading={isLoadingConversations}
                            selectedConversationId={selectedConversation?._id}
                            onSelectConversation={(conv) => { setSelectConversation(conv); router.push(`/chat/${conv._id}`); }}
                        />
                    </Box>
                ) : (
                    <Box sx={{ display: "flex", flex: 1, minWidth: 0 }}>
                        <ContactsSidebar conversations={conversations} isLoadingConversations={isLoadingConversations} />
                    </Box>
                )}
                {sidebarMode === "chat" && (selectedConversation ? (
                    <Box
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            display: {
                                xs: "flex",
                                sm: "flex",
                                md: "flex",
                            },
                        }}
                    >
                        <AreaChatMessages
                            selectedConversation={selectedConversation}
                            userId={user?.id || ""}
                            onVideoCall={() => {
                                if (selectedConversation?.type === 'GROUP') {
                                    handleCallMessageAction('video');
                                    return;
                                }
                                void initiateCall(otherId, 'video');
                            }}
                            onCallMessageAction={(callType) => handleCallMessageAction(callType)}
                            showBackToListButton={sidebarMode === "chat"}
                            onBackToList={() => {
                                setSelectConversation(null);
                                router.push('/chat');
                            }}
                        />
                    </Box>
                ) : (
                    <Box
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            display: { xs: "none", sm: "none", md: "flex" },
                            alignItems: "center",
                            justifyContent: "center",
                            bgcolor: "white",
                        }}
                    >
                        <Box sx={{ textAlign: "center", color: "#65676b" }}>
                            <svg width="100" height="100" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ margin: "0 auto 20px" }}>
                                <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="3" />
                                <path d="M30 60 Q35 45, 50 50 T70 60" stroke="currentColor" strokeWidth="3" fill="none" />
                                <circle cx="35" cy="40" r="3" fill="currentColor" />
                                <circle cx="65" cy="40" r="3" fill="currentColor" />
                            </svg>
                            <p style={{ fontSize: "20px", fontWeight: 600, marginBottom: "8px", color: "#050505" }}>Chọn một cuộc trò chuyện</p>
                        </Box>
                    </Box>
                ))}
                <VideoCallDialog open={callDialogOpen} onClose={() => setCallDialogOpen(false)} localStream={localStream} remoteStream={remoteStream} connectionState={connectionState} calleeName={displayName} calleeAvatar={selectedConversation?.avatar || ""} onEndCall={handleEndCall} onToggleMic={toggleMic} onToggleCamera={toggleCamera} />
                {socketCall && selectedConversation && (
                    <GroupCallDialog open={groupCallOpen} onClose={() => { setGroupCallOpen(false); endCall(); }} socketCall={socketCall} localStream={localStream} conversationId={selectedConversation._id} userId={user?.id || ""} isInitiator={isGroupCallInitiator} participants={(selectedConversation.participants || []).map((p) => ({ _id: p.user._id, firstName: p.user.firstName, lastName: p.user.lastName, username: p.user.username, avatar: p.user.avatar }))} groupName={selectedConversation.nickname || displayName || "Nhóm"} groupAvatar={selectedConversation.avatar} callType={groupCallType} />
                )}
                <IncomingCallModal open={incomingCallOpen} callerName={incomingCallData?.callerName || ""} callerAvatar={incomingCallData?.callerAvatar || ""} callType={incomingCallData?.callType || "video"} onAnswer={handleAnswerCall} onReject={handleRejectCall} />
            </Box>
        </>
    );
}
