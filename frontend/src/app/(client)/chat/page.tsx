"use client";
import React, { useState, useEffect } from "react";
import { Box, Avatar, IconButton, Typography } from "@mui/material";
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
import { useWebRTC } from "../../../../hooks/useWebRTC";
import IncomingCallModal from "@/components/call/IncomingCallModal";
import VideoCallDialog from "@/components/call/VideoCallDialog";
import GroupCallDialog from "@/components/call/GroupCallDialog";
import { useRouter } from "next/navigation";
import LeftNavigationSidebar, { SidebarMode } from "@/components/chats/LeftNavigationSidebar";
import ContactsSidebar from "@/components/chats/ContactsSidebar";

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
    theme?: string;
    type?: "DIRECT" | "GROUP";
    participantsCount?: number;
    creator?: string;
    groupName?: string;
    settings?: {
        allowMembersToAdd?: boolean;
        onlyAdminCanChat?: boolean;
    };
    participants?: Array<{
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username: string;
        };
        isAdmin?: boolean;
        isPinned?: boolean;
        isMuted?: boolean;
        nickname?: string;
        joinedAt?: Date;
        leftAt?: Date;
        kickedAt?: Date;
    }>;
}

export default function ChatPage() {
    const user = useAuthStore((state) => state.user);
    const router = useRouter();
    const [selectedConversation, setSelectConversation] = useState<SelectedConversation | null>(null);
    const [sidebarMode, setSidebarMode] = useState<SidebarMode>("chat");
    const { socketChat, socketCall } = useSocket();
    const queryClient = useQueryClient();
    const [callDialogOpen, setCallDialogOpen] = useState(false);
    const [incomingCallOpen, setIncomingCallOpen] = useState(false);
    const [callStartTime, setCallStartTime] = useState<number>(0);
    const [groupCallOpen, setGroupCallOpen] = useState(false);
    const [isGroupCallInitiator, setIsGroupCallInitiator] = useState(false);
    const [groupCallType, setGroupCallType] = useState<"video" | "audio">("video");
    const [incomingCallData, setIncomingCallData] = useState<{
        callerId: string;
        callerName: string;
        callerAvatar: string;
        callType: "video" | "audio";
        startTime?: number;
        isGroupCall?: boolean;
    } | null>(null);
    const { data: listConversation, isLoading: isLoadingConversations, refetch: refetchConversations } = useConversationByUserId(user?.id || "");

    // 3. Khởi tạo WebRTC hook
    const {
        localStream,
        localStreamRef, // Ref để tránh stale closure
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
    const initiateCall = async (targetUserId: string, callType: "video" | "audio") => {
        const isGroup = selectedConversation?.type === "GROUP";
        try {
            const stream = await startLocalStream(callType === "video");
            console.log('Local stream started:', stream);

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
                setCallDialogOpen(true);
                socketCall?.emit("call:initiate", {
                    targetUserId,
                    conversationId: selectedConversation?._id,
                    callType,
                    startTime: Date.now(),
                });
            }
        } catch (error) {
            console.error('Failed to start call:', error);
            alert('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
        }
    };
    const handleAnswerCall = async () => {
        if (!incomingCallData) return;

        try {
            const stream = await startLocalStream(incomingCallData.callType === "video");
            console.log('Local stream started:', stream);
            setIncomingCallOpen(false);

            if (incomingCallData.isGroupCall) {
                setGroupCallType(incomingCallData.callType);
                setIsGroupCallInitiator(false);
                setGroupCallOpen(true);
                socketCall?.emit("call:answer", {
                    callerId: incomingCallData.callerId,
                    conversationId: selectedConversation?._id,
                });
            } else {
                setCallDialogOpen(true);
                socketCall?.emit("call:answer", {
                    callerId: incomingCallData.callerId,
                    conversationId: selectedConversation?._id,
                });
            }
        } catch (error) {
            console.error('Failed to answer call:', error);
            alert('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
            setIncomingCallOpen(false);
        }
    };
    // 8. Xử lý từ chối
    const handleRejectCall = () => {
        if (!incomingCallData) return;

        socketCall?.emit("call:reject", {
            callerId: incomingCallData.callerId,
            conversationId: selectedConversation?._id,
            reason: "declined",
        });

        setIncomingCallOpen(false);
        setIncomingCallData(null);
    };
    // 9. Xử lý kết thúc cuộc gọi
    const handleEndCall = () => {
        socketCall?.emit("call:end", {
            targetUserId: selectedConversation?.otherId,
            conversationId: selectedConversation?._id,
        });

        endCall();
        setCallDialogOpen(false);
        setCallStartTime(0); // Reset call start time
    };
    useEffect(() => {
        if (!socketCall) return;
        // Có cuộc gọi đến
        socketCall.on("call:incoming", (data) => {
            console.log("Incoming call:", data);

            // Tìm thông tin caller từ danh sách conversation
            const conversation = listConversation?.data?.find(c => c._id === data.conversationId);
            const callerParticipant = conversation?.participants?.find(
                p => p.user._id === data.callerId
            );

            // Tạo full name từ firstName + lastName
            const callerUser = callerParticipant?.user;
            const callerFullName = callerUser ?
                `${callerUser.firstName || ''} ${callerUser.lastName || ''}`.trim() || callerUser.username || "Người gọi"
                : "Người gọi";

            setIncomingCallData({
                callerId: data.callerId,
                callerName: callerFullName,
                callerAvatar: callerParticipant?.user?.avatar || "",
                callType: data.callType,
                startTime: data.startTime,
                isGroupCall: data.isGroupCall || false,
            });

            // Tự động select conversation của người gọi để hiện đúng tên khi accept
            if (conversation) {
                if (conversation.type === 'GROUP') {
                    // Nếu là nhóm
                    setSelectConversation({
                        _id: conversation._id,
                        fullName: conversation.nickname || 'Nhóm chat',
                        avatar: conversation.avatar || "",
                        status: "offline",
                        otherId: data.callerId,
                        type: "GROUP",
                        participantsCount: conversation.participants.length,
                        creator: conversation.creator,
                        groupName: conversation.nickname || 'Nhóm chat',
                        participants: conversation.participants as Array<{
                            user: {
                                _id: string;
                                avatar?: string;
                                firstName?: string;
                                lastName?: string;
                                username: string;
                            };
                        }>,
                    });
                } else {
                    // Nếu là DIRECT chat
                    const otherParticipant = conversation.participants.find(p => p.user._id !== user?.id);
                    if (otherParticipant) {
                        const otherUser = otherParticipant.user;
                        const otherFullName = `${otherUser.firstName || ''} ${otherUser.lastName || ''}`.trim() || otherUser.username || "";
                        setSelectConversation({
                            _id: conversation._id,
                            fullName: otherFullName,
                            avatar: otherUser.avatar || "",
                            status: otherUser.status === "online" ? "online" : "offline",
                            otherId: otherUser._id,
                        });
                    }
                }
            }

            // Set call start time để đồng bộ timer
            if (data.startTime) {
                setCallStartTime(data.startTime);
            }
            setIncomingCallOpen(true);
        });
        // Người nhận chấp nhận cuộc gọi (đổi tên event cho khớp backend)
        socketCall.on("call:answered", async (data) => {
            console.log("Call answered:", data);

            // Tạo PeerConnection
            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", {
                    targetUserId: data.answererId,
                    conversationId: data.conversationId,
                    candidate: candidate.toJSON(),
                });
            });

            // Thêm local stream (dùng ref để tránh stale closure)
            if (localStreamRef.current) addLocalStream(localStreamRef.current);

            // Tạo và gửi offer
            const offer = await createOffer();
            socketCall.emit("call:offer", {
                targetUserId: data.answererId,
                conversationId: data.conversationId,
                sdp: offer,
            });
        });
        // Nhận offer từ caller
        socketCall.on("call:offer", async (data) => {
            console.log("Received offer:", data);

            // Tạo PeerConnection
            createPeerConnection((candidate) => {
                socketCall.emit("call:ice-candidate", {
                    targetUserId: data.callerId,
                    conversationId: data.conversationId,
                    candidate: candidate.toJSON(),
                });
            });

            // Thêm local stream (dùng ref để tránh stale closure)
            if (localStreamRef.current) addLocalStream(localStreamRef.current);

            // Tạo answer
            const answer = await createAnswer(data.sdp);
            socketCall.emit("call:answer-sdp", {
                targetUserId: data.callerId,
                conversationId: data.conversationId,
                sdp: answer,
            });
        });
        // Nhận answer từ callee
        socketCall.on("call:answer-sdp", async (data) => {
            console.log("Received answer:", data);
            await setRemoteAnswer(data.sdp);
        });
        // Nhận ICE candidate
        socketCall.on("call:ice-candidate", async (data) => {
            console.log("Received ICE candidate:", data);
            await addIceCandidate(data.candidate);
        });
        // Cuộc gọi bị từ chối
        socketCall.on("call:rejected", (data) => {
            console.log("Call rejected:", data);
            endCall();
            setCallDialogOpen(false);
            setCallStartTime(0);
            alert("Cuộc gọi bị từ chối");
        });
        // Cuộc gọi kết thúc
        socketCall.on("call:ended", (data) => {
            console.log("Call ended:", data);
            endCall();
            setCallDialogOpen(false);
            setGroupCallOpen(false);
            setCallStartTime(0);
            setIncomingCallOpen(false);
            setIncomingCallData(null);
        });

        socketCall.on("group-call:ended", (data) => {
            console.log("Group call ended:", data);
            endCall();
            setGroupCallOpen(false);
            setCallStartTime(0);
            setIncomingCallOpen(false);
            setIncomingCallData(null);
        });

        return () => {
            socketCall.off("call:incoming");
            socketCall.off("call:answered");
            socketCall.off("call:offer");
            socketCall.off("call:answer-sdp");
            socketCall.off("call:ice-candidate");
            socketCall.off("call:rejected");
            socketCall.off("call:ended");
            socketCall.off("group-call:ended");
        };
    }, [socketCall, localStream, createPeerConnection, addLocalStream, createOffer, createAnswer, setRemoteAnswer, addIceCandidate, endCall, listConversation, user?.id]);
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
                                : (conv.unreadCount || 0);

                            return {
                                ...conv,
                                lastMessage: {
                                    _id: msg._id,
                                    type: msg.type,
                                    content: msg.content,
                                    createdAt: msg.createdAt,
                                    senderId: typeof msg.senderId === 'object' ? (msg.senderId as any)._id : msg.senderId,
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

        // Handle conversation created (new group)
        const handleConversationCreated = async () => {
            console.log('🆕 New conversation created, refetching...');
            await refetchConversations();
        };

        // Handle member added - update participantsCount + refetch
        const handleMemberAdded = async (data: { conversation: any; newUserId: string }) => {
            console.log('👥 Member added, refetching conversations...');
            await refetchConversations();
            // Update selectedConversation nếu đang xem conversation đó
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    participantsCount: data.conversation.participants?.length || (prev.participantsCount + 1),
                    participants: data.conversation.participants?.map((p: any) => ({
                        user: {
                            _id: p.user?._id || p.user,
                            avatar: p.user?.avatar,
                            firstName: p.user?.firstName,
                            lastName: p.user?.lastName,
                            username: p.user?.username,
                        }
                    })),
                } : prev);
            }
        };

        // Handle member removed - update participantsCount + refetch
        const handleMemberRemoved = async (data: { conversation: any; removedUserId: string }) => {
            console.log('👥 Member removed, refetching conversations...');
            await refetchConversations();
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    participantsCount: data.conversation.participants?.filter((p: any) => !p.kickedAt && !p.leftAt).length || Math.max(0, (prev.participantsCount || 0) - 1),
                    participants: data.conversation.participants?.map((p: any) => ({
                        user: {
                            _id: p.user?._id || p.user,
                            avatar: p.user?.avatar,
                            firstName: p.user?.firstName,
                            lastName: p.user?.lastName,
                            username: p.user?.username,
                        },
                        isAdmin: p.isAdmin,
                        kickedAt: p.kickedAt,
                        leftAt: p.leftAt,
                    })),
                } : prev);
            }
        };

        // Handle when current user is kicked from group
        const handleKicked = async (data: { conversationId: string; kickedByUserId: string; kickedByName: string }) => {
            console.log('🚫 You were kicked from group:', data.conversationId);
            if (selectedConversation && data.conversationId === selectedConversation._id) {
                toast.error(`Bạn đã bị ${data.kickedByName || 'quản trị viên'} xóa khỏi nhóm`);
                setSelectConversation(null);
                router.push('/chat');
            }
            await refetchConversations();
        };

        // Handle member left
        const handleMemberLeft = async (data: { conversation: any; leftUserId: string }) => {
            console.log('👋 Member left, refetching conversations...');
            await refetchConversations();
            if (selectedConversation && data.conversation && data.conversation._id === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    participantsCount: data.conversation.participants?.filter((p: any) => !p.kickedAt && !p.leftAt).length || Math.max(0, (prev.participantsCount || 0) - 1),
                    participants: data.conversation.participants?.map((p: any) => ({
                        user: {
                            _id: p.user?._id || p.user,
                            avatar: p.user?.avatar,
                            firstName: p.user?.firstName,
                            lastName: p.user?.lastName,
                            username: p.user?.username,
                        },
                        isAdmin: p.isAdmin,
                        kickedAt: p.kickedAt,
                        leftAt: p.leftAt,
                    })),
                } : prev);
            }
        };

        // Handle group name updated
        const handleGroupNameUpdated = (data: { conversation: any; name: string }) => {
            // Update selectedConversation
            if (selectedConversation && data.conversation?._id === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    fullName: data.name,
                    groupName: data.name,
                } : prev);
            }
            // Update sidebar cache directly
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.map(conv => {
                        if (conv._id === data.conversation?._id) {
                            return { ...conv, fullName: data.name, nickname: data.name };
                        }
                        return conv;
                    });
                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle group avatar updated
        const handleGroupAvatarUpdated = (data: { conversation: any; updatedBy: string }) => {
            const eventConvId = String(data.conversation?._id);
            // Update selectedConversation
            if (selectedConversation && eventConvId === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    avatar: data.conversation.avatar || prev.avatar,
                } : prev);
            }
            // Update sidebar cache directly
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

            // Only process if this event is for current user or no userId specified
            if (data.userId && data.userId !== currentUserId) {
                return;
            }

            // Update selectedConversation immediately if it matches
            if (selectedConversation && data.conversationId === selectedConversation._id) {
                setSelectConversation((prev: any) => {
                    if (!prev) return prev;
                    return {
                        ...prev,
                        participants: prev.participants?.map((p: any) =>
                            p.user._id === currentUserId ? { ...p, isPinned: data.isPinned } : p
                        ),
                    };
                });
            }

            // Force refresh conversation list immediately for sidebar sync
            refetchConversations();

            // Update sidebar cache for conversation list as backup
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, currentUserId],
                (oldData) => {
                    if (!oldData?.data) return oldData;

                    const updatedConversations = oldData.data.map(conv => {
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

                    return { ...oldData, data: updatedConversations };
                }
            );
        };

        // Handle conversation deleted (history cleared)
        const handleConversationDeleted = (data: { conversationId: string }) => {
            console.log('🗑️ Conversation deleted:', data);
            // Remove from sidebar
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
                (oldData) => {
                    if (!oldData) return oldData;
                    const updatedConversations = oldData.data.filter(conv => conv._id !== data.conversationId);
                    return { ...oldData, data: updatedConversations };
                }
            );
            // Navigate away if current conversation was deleted
            if (selectedConversation && data.conversationId === selectedConversation._id) {
                setSelectConversation(null);
                router.push('/chat');
            }
        };

        // Handle conversation settings updated
        const handleSettingsUpdated = (data: { conversation: any; settings: { allowMembersToAdd?: boolean; onlyAdminCanChat?: boolean } }) => {
            console.log('⚙️ Group settings updated:', data);
            // Update selectedConversation
            if (selectedConversation && data.conversation?._id === selectedConversation._id) {
                setSelectConversation((prev: any) => prev ? {
                    ...prev,
                    settings: {
                        ...prev.settings,
                        ...data.settings,
                    },
                } : prev);
            }
            // Update sidebar cache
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
            socketChat.off("conversation:settings:updated", handleSettingsUpdated);
        };
    }, [socketChat, user?.id, queryClient, selectedConversation, listConversation, refetchConversations, router]);

    return (
        <>
            {/* Left Navigation Sidebar */}
            <LeftNavigationSidebar mode={sidebarMode} onModeChange={setSidebarMode} />

            <Box
                suppressHydrationWarning
                sx={{
                    display: "flex",
                    height: "100vh",
                    width: "100vw",
                    bgcolor: "#f0f2f5",
                    overflow: "hidden",
                    position: "relative",
                    pl: "64px", // Padding left để tránh bị che bởi fixed sidebar
                }}
            >
                {/* Sidebar - switch between Chat and Contacts */}
                {sidebarMode === "chat" ? (
                    <ChatSidebar
                        conversations={listConversation?.data || []}
                        isLoading={isLoadingConversations}
                        selectedConversationId={selectedConversation?._id}
                        onSelectConversation={(conv) => {
                            setSelectConversation(conv);
                            router.push(`/chat/${conv._id}`);
                        }}
                    />
                ) : (
                    <ContactsSidebar
                        conversations={listConversation?.data || []}
                        isLoadingConversations={isLoadingConversations}
                    />
                )}

                {/* Main Chat Area - only show in chat mode */}
                {sidebarMode === "chat" && (selectedConversation ? (
                    <AreaChatMessages
                        selectedConversation={selectedConversation}
                        userId={user?.id || ""}
                        userFullName={user?.fullName || ""}
                        userAvatar={user?.avatar || ""}
                        onVideoCall={() => initiateCall(selectedConversation.otherId || '', 'video')}
                        onConversationUpdate={setSelectConversation}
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

                ))}
                <VideoCallDialog
                    open={callDialogOpen}
                    onClose={() => setCallDialogOpen(false)}
                    localStream={localStream}
                    remoteStream={remoteStream}
                    connectionState={connectionState}
                    calleeName={selectedConversation?.fullName || ""}
                    calleeAvatar={selectedConversation?.avatar || ""}
                    onEndCall={handleEndCall}
                    onToggleMic={toggleMic}
                    onToggleCamera={toggleCamera}
                />

                {socketCall && selectedConversation && (
                    <GroupCallDialog
                        open={groupCallOpen}
                        onClose={() => {
                            setGroupCallOpen(false);
                            endCall();
                        }}
                        socketCall={socketCall}
                        localStream={localStream}
                        conversationId={selectedConversation._id}
                        userId={user?.id || ""}
                        isInitiator={isGroupCallInitiator}
                        participants={(selectedConversation.participants || []).map((p) => ({
                            _id: p.user._id,
                            firstName: p.user.firstName,
                            lastName: p.user.lastName,
                            username: p.user.username,
                            avatar: p.user.avatar,
                        }))}
                        groupName={selectedConversation.groupName || selectedConversation.fullName || "Nhóm"}
                        groupAvatar={selectedConversation.avatar}
                        callType={groupCallType}
                    />
                )}

                {/* Incoming Call Modal */}
                <IncomingCallModal
                    open={incomingCallOpen}
                    callerName={incomingCallData?.callerName || ""}
                    callerAvatar={incomingCallData?.callerAvatar || ""}
                    callType={incomingCallData?.callType || "video"}
                    onAnswer={handleAnswerCall}
                    onReject={handleRejectCall}
                />
            </Box>
        </>
    );
}
