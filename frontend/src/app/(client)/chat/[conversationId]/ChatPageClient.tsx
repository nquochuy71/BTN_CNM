"use client";
import React, { useState, useEffect, useMemo } from "react";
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
import GroupCallDialog from "@/components/call/GroupCallDialog";
import { useParams, useRouter } from "next/navigation";
import LeftNavigationSidebar, { SidebarMode } from "@/components/chats/LeftNavigationSidebar";
import ContactsSidebar from "@/components/chats/ContactsSidebar";
import { toast } from "sonner";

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

export default function ChatWithIdPage() {
  const user = useAuthStore((state) => state.user);
  const params = useParams();
  const router = useRouter();
  const conversationId = params.conversationId as string;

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
    if (conversation) {
      const isGroup = conversation.type === 'GROUP';
      const otherParticipant = conversation.participants.find(p => p.user._id !== user?.id);
      const myParticipant = conversation.participants.find(p => p.user._id === user?.id);
      const chatUser = otherParticipant?.user;

      if (isGroup) {
        // GROUP conversation
        setSelectConversation({
          _id: conversation._id,
          fullName: conversation.nickname || 'Nhóm chat',
          avatar: conversation.avatar || '',
          status: 'offline',
          otherId: chatUser?._id || '',
          quickReaction: conversation.quickReaction,
          nickname: otherParticipant?.nickname,
          myNickname: myParticipant?.nickname,
          isMuted: myParticipant?.isMuted,
          theme: conversation.theme,
          type: 'GROUP',
          participantsCount: conversation.participants.length,
          creator: conversation.creator,
          groupName: conversation.nickname || 'Nhóm chat',
          settings: conversation.settings,
          participants: conversation.participants.map(p => ({
            user: {
              _id: p.user._id,
              avatar: p.user.avatar,
              firstName: p.user.firstName,
              lastName: p.user.lastName,
              username: p.user.username || '',
            },
            isAdmin: p.isAdmin,
            isPinned: p.isPinned,
            isMuted: p.isMuted,
            nickname: p.nickname,
            joinedAt: p.joinedAt,
            leftAt: p.leftAt,
            kickedAt: p.kickedAt,
          })),
        });
      } else if (conversation.type === 'ALONE') {
        // ALONE conversation (My Document)
        setSelectConversation({
          _id: conversation._id,
          fullName: 'My Document',
          avatar: '',
          status: 'offline',
          otherId: '',
          quickReaction: conversation.quickReaction,
          isMuted: myParticipant?.isMuted,
          theme: conversation.theme,
          type: 'DIRECT',
          participants: conversation.participants.map(p => ({
            user: {
              _id: p.user._id,
              avatar: p.user.avatar,
              firstName: p.user.firstName,
              lastName: p.user.lastName,
              username: p.user.username || '',
            },
            isAdmin: p.isAdmin,
            isPinned: p.isPinned,
            isMuted: p.isMuted,
            nickname: p.nickname,
            joinedAt: p.joinedAt,
            leftAt: p.leftAt,
            kickedAt: p.kickedAt,
          })),
        });
      } else {
        // DIRECT conversation  
        const fullName = `${chatUser?.firstName || ''} ${chatUser?.lastName || ''}`;
        setSelectConversation({
          _id: conversation._id,
          fullName,
          avatar: chatUser?.avatar || `https://ui-avatars.com/api/?name=${chatUser?.username?.[0] || 'U'}&background=1877f2&color=fff`,
          status: chatUser?.status === 'ACTIVE' ? 'online' : 'offline',
          otherId: chatUser?._id || '',
          lastActive: chatUser?.lastActive,
          quickReaction: conversation.quickReaction,
          nickname: otherParticipant?.nickname,
          myNickname: myParticipant?.nickname,
          isMuted: myParticipant?.isMuted,
          theme: conversation.theme,
          type: 'DIRECT',
          participants: conversation.participants.map(p => ({
            user: {
              _id: p.user._id,
              avatar: p.user.avatar,
              firstName: p.user.firstName,
              lastName: p.user.lastName,
              username: p.user.username || '',
            },
            isAdmin: p.isAdmin,
            isPinned: p.isPinned,
            isMuted: p.isMuted,
            nickname: p.nickname,
            joinedAt: p.joinedAt,
            leftAt: p.leftAt,
            kickedAt: p.kickedAt,
          })),
        });
      }
    }
  }, [conversationId, listConversation, isLoadingConversations, user?.id]);

  // Handle conversation selection - update URL
  const handleSelectConversation = (conversation: SelectedConversation) => {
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
        // Group call answer
        setGroupCallType(incomingCallData.callType);
        setIsGroupCallInitiator(false);
        setGroupCallOpen(true);
        socketCall?.emit("call:answer", {
          callerId: incomingCallData.callerId,
          conversationId: selectedConversation?._id,
        });
      } else {
        // 1-1 call answer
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

  const handleEndCall = () => {
    socketCall?.emit("call:end", {
      targetUserId: selectedConversation?.otherId,
      conversationId: selectedConversation?._id,
    });
    endCall();
    setCallDialogOpen(false);
    setCallStartTime(0);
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
        callerName: callerFullName,
        callerAvatar: callerParticipant?.user?.avatar || "",
        callType: data.callType,
        startTime: data.startTime,
        isGroupCall: data.isGroupCall || false,
      });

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
            settings: conversation.settings,
            participants: conversation.participants.map(p => ({
              user: {
                _id: p.user._id,
                avatar: p.user.avatar,
                firstName: p.user.firstName,
                lastName: p.user.lastName,
                username: p.user.username || '',
              },
              isAdmin: p.isAdmin,
              isPinned: p.isPinned,
              isMuted: p.isMuted,
              nickname: p.nickname,
            })),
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
              status: otherUser.status === "ACTIVE" ? "online" : "offline",
              otherId: otherUser._id,
              type: "DIRECT",
              participants: conversation.participants.map(p => ({
                user: {
                  _id: p.user._id,
                  avatar: p.user.avatar,
                  firstName: p.user.firstName,
                  lastName: p.user.lastName,
                  username: p.user.username || '',
                },
                isAdmin: p.isAdmin,
                isPinned: p.isPinned,
                isMuted: p.isMuted,
                nickname: p.nickname,
              })),
            });
          }
        }
      }

      if (data.startTime) {
        setCallStartTime(data.startTime);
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
      setCallStartTime(0);
      alert("Cuộc gọi bị từ chối");
    });

    socketCall.on("call:ended", (data) => {
      console.log("Call ended:", data);
      endCall();
      setCallDialogOpen(false);
      setGroupCallOpen(false);
      setCallStartTime(0);
      // Đóng cả modal incoming call nếu caller hủy trước khi người nhận trả lời
      setIncomingCallOpen(false);
      setIncomingCallData(null);
    });

    // Group call ended by initiator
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

  // Socket chat events for updating sidebar
  useEffect(() => {
    if (!socketChat) return;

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
                ? (conv.unreadCount || 0) + 1
                : conv.unreadCount || 0;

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

    // Handle group name updated
    const handleGroupNameUpdated = (data: { conversation: any; name: string }) => {
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
          ...prev,
          fullName: data.name,
          groupName: data.name,
        } : prev);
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
    const handleGroupAvatarUpdated = (data: { conversation: any; updatedBy: string }) => {
      const eventConvId = String(data.conversation?._id);
      const currentConvId = selectedConversation?._id;

      if (selectedConversation && eventConvId === currentConvId) {
        setSelectConversation((prev: any) => prev ? {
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

    // Helper: map populated participants from backend to frontend format
    const mapParticipants = (participants: any[]) => participants?.map((p: any) => ({
      user: {
        _id: p.user?._id || p.user,
        avatar: p.user?.avatar,
        firstName: p.user?.firstName,
        lastName: p.user?.lastName,
        username: p.user?.username || '',
      },
      isAdmin: p.isAdmin,
      isPinned: p.isPinned,
      isMuted: p.isMuted,
      nickname: p.nickname,
      joinedAt: p.joinedAt,
      leftAt: p.leftAt,
      kickedAt: p.kickedAt,
    })) || [];

    // Handle member added
    const handleMemberAdded = async (data: { conversation: any; newUserId: string }) => {
      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
          ...prev,
          participantsCount: data.conversation.participants?.filter((p: any) => !p.kickedAt && !p.leftAt).length || prev.participantsCount,
          participants: mapParticipants(data.conversation.participants),
        } : prev);
      }
    };

    // Handle member removed
    const handleMemberRemoved = async (data: { conversation: any; removedUserId: string; removedByUserId: string }) => {
      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
          ...prev,
          participantsCount: data.conversation.participants?.filter((p: any) => !p.kickedAt && !p.leftAt).length || Math.max(0, (prev.participantsCount || 0) - 1),
          participants: mapParticipants(data.conversation.participants),
        } : prev);
      }
    };

    // Handle member left
    const handleMemberLeft = async (data: { conversation: any; leftUserId: string }) => {
      await refetchConversations();
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
          ...prev,
          participantsCount: data.conversation.participants?.filter((p: any) => !p.kickedAt && !p.leftAt).length || Math.max(0, (prev.participantsCount || 0) - 1),
          participants: mapParticipants(data.conversation.participants),
        } : prev);
      }
    };

    // Handle current user kicked from group
    const handleKicked = async (data: { conversationId: string; kickedByUserId: string; kickedByName: string }) => {
      if (selectedConversation && data.conversationId === selectedConversation._id) {
        toast.error(`Bạn đã bị ${data.kickedByName || 'quản trị viên'} xóa khỏi nhóm`);
        setSelectConversation(null);
        router.push('/chat');
      }
      await refetchConversations();
    };

    // Handle admin/deputy role updated
    const handleAdminUpdated = (data: any) => {
      // data is the raw conversation document
      const convId = String(data?._id);
      refetchConversations();
      if (selectedConversation && convId === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
          ...prev,
          participants: mapParticipants(data.participants),
        } : prev);
      }
    };

    // Handle group settings updated
    const handleSettingsUpdated = (data: { conversation: any; settings: any }) => {
      if (selectedConversation && data.conversation?._id === selectedConversation._id) {
        setSelectConversation((prev: any) => prev ? {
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
            onSelectConversation={handleSelectConversation}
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
            onVideoCall={() => initiateCall(selectedConversation.otherId || "", 'video')}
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
