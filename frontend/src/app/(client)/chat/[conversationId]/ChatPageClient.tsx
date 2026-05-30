"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import { Box } from "@mui/material";
import { useAuthStore } from "@/stores/useAuthStore";
import { useConversationByUserId } from "@/queries/useConversationQueries";
import AreaChatMessages from "@/components/chats/AreaChatMessage";
import ChatSidebar from "@/components/chats/ChatSidebar";
import { useSocket } from "@/contexts/SocketContext";
import { useQueryClient } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { ConversationParticipant, ConversationResponseData, ConversationSettings } from "@/types/conversation";
import { MessageResponse } from "@/types/chat";
import { playNotificationSound } from "@/utils/sound";
import { useWebRTC } from "../../../../../hooks/useWebRTC";
import IncomingCallModal from "@/components/call/IncomingCallModal";
import VideoCallDialog from "@/components/call/VideoCallDialog";
import GroupCallDialog from "@/components/call/GroupCallDialog";
import { useParams, useRouter } from "next/navigation";
import LeftNavigationSidebar, { SidebarMode } from "@/components/chats/LeftNavigationSidebar";
import ContactsSidebar from "@/components/chats/ContactsSidebar";
import { toast } from "sonner";
import { normalizeAvatarUrl } from "@/utils/avatarFallback";
import {
  getRealtimeMessageConversationId,
  syncRealtimeMessageToChatCache,
} from "@/utils/chatRealtimeCache";

