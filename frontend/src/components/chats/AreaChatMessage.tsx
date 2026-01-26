"use client";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
    Box,
    Paper,
    Avatar,
    Typography,
    IconButton,
    TextField,
    Badge,
    CircularProgress,
    Dialog,
    DialogTitle,
    DialogContent,
    Tabs,
    Tab,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Menu,
    MenuItem,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import ForwardIcon from "@mui/icons-material/Forward";
import PushPinIcon from "@mui/icons-material/PushPin";
import CloseIcon from "@mui/icons-material/Close";
import SendIcon from "@mui/icons-material/Send";
import VideocamIcon from "@mui/icons-material/Videocam";
import CallIcon from "@mui/icons-material/Call";
import InfoIcon from "@mui/icons-material/Info";
import { EditMessagePayload, EmotionType, MessageEditedEvent, MessageReactedEvent, ReactMessagePayload } from "@/types/chat";
import { Popover } from "@mui/material";
import InsertPhotoIcon from "@mui/icons-material/InsertPhoto";
import EmojiEmotionsIcon from "@mui/icons-material/EmojiEmotions";
import AddCircleIcon from "@mui/icons-material/AddCircle";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ReplyIcon from "@mui/icons-material/Reply";
import { useChatByConversationId } from "@/queries/useChatQueries";
import { MessageResponse, SendMessagePayload } from "@/types/chat";
import { formatTime } from "@/utils/formatDate";
import { useSocket } from "@/contexts/SocketContext";
import { useQueryClient, InfiniteData } from "@tanstack/react-query";
import { QUERY_KEYS } from "@/constants/query-keys";
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import { MessagesResponse } from "@/services/chat.service";
import { useOnlineStatusStore, formatLastActiveDetailed } from "@/stores/useOnlineStatusStore";
import ChatInfoSidebar from "./ChatInfoSidebar";
import { getThemeById, ChatTheme } from "@/constants/chatThemes";
import { uploadService } from "@/services/upload.service";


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

const EMOJI_MAP: Record<EmotionType, string> = {
    LIKE: '👍',
    LOVE: '❤️',
    FUNNY: '😆',
    SAD: '😢',
    ANGRY: '😠',
    WOW: '😮',
};
const EMOJI_LIST: EmotionType[] = ['LIKE', 'LOVE', 'FUNNY', 'SAD', 'ANGRY', 'WOW'];

