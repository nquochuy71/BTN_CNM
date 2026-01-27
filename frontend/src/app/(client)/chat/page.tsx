"use client";
import React, { useState, useEffect } from "react";
import { Box, Avatar, IconButton, Typography } from "@mui/material";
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
import { useRouter } from "next/navigation";
import ChatBubbleIcon from "@mui/icons-material/ChatBubble";
import PeopleIcon from "@mui/icons-material/People";
import CloudIcon from "@mui/icons-material/Cloud";
import FolderIcon from "@mui/icons-material/Folder";
import BusinessIcon from "@mui/icons-material/Business";
import SettingsIcon from "@mui/icons-material/Settings";
import NotificationsIcon from "@mui/icons-material/Notifications";
import Badge from "@mui/material/Badge";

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
}

export default function ChatPage() {
    const user = useAuthStore((state) => state.user);
    const router = useRouter();
    const [selectedConversation, setSelectConversation] = useState<SelectedConversation | null>(null);
    const { socketChat, socketCall } = useSocket();
    const queryClient = useQueryClient();
    const [callDialogOpen, setCallDialogOpen] = useState(false);
    const [incomingCallOpen, setIncomingCallOpen] = useState(false);
    const [callStartTime, setCallStartTime] = useState<number>(0); // Thời điểm bắt đầu cuộc gọi
    const [incomingCallData, setIncomingCallData] = useState<{
        callerId: string;
        callerName: string;
        callerAvatar: string;
        callType: "video" | "audio";
        startTime?: number; // Thời điểm bắt đầu từ caller
    } | null>(null);
    const { data: listConversation, isLoading: isLoadingConversations } = useConversationByUserId(user?.id || "");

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
        try {
            // Bật camera/mic và đợi stream sẵn sàng
            const stream = await startLocalStream(callType === "video");
            console.log('Local stream started:', stream);

            // Mở dialog sau khi có stream
            setCallDialogOpen(true);

            // Emit call với timestamp để sync timer
            socketCall?.emit("call:initiate", {
                targetUserId,
                conversationId: selectedConversation?._id,
                callType,
                startTime: Date.now(), // Thêm startTime để sync
            });
        } catch (error) {
            console.error('Failed to start call:', error);
            alert('Không thể bật camera/mic. Vui lòng kiểm tra quyền truy cập.');
        }
    };
    const handleAnswerCall = async () => {
        if (!incomingCallData) return;

        try {
            // Bật camera/mic và đợi stream sẵn sàng
            const stream = await startLocalStream(incomingCallData.callType === "video");
            console.log('Local stream started:', stream);

            // Đóng modal, mở dialog
            setIncomingCallOpen(false);
            setCallDialogOpen(true);

            // Emit answer
            socketCall?.emit("call:answer", {
                callerId: incomingCallData.callerId,
                conversationId: selectedConversation?._id,
            });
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
            });

            // Tự động select conversation của người gọi để hiện đúng tên khi accept
            if (conversation) {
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
            setCallStartTime(0);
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

    // Debug: Log để kiểm tra sidebar có được render không
    useEffect(() => {
        const navBar = document.getElementById('left-nav-bar');
        console.log('🔍 Left Nav Bar element:', navBar);
        if (navBar) {
            console.log('✅ Sidebar found in DOM');
            console.log('📐 Computed styles:', window.getComputedStyle(navBar));
        } else {
            console.error('❌ Sidebar NOT found in DOM!');
        }
    }, []);

    return (
        <>
            {/* Left Navigation Bar - Màu xanh giống Zalo - Render TRƯỚC để đảm bảo hiển thị */}
            <Box
                component="nav"
                id="left-nav-bar"
                sx={{
                    position: "fixed",
                    left: 0,
                    top: 0,
                    width: 60,
                    height: "100vh",
                    bgcolor: "#2563eb",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    py: 2,
                    gap: 0.5,
                    zIndex: 10000,
                    boxShadow: "2px 0 8px rgba(0,0,0,0.1)",
                }}
            >
                {/* User Avatar - Gradient giống Zalo */}
                <Avatar
                    src={user?.avatar}
                    sx={{
                        width: 40,
                        height: 40,
                        background: user?.avatar
                            ? "none"
                            : "linear-gradient(135deg, #9333ea 0%, #3b82f6 50%, #ec4899 100%)",
                        fontSize: 16,
                        fontWeight: 600,
                        color: "white",
                        mb: 1,
                        border: "2px solid rgba(255,255,255,0.3)",
                    }}
                >
                    {(user?.fullName?.[0] || "HC").toUpperCase()}
                </Avatar>

                {/* Navigation Icons */}
                {/* Chat Icon - Selected với nền xanh đậm và glow */}
                <Box sx={{ position: "relative", width: "100%", display: "flex", justifyContent: "center", mb: 1 }}>
                    {/* Thanh màu xanh lá ở cạnh trái - giống Zalo */}
                    <Box
                        sx={{
                            position: "absolute",
                            left: 0,
                            top: "50%",
                            transform: "translateY(-50%)",
                            width: 4,
                            height: 40,
                            bgcolor: "#10b981",
                            borderRadius: "0 4px 4px 0",
                            zIndex: 3,
                            boxShadow: "0 0 8px rgba(16, 185, 129, 0.5)",
                        }}
                    />
                    <IconButton
                        sx={{
                            color: "white",
                            bgcolor: "rgba(30, 64, 175, 0.8)",
                            width: 48,
                            height: 48,
                            borderRadius: 2,
                            boxShadow: "0 0 15px rgba(147, 197, 253, 0.6), 0 0 30px rgba(147, 197, 253, 0.3)",
                            "&:hover": { bgcolor: "rgba(30, 64, 175, 0.9)" },
                            zIndex: 2,
                        }}
                    >
                        <ChatBubbleIcon sx={{ fontSize: 24 }} />
                    </IconButton>
                </Box>

                {/* Contacts Icon - Có glow xanh nhạt */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                        mb: 1,
                    }}
                >
                    <PeopleIcon sx={{ fontSize: 24 }} />
                </IconButton>

                {/* Notification Icon - Có glow xanh nhạt */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                        mb: 1,
                    }}
                >
                    <Badge badgeContent={5} color="error" sx={{
                        '& .MuiBadge-badge': {
                            backgroundColor: '#ef4444',
                            color: 'white',
                            fontSize: '10px',
                            minWidth: '18px',
                            height: '18px',
                        }
                    }}>
                        <NotificationsIcon sx={{ fontSize: 24 }} />
                    </Badge>
                </IconButton>

                {/* Spacer */}
                <Box sx={{ flex: 1 }} />

                {/* Bottom Utility Icons */}
                {/* Cloud Icon với chữ Z */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                        mb: 1,
                        position: "relative",
                    }}
                >
                    <CloudIcon sx={{ fontSize: 24 }} />
                    <Typography
                        sx={{
                            position: "absolute",
                            fontSize: 16,
                            fontWeight: 700,
                            color: "white",
                            top: "50%",
                            left: "50%",
                            transform: "translate(-50%, -50%)",
                            pointerEvents: "none",
                        }}
                    >
                        Z
                    </Typography>
                </IconButton>
                
                {/* Folder Icon */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                        mb: 1,
                    }}
                >
                    <FolderIcon sx={{ fontSize: 24 }} />
                </IconButton>
                
                {/* Briefcase Icon */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                        mb: 1,
                    }}
                >
                    <BusinessIcon sx={{ fontSize: 24 }} />
                </IconButton>
                
                {/* Settings Icon */}
                <IconButton
                    sx={{
                        color: "white",
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        bgcolor: "transparent",
                        boxShadow: "0 0 10px rgba(147, 197, 253, 0.4), 0 0 20px rgba(147, 197, 253, 0.2)",
                        "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                    }}
                >
                    <SettingsIcon sx={{ fontSize: 24 }} />
                </IconButton>
            </Box>

        <Box
            suppressHydrationWarning
            sx={{
                display: "flex",
                height: "100vh",
                width: "100vw",
                bgcolor: "#f0f2f5",
                overflow: "hidden",
                position: "relative",
                pl: "60px", // Padding left để tránh bị che bởi fixed sidebar
            }}
        >
            {/* Sidebar */}
            <ChatSidebar
                conversations={listConversation?.data || []}
                isLoading={isLoadingConversations}
                selectedConversationId={selectedConversation?._id}
                onSelectConversation={(conv) => {
                    setSelectConversation(conv);
                    router.push(`/chat/${conv._id}`);
                }}
            />

            {/* Main Chat Area */}
            {selectedConversation ? (
                <AreaChatMessages
                    selectedConversation={selectedConversation}
                    userId={user?.id || ""}
                    userFullName={user?.fullName || ""}
                    userAvatar={user?.avatar || ""}
                    onVideoCall={() => initiateCall(selectedConversation.otherId, 'video')}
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