export default function ChatWithIdPage() {
  const user = useAuthStore((state) => state.user);
  const params = useParams();
  const router = useRouter();
  const conversationId = params.conversationId as string;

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
  const { data: listConversation, isLoading: isLoadingConversations, refetch: refetchConversations } = useConversationByUserId(user?.id || "");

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

  // Computed helpers from ConversationResponseData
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
  const showChatListOnMobile = sidebarMode === "chat" && !selectedConversation;
  const hideLeftNavOnSmall = sidebarMode === "chat" && Boolean(selectedConversation);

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
    const isGroup = selectedConversation?.type === "GROUP";
    try {
      const stream = await startLocalStream(callType === "video");
      console.log('Local stream started:', stream);

      if (isGroup) {
        // Group call
        setGroupCallType(callType);
        setIsGroupCallInitiator(true);
        setGroupCallOpen(true);
        socketCall?.emit("call:initiate", {
          targetUserId: "", // Not needed for group
          conversationId: selectedConversation?._id,
          callType,
          startTime: Date.now(),
        });
      } else {
        // 1-1 call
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
            console.error('Failed to join active group call:', error);
            toast.error('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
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
      const stream = await startLocalStream(incomingCallData.callType === "video");
      console.log('Local stream started:', stream);
      setIncomingCallOpen(false);

      if (incomingCallData.isGroupCall) {
        // Group call answer
        setGroupCallType(incomingCallData.callType);
        setIsGroupCallInitiator(false);
        setGroupCallOpen(true);
        socketCall?.emit("call:answer", {
          callerId: incomingCallData.callerId,
          conversationId: incomingCallData.conversationId,
          sessionId: incomingCallData.sessionId,
        });
      } else {
        // 1-1 call answer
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

  // Socket call events
  useEffect(() => {
    if (!socketCall) return;

    const shouldIgnoreSession = (sessionId?: string) =>
      Boolean(sessionId && callSessionIdRef.current && sessionId !== callSessionIdRef.current);

    const handleIncomingCall = (data: any) => {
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
        sessionId: data.sessionId,
        callerName: callerFullName,
        callerAvatar: normalizeAvatarUrl(callerParticipant?.user?.avatar) || "",
        callType: data.callType,
        startTime: data.startTime,
        isGroupCall: data.isGroupCall || false,
      });

      if (conversation) {
        setSelectConversation(conversation);
      }

      setIncomingCallOpen(true);
    };

    const handleCallAnswered = async (data: any) => {
      console.log("Call answered:", data);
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
      socketCall.emit("call:offer", {
        targetUserId: data.answererId,
        conversationId: data.conversationId,
        sessionId: data.sessionId || callSessionIdRef.current,
        sdp: offer,
      });
    };

    const handleCallOffer = async (data: any) => {
      console.log("Received offer:", data);
      if (shouldIgnoreSession(data.sessionId)) return;
      if (data.sessionId) callSessionIdRef.current = data.sessionId;

      createPeerConnection((candidate) => {
        socketCall.emit("call:ice-candidate", {
          targetUserId: data.callerId,
          conversationId: data.conversationId,
          sessionId: data.sessionId || callSessionIdRef.current,
          candidate: candidate.toJSON(),
        });
      });
      if (localStreamRef.current) addLocalStream(localStreamRef.current);
      const answer = await createAnswer(data.sdp);
      socketCall.emit("call:answer-sdp", {
        targetUserId: data.callerId,
        conversationId: data.conversationId,
        sessionId: data.sessionId || callSessionIdRef.current,
        sdp: answer,
      });
    };

    const handleAnswerSdp = async (data: any) => {
      console.log("Received answer:", data);
      if (shouldIgnoreSession(data.sessionId)) return;
      await setRemoteAnswer(data.sdp);
    };

    const handleIceCandidate = async (data: any) => {
      console.log("Received ICE candidate:", data);
      if (shouldIgnoreSession(data.sessionId)) return;
      await addIceCandidate(data.candidate);
    };

    const handleCallRejected = (data: any) => {
      console.log("Call rejected:", data);
      if (shouldIgnoreSession(data.sessionId)) return;
      endCall();
      callSessionIdRef.current = "";
      setCallDialogOpen(false);
      toast.info("Cuộc gọi bị từ chối");
    };

    const handleGroupMemberRejected = () => {
      toast.info("Có thành viên đã từ chối cuộc gọi nhóm");
    };

    const handleCallEnded = (data: any) => {
      console.log("Call ended:", data);
      if (shouldIgnoreSession(data.sessionId)) return;
      endCall();
      callSessionIdRef.current = "";
      setCallDialogOpen(false);
      setGroupCallOpen(false);
      // Đóng cả modal incoming call nếu caller hủy trước khi người nhận trả lời
      setIncomingCallOpen(false);
      setIncomingCallData(null);
    };

    // Group call ended by initiator
    const handleGroupCallEnded = (data: any) => {
      console.log("Group call ended:", data);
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
  }, [socketCall, createPeerConnection, addLocalStream, createOffer, createAnswer, setRemoteAnswer, addIceCandidate, endCall, listConversation, localStreamRef]);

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
      const messageConversationId = getRealtimeMessageConversationId(msg);
      if (!messageConversationId) return;

      if (selectedConversation?._id !== messageConversationId) {
        syncRealtimeMessageToChatCache(queryClient, msg);
      }

      const isFromOther = msg.senderId !== user?.id;
      if (isFromOther) {
        const conversation = listConversation?.data?.find(c => c._id === messageConversationId);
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
            if (conv._id === messageConversationId) {
              const isNotSelected = selectedConversation?._id !== messageConversationId;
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
              return { ...conv, unreadCount: 0 };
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
      let incomingConversation: ConversationResponseData | undefined;
      if ("conversation" in data) {
        incomingConversation = data.conversation;
      } else if ("_id" in data) {
        incomingConversation = data;
      }
      const incomingConversationId = String(incomingConversation?._id || '');

      if (!incomingConversation || !incomingConversationId) {
        void refetchConversations();
        return;
      }

      queryClient.setQueryData<{ data: ConversationResponseData[] }>(
        [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
        (oldData) => {
          if (!oldData?.data) return oldData;

          const previousConversations = oldData.data;
          const existingConversation = previousConversations.find(
            (conversation) => conversation._id === incomingConversationId
          );

          const mergedConversation = existingConversation
            ? {
              ...existingConversation,
              ...incomingConversation,
              participants: incomingConversation.participants || existingConversation.participants,
            }
            : incomingConversation;

          const withoutCurrent = previousConversations.filter(
            (conversation) => conversation._id !== incomingConversationId
          );

          const nextConversations = [mergedConversation, ...withoutCurrent].sort((a, b) => {
            const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
            const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
            return timeB - timeA;
          });

          return { ...oldData, data: nextConversations };
        }
      );
    };

    // Handle group name updated
    const handleGroupNameUpdated = (data: { conversation: ConversationResponseData; name: string }) => {
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation(prev => prev ? { ...prev, nickname: data.name } : prev);
      }
      // Update sidebar cache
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
      const currentConvId = selectedConversation?._id;

      if (selectedConversation && eventConvId === currentConvId) {
        setSelectConversation(prev => prev ? {
          ...prev,
          avatar: data.conversation.avatar || prev.avatar,
        } : prev);
      }
      // Update sidebar cache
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
      console.log('📌 [conversationId] Conversation pin status changed:', data);
      const currentUserId = user?.id;
      if (!currentUserId) return;

      // Only process if this event is for current user or no userId specified
      if (data.userId && data.userId !== currentUserId) return;

      // Update selectedConversation immediately if it matches
      if (selectedConversation && data.conversationId === selectedConversation._id) {
        setSelectConversation(prev => {
          if (!prev) return prev;
          return {
            ...prev,
            participants: prev.participants.map(p =>
              p.user._id === currentUserId ? { ...p, isPinned: data.isPinned } : p
            ),
          };
        });
      }

      // Force refresh conversation list for sidebar sync
      refetchConversations();

      // Also update cache directly as backup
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

    // Handle member added
    const handleMemberAdded = async (data: { conversation: ConversationResponseData; newUserId: string }) => {
      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation(prev => prev ? {
          ...prev,
          participants: data.conversation.participants,
        } : prev);
      }
    };

    // Handle member removed
    const handleMemberRemoved = async (data: { conversation: ConversationResponseData; removedUserId: string; removedByUserId: string }) => {
      const removedUserId = String(data?.removedUserId || '');
      const removedConversationId = String(data?.conversation?._id || '');

      if (removedUserId && removedUserId === user?.id && removedConversationId) {
        removeConversationFromCache(removedConversationId);
        if (selectedConversation && removedConversationId === selectedConversation._id) {
          toast.error('Bạn không còn là thành viên của nhóm này');
          setSelectConversation(null);
          router.push('/chat');
        }
        return;
      }

      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation(prev => prev ? {
          ...prev,
          participants: data.conversation.participants,
        } : prev);
      }
    };

    // Handle member left
    const handleMemberLeft = async (data: { conversation: ConversationResponseData; leftUserId: string }) => {
      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation(prev => prev ? {
          ...prev,
          participants: data.conversation.participants,
        } : prev);
      }
    };

    // Handle current user kicked from group
    const handleKicked = async (data: { conversationId: string; kickedByUserId: string; kickedByName: string }) => {
      removeConversationFromCache(data.conversationId);

      if (selectedConversation && data.conversationId === selectedConversation._id) {
        toast.error(`Bạn đã bị ${data.kickedByName || 'quản trị viên'} xóa khỏi nhóm`);
        setSelectConversation(null);
        router.push('/chat');
      }

      void refetchConversations();
    };

    // Handle admin/deputy role updated
    const handleAdminUpdated = (data: { conversation: ConversationResponseData; participants: ConversationParticipant[], _id: string }) => {
      const convId = String(data?._id);
      refetchConversations();
      if (selectedConversation && convId === selectedConversation._id) {
        setSelectConversation(prev => prev ? {
          ...prev,
          participants: data.participants,
        } : prev);
      }
    };

    // Handle group settings updated
    const handleSettingsUpdated = (data: { conversation: ConversationResponseData; settings: ConversationSettings }) => {
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation(prev => prev ? {
          ...prev,
          settings: { ...prev.settings, ...data.settings },
        } : prev);
      }
      queryClient.setQueryData<{ data: ConversationResponseData[] }>(
        [QUERY_KEYS.CONVERSATION_BY_USER, user?.id],
        (oldData) => {
          if (!oldData) return oldData;
          return {
            ...oldData,
            data: oldData.data.map(conv =>
              conv._id === data.conversation?._id
                ? { ...conv, settings: { ...conv.settings, ...data.settings } }
                : conv
            ),
          };
        }
      );
    };

    socketChat.on("message:new", handleNewMessage);
    socketChat.on("conversation:created", handleConversationCreated);
    socketChat.on("conversation:read", handleConversationRead);
    socketChat.on("conversation:muted", handleConversationMuted);
    socketChat.on("conversation:name:updated", handleGroupNameUpdated);
    socketChat.on("conversation:avatar:updated", handleGroupAvatarUpdated);
    socketChat.on("conversation:pinned", handleConversationPinned);
    socketChat.on("conversation:member:added", handleMemberAdded);
    socketChat.on("conversation:member:removed", handleMemberRemoved);
    socketChat.on("conversation:member:left", handleMemberLeft);
    socketChat.on("conversation:kicked", handleKicked);
    socketChat.on("conversation:admin:updated", handleAdminUpdated);
    socketChat.on("conversation:settings:updated", handleSettingsUpdated);

    return () => {
      socketChat.off("message:new", handleNewMessage);
      socketChat.off("conversation:created", handleConversationCreated);
      socketChat.off("conversation:read", handleConversationRead);
      socketChat.off("conversation:muted", handleConversationMuted);
      socketChat.off("conversation:name:updated", handleGroupNameUpdated);
      socketChat.off("conversation:avatar:updated", handleGroupAvatarUpdated);
      socketChat.off("conversation:pinned", handleConversationPinned);
      socketChat.off("conversation:member:added", handleMemberAdded);
      socketChat.off("conversation:member:removed", handleMemberRemoved);
      socketChat.off("conversation:member:left", handleMemberLeft);
      socketChat.off("conversation:kicked", handleKicked);
      socketChat.off("conversation:admin:updated", handleAdminUpdated);
      socketChat.off("conversation:settings:updated", handleSettingsUpdated);
    };
  }, [socketChat, user?.id, queryClient, selectedConversation, listConversation, refetchConversations, router]);

  return (
    <>
      {/* Left Navigation Sidebar */}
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
        {/* Sidebar - switch between Chat and Contacts */}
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
              conversations={listConversation?.data || []}
              isLoading={isLoadingConversations}
              selectedConversationId={selectedConversation?._id}
              onSelectConversation={handleSelectConversation}
            />
          </Box>
        ) : (
          <Box sx={{ display: "flex", flex: 1, minWidth: 0 }}>
            <ContactsSidebar
              conversations={listConversation?.data || []}
              isLoadingConversations={isLoadingConversations}
            />
          </Box>
        )}

        {/* Main Chat Area - only show in chat mode */}
        {sidebarMode === "chat" && (selectedConversation ? (
          <Box sx={{ flex: 1, minWidth: 0, display: "flex" }}>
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
        ))}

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
            groupName={selectedConversation.nickname || displayName || "Nhóm"}
            groupAvatar={selectedConversation.avatar}
            callType={groupCallType}
          />
        )}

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