export default function AreaChatMessages({ selectedConversation, userId, userFullName, userAvatar, onVideoCall, onVoiceCall }: {
    selectedConversation: SelectedConversation,
    userId: string,
    userFullName: string,
    userAvatar: string,
    onVideoCall: () => void;
    onVoiceCall: () => void;
}) {
    const { socketChat, socketRelationship } = useSocket();
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
    const [editContent, setEditContent] = useState<string>('');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [quickReaction, setQuickReaction] = useState(selectedConversation.quickReaction || '👍');
    const [chatThemeId, setChatThemeId] = useState(selectedConversation.theme || 'default');
    const chatTheme = getThemeById(chatThemeId);
    const [reactionAnchor, setReactionAnchor] = useState<{
        element: HTMLElement | null;
        messageId: string | null;
    }>({ element: null, messageId: null });

    // State cho modal danh sách người react
    const [reactionDetailOpen, setReactionDetailOpen] = useState(false);
    const [selectedMessageReactions, setSelectedMessageReactions] = useState<{
        messageId: string;
        emotions: { userId: string; emotionType: EmotionType }[];
    } | null>(null);
    const [activeTab, setActiveTab] = useState<'ALL' | EmotionType>('ALL');
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    // State cho menu 3 chấm
    const [menuAnchor, setMenuAnchor] = useState<{
        element: HTMLElement | null;
        message: MessageResponse | null;
    }>({ element: null, message: null });

    // Track when menu was opened to check message edit/delete eligibility
    const [menuOpenTime, setMenuOpenTime] = useState<number>(0);

    const queryClient = useQueryClient();
    const virtuosoRef = useRef<VirtuosoHandle>(null);

    // State for quick reaction button press-hold
    const [quickReactionSize, setQuickReactionSize] = useState(24);
    const [isHoldingQuickReaction, setIsHoldingQuickReaction] = useState(false);
    const quickReactionIntervalRef = useRef<NodeJS.Timeout | null>(null);
    const quickReactionStartTimeRef = useRef<number>(0);
    const MIN_EMOJI_SIZE = 24;
    const MAX_EMOJI_SIZE = 64;

    // Get real-time online status - just read from store
    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);

    const {
        data: chatData,
        fetchPreviousPage,
        hasPreviousPage,
        isFetchingPreviousPage,
        isLoading
    } = useChatByConversationId(selectedConversation._id);

    const [newMessage, setNewMessage] = useState("");

    // Real-time status from store
    const otherUserStatus = useMemo(() => {
        const storeStatus = onlineUsers[selectedConversation.otherId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }
        return {
            isOnline: selectedConversation.status === 'online',
            lastActive: selectedConversation.lastActive
        };
    }, [onlineUsers, selectedConversation.otherId, selectedConversation.status, selectedConversation.lastActive]);

    // Status display text
    const statusText = useMemo(() => {
        if (otherUserStatus.isOnline) {
            return 'Đang hoạt động';
        }
        return formatLastActiveDetailed(otherUserStatus.lastActive);
    }, [otherUserStatus]);

    // Flatten all pages into single array of messages
    const pages = chatData?.pages;
    const allMessages = useMemo(() => {
        if (!pages) return [];
        const messages: MessageResponse[] = [];
        pages.forEach(page => {
            messages.push(...page.data);
        });
        return messages;
    }, [pages]);

    // Calculate firstItemIndex based on total older messages
    const firstItemIndex = useMemo(() => {
        if (!pages || pages.length <= 1) return 10000;
        const totalOlderMessages = pages
            .slice(0, -1)
            .reduce((sum, page) => sum + page.data.length, 0);
        return 10000 - totalOlderMessages;
    }, [pages]);
    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, isImage: boolean) => {
        const files = e.target.files;
        if (files) {
            setSelectedFiles(Array.from(files));
        }
    }

    const handleSendWithFile = async () => {
        if (!socketChat || selectedFiles.length === 0) return;

        setIsUploading(true);
        try {
            // Upload files to Cloudinary
            const uploadResults = await uploadService.uploadMultiple(selectedFiles);

            // Determine message type
            const type = uploadResults[0].mediaType === 'IMAGE' ? 'IMAGE' : 'FILE';

            // Send message with attachments
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type,
                content: newMessage || (type === 'IMAGE' ? '📷 Hình ảnh' : '📎 File đính kèm'),
                attachments: uploadResults.map(r => ({
                    url: r.url,
                    fileName: r.fileName,
                    fileSize: r.fileSize,
                    mediaType: r.mediaType,
                })),
            };

            socketChat.emit("message", payload);
            setNewMessage("");
            setSelectedFiles([]);
        } catch (error) {
            console.error('Upload failed:', error);
        } finally {
            setIsUploading(false);
        }
    };

    // Join conversation room and mark as read
    useEffect(() => {
        if (!socketChat || !selectedConversation._id) return;

        socketChat.emit("room", { conversationId: selectedConversation._id });

        // Mark conversation as read when opening
        socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });

        return () => {
            // No leave event in backend, just clean up
        };
    }, [socketChat, selectedConversation._id]);

    // Sync state when switching conversations
    useEffect(() => {
        setChatThemeId(selectedConversation.theme || 'default');
        setQuickReaction(selectedConversation.quickReaction || '👍');
    }, [selectedConversation._id, selectedConversation.theme, selectedConversation.quickReaction]);

    const handleCloseReactions = () => {
        setReactionAnchor({ element: null, messageId: null });
    };
    const handleReact = (emotionType: EmotionType) => {
        if (!socketChat || !reactionAnchor.messageId) return;
        const payload: ReactMessagePayload = {
            messageId: reactionAnchor.messageId,
            conversationId: selectedConversation._id,
            emotionType,
        };
        socketChat.emit('message:react', payload);
        handleCloseReactions();
    }
    const handleMessageReacted = useCallback((data: MessageReactedEvent) => {
        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) return oldData;
                const newPages = oldData.pages.map((page) => ({
                    ...page,
                    data: page.data.map((msg) =>
                        msg._id === data.messageId
                            ? { ...msg, emotions: data.emotions }
                            : msg
                    ),
                }));
                return { ...oldData, pages: newPages };
            }
        );
    }, [queryClient, selectedConversation._id]);

    const handleMessageEdited = useCallback((data: MessageEditedEvent) => {
        queryClient.setQueryData<InfiniteData<MessagesResponse>>(
            [QUERY_KEYS.CHATS, selectedConversation._id],
            (oldData) => {
                if (!oldData) return oldData;
                const newPages = oldData.pages.map((page) => ({
                    ...page,
                    data: page.data.map((msg) =>
                        msg._id === data.messageId
                            ? { ...msg, content: data.content, isEdited: true }
                            : msg
                    ),
                }));
                return { ...oldData, pages: newPages };
            }
        );
    }, [queryClient, selectedConversation._id]);

    const handleOpenReactions = (event: React.MouseEvent<HTMLElement>, messageId: string) => {
        setReactionAnchor({ element: event.currentTarget, messageId });
    };

    // Handlers cho modal chi tiết reactions
    const handleOpenReactionDetail = (message: MessageResponse) => {
        if (message.emotions && message.emotions.length > 0) {
            setSelectedMessageReactions({
                messageId: message._id,
                emotions: message.emotions,
            });
            setActiveTab('ALL');
            setReactionDetailOpen(true);
        }
    };

    const handleCloseReactionDetail = () => {
        setReactionDetailOpen(false);
        setSelectedMessageReactions(null);
    };

    // Handler để gỡ reaction
    const handleUnreact = (messageId: string) => {
        if (!socketChat) return;
        socketChat.emit('message:unreact', {
            messageId,
            conversationId: selectedConversation._id,
        });
        handleCloseReactionDetail();
    };
    // Listen for new messages
    useEffect(() => {
        if (!socketChat) return;

        const handleNewMessage = (msg: MessageResponse) => {
            // Only add if message belongs to this conversation
            if (msg.conversationId !== selectedConversation._id) return;

            // Mark conversation as read immediately when receiving new message in active conversation
            socketChat.emit("conversation:markRead", { conversationId: selectedConversation._id });

            queryClient.setQueryData<InfiniteData<MessagesResponse>>(
                [QUERY_KEYS.CHATS, selectedConversation._id],
                (oldData) => {
                    if (!oldData) {
                        return {
                            pages: [{ data: [msg], pagination: { page: 1, limit: 15, total: 1, hasMore: false } }],
                            pageParams: [undefined],
                        };
                    }

                    // Check if message already exists (prevent duplicates)
                    const messageExists = oldData.pages.some(page =>
                        page.data.some(m => m._id === msg._id)
                    );
                    if (messageExists) return oldData;

                    // Add to the LAST page (most recent messages)
                    const newPages = [...oldData.pages];
                    const lastIndex = newPages.length - 1;
                    newPages[lastIndex] = {
                        ...newPages[lastIndex],
                        data: [...newPages[lastIndex].data, msg],
                    };
                    return {
                        ...oldData,
                        pages: newPages,
                    };
                }
            );
            // Scroll to bottom when new message
            setTimeout(() => {
                virtuosoRef.current?.scrollToIndex({
                    index: 'LAST',
                    behavior: 'smooth',
                });
            }, 100);
        };

        // Listen for quick reaction updates
        const handleQuickReactionUpdated = (data: { conversationId: string; quickReactionEmoji: string }) => {
            if (data.conversationId === selectedConversation._id) {
                setQuickReaction(data.quickReactionEmoji);
            }
        };

        // Listen for theme updates
        const handleThemeUpdated = (data: { conversationId: string; themeId: string }) => {
            if (data.conversationId === selectedConversation._id) {
                setChatThemeId(data.themeId);
            }
        };

        socketChat.on("message:new", handleNewMessage);
        socketChat.on("message:reacted", handleMessageReacted);
        socketChat.on("message:edited", handleMessageEdited);
        socketChat.on("conversation:quickReactionUpdated", handleQuickReactionUpdated);
        socketChat.on("conversation:themeUpdated", handleThemeUpdated);

        return () => {
            socketChat.off("message:new", handleNewMessage);
            socketChat.off("message:reacted", handleMessageReacted);
            socketChat.off("message:edited", handleMessageEdited);
            socketChat.off("conversation:quickReactionUpdated", handleQuickReactionUpdated);
            socketChat.off("conversation:themeUpdated", handleThemeUpdated);
        };
    }, [socketChat, selectedConversation._id, queryClient, handleMessageReacted, handleMessageEdited]);

    // Load more messages when scrolling to top
    const handleStartReached = useCallback(() => {
        if (hasPreviousPage && !isFetchingPreviousPage) {
            fetchPreviousPage();
        }
    }, [hasPreviousPage, isFetchingPreviousPage, fetchPreviousPage]);

    const handleSendMessage = () => {
        if (newMessage.trim() && socketChat) {
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'TEXT',
                content: newMessage,
            };
            socketChat.emit("message", payload);
            setNewMessage("");
        }
    };

    // Menu handlers
    const handleOpenMenu = (event: React.MouseEvent<HTMLElement>, message: MessageResponse) => {
        setMenuAnchor({ element: event.currentTarget, message });
        // Use new Date().getTime() to avoid React Compiler warning about Date.now()
        setMenuOpenTime(new Date().getTime());
    };

    const handleCloseMenu = () => {
        setMenuAnchor({ element: null, message: null });
        setMenuOpenTime(0);
    };

    // Check if message can be edited/deleted (within 15 minutes)
    const canEditOrDelete = useMemo(() => {
        if (!menuAnchor.message || menuOpenTime === 0) return false;
        const messageTime = new Date(menuAnchor.message.createdAt).getTime();
        return (menuOpenTime - messageTime) < 15 * 60 * 1000;
    }, [menuAnchor.message, menuOpenTime]);

    const handleStartEdit = (message: MessageResponse) => {
        if (message.senderId.toString() !== userId) return;
        setEditingMessageId(message._id);
        setEditContent(message.content);
        handleCloseMenu();
    }
    const handleCancelEdit = () => {
        setEditingMessageId(null);
        setEditContent("");
    }
    const handleSaveEdit = () => {
        if (!socketChat || !editingMessageId || !editContent.trim()) return;

        const payload: EditMessagePayload = {
            messageId: editingMessageId,
            conversationId: selectedConversation._id,
            content: editContent.trim(),
        }

        socketChat.emit("message:edit", payload);
        handleCancelEdit()
    }

    // Handler for quick reaction change
    const handleQuickReactionChange = (emoji: string) => {
        if (!socketChat) return;
        socketChat.emit('conversation:changeQuickReaction', {
            conversationId: selectedConversation._id,
            quickReactionEmoji: emoji,
        });
        setQuickReaction(emoji);
    };

    // Handler for theme change
    const handleThemeChange = (themeId: string) => {
        if (!socketChat) return;
        socketChat.emit('conversation:changeTheme', {
            conversationId: selectedConversation._id,
            themeId: themeId,
        });
        setChatThemeId(themeId);
    };

    // Press-hold handlers for quick reaction button
    const handleQuickReactionStart = () => {
        setIsHoldingQuickReaction(true);
        quickReactionStartTimeRef.current = Date.now();
        setQuickReactionSize(MIN_EMOJI_SIZE);

        // Grow emoji while holding
        quickReactionIntervalRef.current = setInterval(() => {
            const elapsed = Date.now() - quickReactionStartTimeRef.current;
            // Grow from MIN to MAX over 1.5 seconds
            const newSize = Math.min(
                MAX_EMOJI_SIZE,
                MIN_EMOJI_SIZE + (elapsed / 1500) * (MAX_EMOJI_SIZE - MIN_EMOJI_SIZE)
            );
            setQuickReactionSize(newSize);
        }, 50);
    };

    const handleQuickReactionEnd = () => {
        if (!isHoldingQuickReaction) return;

        // Clear interval
        if (quickReactionIntervalRef.current) {
            clearInterval(quickReactionIntervalRef.current);
            quickReactionIntervalRef.current = null;
        }

        // Calculate final size based on hold time
        const finalSize = Math.round(quickReactionSize);

        // Send the quick reaction as EMOJI type message
        if (socketChat) {
            const payload: SendMessagePayload = {
                conversationId: selectedConversation._id,
                senderId: userId,
                type: 'EMOJI',
                content: quickReaction,
                emojiSize: finalSize,
            };
            socketChat.emit("message", payload);
        }

        // Reset state
        setIsHoldingQuickReaction(false);
        setQuickReactionSize(MIN_EMOJI_SIZE);
    };

    // Cleanup interval on unmount
    useEffect(() => {
        return () => {
            if (quickReactionIntervalRef.current) {
                clearInterval(quickReactionIntervalRef.current);
            }
        };
    }, []);

    // Header component showing loading when fetching older messages
    const Header = () => {
        if (isFetchingPreviousPage) {
            return (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                    <CircularProgress size={24} />
                </Box>
            );
        }
        if (!hasPreviousPage && allMessages.length > 0) {
            return (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                        Đã hiển thị tất cả tin nhắn
                    </Typography>
                </Box>
            );
        }
        return null;
    };


    return (
        <Box sx={{ display: "flex", height: "100vh", flex: 1 }}>
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    bgcolor: "white",
                    height: "100vh",
                }}
            >
                {/* Chat Header */}
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        p: 2,
                        borderBottom: "1px solid #e4e6eb",
                        bgcolor: "white",
                    }}
                >
                    <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                        <Badge
                            overlap="circular"
                            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                            variant="dot"
                            sx={{
                                "& .MuiBadge-badge": {
                                    backgroundColor: otherUserStatus.isOnline ? "#31a24c" : "none",
                                    border: "2px solid white",
                                    display: otherUserStatus.isOnline ? "block" : "none",
                                    width: 15,
                                    borderRadius: '50%',
                                    height: 15,
                                },
                            }}
                        >
                            <Avatar src={selectedConversation.avatar} sx={{ width: 40, height: 40 }} />
                        </Badge>
                        <Box>
                            <Typography fontWeight={600} fontSize={15} color="#050505">
                                {selectedConversation.nickname || selectedConversation.fullName}
                            </Typography>
                            <Typography
                                variant="body2"
                                fontSize={12}
                                color={otherUserStatus.isOnline ? "#31a24c" : "#65676b"}
                            >
                                {statusText}
                            </Typography>
                        </Box>
                    </Box>
                    <Box sx={{ display: "flex", gap: 1 }}>
                        <IconButton
                            size="small"
                            onClick={onVoiceCall}
                            sx={{
                                color: "#1877f2",
                                bgcolor: "#f0f2f5",
                                "&:hover": { bgcolor: "#e4e6eb" },
                            }}
                        >
                            <CallIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            onClick={onVideoCall}
                            sx={{
                                color: "#1877f2",
                                bgcolor: "#f0f2f5",
                                "&:hover": { bgcolor: "#e4e6eb" },
                            }}
                        >
                            <VideocamIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            onClick={() => setSidebarOpen(!sidebarOpen)}
                            sx={{
                                color: sidebarOpen ? "white" : "#1877f2",
                                bgcolor: sidebarOpen ? "#1877f2" : "#f0f2f5",
                                "&:hover": { bgcolor: sidebarOpen ? "#1565c0" : "#e4e6eb" },
                            }}
                        >
                            <InfoIcon fontSize="small" />
                        </IconButton>
                    </Box>
                </Box>

                {/* Messages Area with Virtuoso */}
                <Box sx={{ flex: 1, overflow: "hidden", background: chatTheme.background }}>
                    {isLoading ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <Virtuoso
                            key={selectedConversation._id}
                            ref={virtuosoRef}
                            style={{ height: '100%' }}
                            data={allMessages}
                            firstItemIndex={firstItemIndex}
                            initialTopMostItemIndex={allMessages.length - 1}
                            followOutput="smooth"
                            startReached={handleStartReached}
                            components={{
                                Header,
                            }}
                            itemContent={(index, message) => {
                                const actualIndex = index - firstItemIndex;
                                const isOwn = message.senderId === userId;
                                const showAvatar = actualIndex === 0 || (allMessages[actualIndex - 1]?.senderId !== message.senderId);

                                // SYSTEM message - centered, no avatar, no background
                                if (message.type === 'SYSTEM') {
                                    return (
                                        <Box
                                            key={message._id}
                                            sx={{
                                                display: "flex",
                                                justifyContent: "center",
                                                px: 2,
                                                py: 1,
                                            }}
                                        >
                                            <Typography
                                                fontSize={13}
                                                color="#65676b"
                                                sx={{
                                                    textAlign: 'center',
                                                    fontStyle: 'italic',
                                                }}
                                            >
                                                {message.content}
                                            </Typography>
                                        </Box>
                                    );
                                }
                                {
                                    message.type === 'IMAGE' && message.attachments?.map((att, idx) => (
                                        <Box key={idx} sx={{ maxWidth: 300, borderRadius: 2, overflow: 'hidden' }}>
                                            <img src={att.url} alt={att.fileName} style={{ width: '100%' }} />
                                        </Box>
                                    ))
                                }
                                {
                                    message.type === 'FILE' && message.attachments?.map((att, idx) => (
                                        <Box key={idx} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            {/* <AttachFileIcon /> */}
                                            <a href={att.url} target="_blank" rel="noopener noreferrer">
                                                {att.fileName} ({(att.fileSize / 1024).toFixed(1)} KB)
                                            </a>
                                        </Box>
                                    ))
                                }

                                return (
                                    <Box
                                        key={message._id}
                                        sx={{
                                            display: "flex",
                                            justifyContent: isOwn ? "flex-end" : "flex-start",
                                            alignItems: "start",
                                            px: 2,
                                            py: 0.5,
                                            gap: 1,
                                        }}
                                    >
                                        {!isOwn && (
                                            <Avatar
                                                src={selectedConversation.avatar}
                                                sx={{
                                                    width: 28,
                                                    height: 28,
                                                    visibility: showAvatar ? "visible" : "hidden",
                                                    mt: 0.5,
                                                }}
                                            />
                                        )}
                                        <Box
                                            sx={{
                                                maxWidth: "60%",
                                                display: "flex",
                                                flexDirection: "row",
                                                alignItems: "center",
                                            }}
                                        >
                                            {/* {isOwn &&
                                            <Typography
                                                variant="caption"
                                                color="#65676b"
                                                fontSize={11}
                                                sx={{ mt: 0.5, px: 1 }}
                                            >
                                                {formatTime(message.createdAt)}
                                            </Typography>
                                        } */}
                                            {/* <Paper
                                            sx={{
                                                p: 1.5,
                                                bgcolor: isOwn ? "#1877f2" : "#f0f2f5",
                                                color: isOwn ? "white" : "#050505",
                                                borderRadius: 4,
                                                wordBreak: "break-word",
                                                boxShadow: "none",
                                            }}
                                        >
                                            <Typography fontSize={15}>{message.content}</Typography>
                                        </Paper> */}
                                            <Box sx={{ position: 'relative', display: 'flex', flexDirection: isOwn ? 'row' : 'row-reverse', alignItems: 'center', gap: 0.5 }}>
                                                {/* 3-Action box - show on hover */}
                                                <Box
                                                    sx={{
                                                        display: 'flex',
                                                        flexDirection: isOwn ? 'row' : 'row-reverse',
                                                        alignItems: 'center',
                                                        gap: 0.25,
                                                        opacity: 0,
                                                        '.MuiBox-root:hover > &': { opacity: 1 },
                                                        transition: 'opacity 0.15s',
                                                    }}
                                                >
                                                    <IconButton
                                                        size="small"
                                                        sx={{ p: 0.5, color: '#65676b' }}
                                                        onClick={(e) => handleOpenMenu(e, message)}
                                                    >
                                                        <MoreVertIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                    <IconButton size="small" sx={{ p: 0.5, color: '#65676b' }}>
                                                        <ReplyIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                    <IconButton
                                                        size="small"
                                                        onClick={(e) => handleOpenReactions(e, message._id)}
                                                        sx={{ p: 0.5, color: '#65676b' }}
                                                    >
                                                        <EmojiEmotionsIcon sx={{ fontSize: 18 }} />
                                                    </IconButton>
                                                </Box>
                                                {message.emotions && message.emotions.length > 0 && (
                                                    <Box
                                                        onClick={() => handleOpenReactionDetail(message)}
                                                        sx={{
                                                            position: 'absolute',
                                                            bottom: 25,
                                                            [isOwn ? 'left' : 'right']: 75,
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            bgcolor: 'white',
                                                            borderRadius: 3,
                                                            px: 0.5,
                                                            py: 0.25,
                                                            boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
                                                            cursor: 'pointer',
                                                            '&:hover': { boxShadow: '0 2px 6px rgba(0,0,0,0.2)' },
                                                        }}
                                                    >
                                                        {/* Stacked emoji icons */}
                                                        <Box sx={{ display: 'flex', position: 'relative', height: 18 }}>
                                                            {Object.keys(
                                                                message.emotions.reduce((acc, e) => {
                                                                    acc[e.emotionType] = true;
                                                                    return acc;
                                                                }, {} as Record<string, boolean>)
                                                            ).slice(0, 3).map((type, index) => (
                                                                <Box
                                                                    key={type}
                                                                    sx={{
                                                                        position: index === 0 ? 'relative' : 'absolute',
                                                                        left: index === 0 ? 0 : index * 10,
                                                                        fontSize: 14,
                                                                        zIndex: 3 - index,
                                                                        bgcolor: 'white',
                                                                        borderRadius: '50%',
                                                                        lineHeight: 1,
                                                                    }}
                                                                >
                                                                    {EMOJI_MAP[type as EmotionType]}
                                                                </Box>
                                                            ))}
                                                        </Box>

                                                    </Box>
                                                )}
                                                {/* Message content */}
                                                <Box
                                                    sx={{
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: isOwn ? 'flex-end' : 'flex-start',
                                                        justifyContent: 'flex-start'
                                                    }}
                                                >
                                                    {message.type === 'EMOJI' ? (
                                                        // EMOJI type - display emoji only, no bubble
                                                        <Box
                                                            sx={{
                                                                fontSize: message.emojiSize || 24,
                                                                lineHeight: 1,
                                                                userSelect: 'none',
                                                            }}
                                                        >
                                                            {message.content}
                                                        </Box>
                                                    ) : (
                                                        // Normal message with bubble
                                                        <Paper
                                                            sx={{
                                                                p: 1.5,
                                                                bgcolor: isOwn ? chatTheme.messageBgOwn : chatTheme.messageBgOther,
                                                                color: isOwn ? "white" : "#050505",
                                                                borderRadius: 4,
                                                                wordBreak: "break-word",
                                                                boxShadow: "none",
                                                                border: editingMessageId === message._id ? '2px solid #1877f2' : 'none',
                                                                width: 'fit-content',
                                                            }}
                                                        >
                                                            <Typography fontSize={15}>{message.content}</Typography>
                                                        </Paper>
                                                    )}
                                                    <Typography
                                                        variant="caption"
                                                        sx={{
                                                            color: '#65676b',
                                                            fontSize: 11,
                                                            display: 'block',
                                                            textAlign: isOwn ? 'left' : 'right',
                                                            width: "100%",
                                                            mt: message.type === 'EMOJI' ? 0.5 : 2,
                                                        }}
                                                    >
                                                        {formatTime(message.createdAt)}
                                                        {message.isEdited && ' · Đã chỉnh sửa'}
                                                    </Typography>
                                                </Box>

                                            </Box>
                                        </Box>
                                    </Box>
                                );
                            }}
                        />
                    )}
                </Box>
                {/* Reaction Emoji Picker Popover */}
                <Popover
                    open={Boolean(reactionAnchor.element)}
                    anchorEl={reactionAnchor.element}
                    onClose={handleCloseReactions}
                    anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                    transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                    slotProps={{
                        paper: {
                            sx: {
                                borderRadius: 5,
                                p: 0.5,
                                display: 'flex',
                                gap: 0.5,
                                boxShadow: '0 2px 12px rgba(0,0,0,0.15)',
                                bgcolor: '#242526',
                            },
                        },
                    }}
                >
                    {EMOJI_LIST.map((type) => {
                        // Check if user already reacted with this emoji
                        const currentMessage = allMessages.find(m => m._id === reactionAnchor.messageId);
                        const isSelected = currentMessage?.emotions?.some(
                            e => e.userId === userId && e.emotionType === type
                        );

                        return (
                            <IconButton
                                key={type}
                                size="small"
                                onClick={() => handleReact(type)}
                                sx={{
                                    fontSize: 24,
                                    p: 0.75,
                                    borderRadius: '50%',
                                    bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'transparent',
                                    // boxShadow: isSelected ? '0 0 0 2px rgba(201, 201, 201, 1)' : 'none',
                                    '&:hover': {
                                        // transform: 'scale(1.2)',
                                        bgcolor: isSelected ? 'rgba(238, 237, 237, 0.1)' : 'rgba(255,255,255,0.1)',
                                    },
                                    transition: 'all 0.15s',
                                    color: "white"
                                }}
                            >
                                {EMOJI_MAP[type]}
                            </IconButton>
                        );
                    })}
                </Popover>

                {/* Message Action Menu */}
                <Menu
                    anchorEl={menuAnchor.element}
                    open={Boolean(menuAnchor.element)}
                    onClose={handleCloseMenu}
                    anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
                    transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
                    PaperProps={{
                        sx: {
                            borderRadius: 2,
                            boxShadow: '0 2px 12px rgba(0,0,0,0.15)',
                            minWidth: 150,
                            bgcolor: "white"
                        }
                    }}
                >
                    {menuAnchor.message?.senderId === userId && menuAnchor.message?.type !== 'EMOJI' && canEditOrDelete && (
                        <MenuItem onClick={() => menuAnchor.message && handleStartEdit(menuAnchor.message)}>
                            <EditIcon sx={{ fontSize: 18, mr: 1.5, color: '#65676b' }} />
                            Chỉnh sửa
                        </MenuItem>
                    )}
                    {menuAnchor.message?.senderId === userId && canEditOrDelete && (
                        <MenuItem onClick={handleCloseMenu}>
                            <DeleteIcon sx={{ fontSize: 18, mr: 1.5, color: '#65676b' }} />
                            Thu hồi
                        </MenuItem>
                    )}
                    <MenuItem onClick={handleCloseMenu}>
                        <ForwardIcon sx={{ fontSize: 18, mr: 1.5, color: '#65676b' }} />
                        Chuyển tiếp
                    </MenuItem>
                    <MenuItem onClick={handleCloseMenu}>
                        <PushPinIcon sx={{ fontSize: 18, mr: 1.5, color: '#65676b' }} />
                        Ghim
                    </MenuItem>
                </Menu>

                {/* Reaction Detail Modal - Dark Mode */}
                <Dialog
                    open={reactionDetailOpen}
                    onClose={handleCloseReactionDetail}
                    maxWidth="xs"
                    fullWidth
                    PaperProps={{
                        sx: {
                            borderRadius: 3,
                            bgcolor: 'white',
                            color: '#424242ff',
                        }
                    }}
                >
                    <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 0, color: '#424242ff' }}>
                        <Typography fontWeight={600} color="#424242ff">Cảm xúc về tin nhắn</Typography>
                        <IconButton size="small" onClick={handleCloseReactionDetail} sx={{ color: '#424242ff' }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </DialogTitle>

                    <DialogContent sx={{ pt: 1, bgcolor: "white" }}>
                        {selectedMessageReactions && (
                            <>
                                {/* Tabs */}
                                <Tabs
                                    value={activeTab}
                                    onChange={(_, newValue) => setActiveTab(newValue)}
                                    variant="scrollable"
                                    scrollButtons="auto"
                                    sx={{
                                        minHeight: 40,
                                        borderBottom: '1px solid #3e4042',
                                        '& .MuiTab-root': {
                                            minHeight: 40,
                                            textTransform: 'none',
                                            color: '#424242ff',
                                            '&.Mui-selected': { color: '#2d88ff' },
                                        },
                                        '& .MuiTabs-indicator': { bgcolor: '#2d88ff' },
                                    }}
                                >
                                    <Tab
                                        value="ALL"
                                        label={`Tất cả ${selectedMessageReactions.emotions.length}`}
                                    />
                                    {Object.entries(
                                        selectedMessageReactions.emotions.reduce((acc, e) => {
                                            acc[e.emotionType] = (acc[e.emotionType] || 0) + 1;
                                            return acc;
                                        }, {} as Record<string, number>)
                                    ).map(([type, count]) => (
                                        <Tab
                                            key={type}
                                            value={type}
                                            label={
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                    <span>{EMOJI_MAP[type as EmotionType]}</span>
                                                    <span>{count}</span>
                                                </Box>
                                            }
                                        />
                                    ))}
                                </Tabs>

                                {/* User list */}
                                <List sx={{ pt: 1 }}>
                                    {selectedMessageReactions.emotions
                                        .filter(e => activeTab === 'ALL' || e.emotionType === activeTab)
                                        .map((emotion, index) => (
                                            <ListItem
                                                key={`${emotion.userId}-${index}`}
                                                sx={{
                                                    padding: 1,
                                                    cursor: emotion.userId === userId ? 'pointer' : 'default',
                                                    borderRadius: 2,

                                                    '&:hover': emotion.userId === userId ? { bgcolor: 'rgba(228, 228, 228, 0.5)' } : {},
                                                }}
                                                onClick={() => {
                                                    if (emotion.userId === userId && selectedMessageReactions) {
                                                        handleUnreact(selectedMessageReactions.messageId);
                                                    }
                                                }}
                                                secondaryAction={
                                                    <Typography fontSize={20}>
                                                        {EMOJI_MAP[emotion.emotionType]}
                                                    </Typography>
                                                }
                                            >
                                                <ListItemAvatar>
                                                    <Avatar
                                                        src={emotion.userId === userId ? undefined : selectedConversation.avatar}
                                                        sx={{ width: 36, height: 36 }}
                                                    />
                                                </ListItemAvatar>
                                                <ListItemText
                                                    primary={
                                                        <Typography fontSize={14} fontWeight={500} color="#424242ff">
                                                            {emotion.userId === userId
                                                                ? 'Bạn'
                                                                : selectedConversation.fullName}
                                                        </Typography>
                                                    }
                                                    secondary={
                                                        emotion.userId === userId ? (
                                                            <Typography fontSize={12} color="#b0b3b8">
                                                                Nhấp để gỡ
                                                            </Typography>
                                                        ) : null
                                                    }
                                                />
                                            </ListItem>
                                        ))}
                                </List>
                            </>
                        )}
                    </DialogContent>
                </Dialog>

                {/* Input Area */}
                <Box
                    sx={{
                        p: 2,
                        bgcolor: "white",
                        borderTop: "1px solid #e4e6eb",
                    }}
                >
                    {/* Input ẩn cho file và ảnh */}
                    <input
                        type="file"
                        ref={fileInputRef}
                        hidden
                        multiple
                        onChange={(e) => handleFileSelect(e, false)}
                    />
                    <input
                        type="file"
                        ref={imageInputRef}
                        hidden
                        multiple
                        accept="image/*"
                        onChange={(e) => handleFileSelect(e, true)}
                    />
                    <IconButton
                        size="small"
                        sx={{ color: "#1877f2" }}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <AddCircleIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                        size="small"
                        sx={{ color: "#1877f2" }}
                        onClick={() => imageInputRef.current?.click()}
                    >
                        <InsertPhotoIcon fontSize="small" />
                    </IconButton>
                    {/* Edit mode header */}
                    {editingMessageId && (
                        <Box sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            bgcolor: '#e7f3ff',
                            borderRadius: 2,
                            px: 2,
                            py: 1,
                            mb: 1,
                        }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <EditIcon sx={{ fontSize: 16, color: '#1877f2' }} />
                                <Typography fontSize={13} color="#1877f2" fontWeight={500}>
                                    Chỉnh sửa tin nhắn
                                </Typography>
                            </Box>
                            <IconButton size="small" onClick={handleCancelEdit}>
                                <CloseIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                        </Box>
                    )}
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1,
                            bgcolor: "#f0f2f5",
                            borderRadius: 5,
                            px: 2,
                            py: 1,
                            border: editingMessageId ? '2px solid #1877f2' : 'none',
                        }}
                    >
                        {!editingMessageId && (
                            <>
                                <IconButton size="small" sx={{ color: "#1877f2" }}>
                                    <AddCircleIcon fontSize="small" />
                                </IconButton>
                                <IconButton size="small" sx={{ color: "#1877f2" }}>
                                    <InsertPhotoIcon fontSize="small" />
                                </IconButton>
                            </>
                        )}
                        <TextField
                            fullWidth
                            multiline
                            maxRows={4}
                            placeholder={editingMessageId ? "Nhập nội dung mới..." : "Aa"}
                            value={editingMessageId ? editContent : newMessage}
                            onChange={(e) => editingMessageId ? setEditContent(e.target.value) : setNewMessage(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    if (editingMessageId) {
                                        handleSaveEdit();
                                    } else {
                                        handleSendMessage();
                                    }
                                }
                            }}
                            variant="standard"
                            InputProps={{
                                disableUnderline: true,
                                sx: {
                                    color: "#050505",
                                    fontSize: "15px",
                                    "& .MuiInputBase-input": {
                                        py: 0.5,
                                    },
                                    "&::placeholder": {
                                        color: "#65676b",
                                        opacity: 1,
                                    },
                                },
                            }}
                        />
                        {!editingMessageId && (
                            <IconButton size="small" sx={{ color: "#1877f2" }}>
                                <EmojiEmotionsIcon fontSize="small" />
                            </IconButton>
                        )}
                        {editingMessageId ? (
                            <IconButton onClick={handleSaveEdit} size="small" sx={{ color: "#1877f2" }}>
                                <CheckCircleIcon fontSize="small" />
                            </IconButton>
                        ) : newMessage.trim() ? (
                            <IconButton onClick={handleSendMessage} size="small" sx={{ color: "#1877f2" }}>
                                <SendIcon fontSize="small" />
                            </IconButton>
                        ) : (
                            // Quick Reaction Button with press-hold functionality
                            <IconButton
                                size="small"
                                onMouseDown={handleQuickReactionStart}
                                onMouseUp={handleQuickReactionEnd}
                                onMouseLeave={handleQuickReactionEnd}
                                onTouchStart={handleQuickReactionStart}
                                onTouchEnd={handleQuickReactionEnd}
                                sx={{
                                    color: "white",
                                    p: 0.5,
                                    transition: isHoldingQuickReaction ? 'none' : 'all 0.2s ease',
                                    transform: isHoldingQuickReaction ? `scale(${quickReactionSize / MIN_EMOJI_SIZE})` : 'scale(1)',
                                    '&:hover': {
                                        bgcolor: 'transparent',
                                    },
                                }}
                            >
                                <Box
                                    sx={{
                                        fontSize: MIN_EMOJI_SIZE,
                                        lineHeight: 1,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        userSelect: 'none',
                                    }}
                                >
                                    {quickReaction}
                                </Box>
                            </IconButton>
                        )}
                    </Box>
                </Box>
            </Box>

            {/* Chat Info Sidebar */}
            <ChatInfoSidebar
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                conversation={selectedConversation}
                currentQuickReaction={quickReaction}
                onQuickReactionChange={handleQuickReactionChange}
                currentTheme={chatThemeId}
                onThemeChange={handleThemeChange}
                userId={userId}
                userFullName={userFullName}
                userAvatar={userAvatar}
                socketChat={socketChat}
                socketRelationship={socketRelationship}
                isMuted={selectedConversation.isMuted}
            />
        </Box>
    );
}
