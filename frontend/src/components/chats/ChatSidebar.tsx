'use client';

import React, { useState, useMemo } from 'react';
import {
    Box,
    Avatar,
    Typography,
    IconButton,
    TextField,
    InputAdornment,
    List,
    ListItemButton,
    ListItemAvatar,
    ListItemText,
    Badge,
    Tabs,
    Tab,
    Menu,
    MenuItem,
} from '@mui/material';
import {
    Search as SearchIcon,
    GroupAddOutlined as GroupAddOutlinedIcon,
    VpnKey as VpnKeyIcon,
    MoreHoriz as MoreHorizIcon,
    PushPin as PushPinIcon,
    Delete as DeleteIcon,
    DeleteSweep as DeleteSweepIcon,
    CloudOutlined as CloudOutlinedIcon,
} from '@mui/icons-material';
import { useAuthStore } from '@/stores/useAuthStore';
import { formatTime } from '@/utils/formatDate';
import { ConversationResponseData } from '@/types/conversation';
import { useOnlineStatusStore } from '@/stores/useOnlineStatusStore';
import { conversationService } from '@/services/conversation.service';
import { useRouter } from 'next/navigation';
import { useSocket } from '@/contexts/SocketContext';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/constants/query-keys';
import { toast } from 'sonner';
import CreateGroupDialog from "@/components/shared/CreateGroupDialog";
import { getAvatarFallback, normalizeAvatarUrl } from '@/utils/avatarFallback';
import { useAiStore } from "@/stores/useAiStore";

interface ChatSidebarProps {
    conversations: ConversationResponseData[];
    isLoading: boolean;
    selectedConversationId?: string;
    onSelectConversation: (conversation: ConversationResponseData) => void;
}

export default function ChatSidebar({
    conversations,
    isLoading,
    selectedConversationId,
    onSelectConversation,
}: ChatSidebarProps) {
    const user = useAuthStore((state) => state.user);
    const router = useRouter();
    const { socketChat, isConnected } = useSocket();
    const queryClient = useQueryClient();
    const thinkingConversations = useAiStore(state => state.thinkingConversations);
    const [createGroupDialogOpen, setCreateGroupDialogOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [tabValue, setTabValue] = useState(0); // 0: Tất cả, 1: Chưa đọc, 2: Đã đọc

    // Context menu state for conversation actions
    const [contextMenu, setContextMenu] = useState<{
        mouseX: number;
        mouseY: number;
        conversation: ConversationResponseData | null;
    } | null>(null);

    // Online status store - just read, don't subscribe to socket here
    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);
    // We don't manually initialize from potentially stale DB status anymore.
    // The SocketContext refreshOnlineUsers will populate the online list accurately.

    const filteredConversations = useMemo(() => {
        const lowerSearch = searchQuery.toLowerCase();

        let result = conversations.filter((conversation) => {
            if (conversation.isDeleted) return false;

            const myParticipant = conversation.participants?.find(
                (participant) => participant.user._id === user?.id
            );

            if (!myParticipant || myParticipant.kickedAt || myParticipant.leftAt) {
                return false;
            }

            // Tab "Chưa đọc"
            if (tabValue === 1) {
                const unreadForUser =
                    typeof conversation.unreadCount === 'number'
                        ? conversation.unreadCount
                        : conversation.unreadCount?.[user?.id || ''] ?? 0;
                if (!unreadForUser) return false;
            }

            // Tab "Đã đọc" - chỉ hiển thị conversation đã đọc
            if (tabValue === 2) {
                const unreadForUser =
                    typeof conversation.unreadCount === 'number'
                        ? conversation.unreadCount
                        : conversation.unreadCount?.[user?.id || ''] ?? 0;
                if (unreadForUser > 0) return false;
            }

            if (conversation.type === 'DIRECT') {
                const otherParticipant = conversation.participants.find(
                    (p) => p.user._id !== user?.id
                );
                const chatUser = otherParticipant?.user;
                const nickname = otherParticipant?.nickname;
                const fullName = (!nickname || nickname === '')
                    ? `${chatUser?.firstName || ''} ${chatUser?.lastName || ''}`.toLowerCase()
                    : nickname.toLowerCase();
                return fullName.includes(lowerSearch);
            }

            if (conversation.type === 'GROUP') {
                const groupName = conversation.nickname?.toLowerCase() || 'nhóm chat';
                return groupName.includes(lowerSearch);
            }

            // CHATBOT, ALONE - show always (filter by nickname)
            if (conversation.type === 'CHATBOT' || conversation.type === 'ALONE') {
                if (conversation.type === 'ALONE') {
                    return 'my document'.includes(lowerSearch);
                }
                const convName = conversation.nickname?.toLowerCase() || '';
                return convName.includes(lowerSearch);
            }

            return false;
        });

        const referenceOrder = new Map<string, number>();
        conversations.forEach((conversation, index) => {
            referenceOrder.set(conversation._id, index);
        });

        result = result.sort((a, b) => {
            // Get current user's participant data
            const aParticipant = a.participants.find(p => p.user._id === user?.id);
            const bParticipant = b.participants.find(p => p.user._id === user?.id);

            // Pinned conversations come first
            const aIsPinned = aParticipant?.isPinned ? 1 : 0;
            const bIsPinned = bParticipant?.isPinned ? 1 : 0;
            if (aIsPinned !== bIsPinned) {
                return bIsPinned - aIsPinned;
            }

            // Keep pinned conversations in their existing relative order.
            if (aIsPinned && bIsPinned) {
                const aRef = referenceOrder.get(a._id) ?? Number.MAX_SAFE_INTEGER;
                const bRef = referenceOrder.get(b._id) ?? Number.MAX_SAFE_INTEGER;
                if (aRef !== bRef) {
                    return aRef - bRef;
                }
            }

            // Then sort by last message time
            const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
            const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
            return timeB - timeA;
        });

        return result;
    }, [conversations, searchQuery, tabValue, user?.id]);

    // Context menu handlers
    const handleContextMenu = (event: React.MouseEvent, conversation: ConversationResponseData) => {
        event.preventDefault();
        setContextMenu({
            mouseX: event.clientX - 2,
            mouseY: event.clientY - 4,
            conversation,
        });
    };

    const handleCloseContextMenu = () => {
        setContextMenu(null);
    };

    const handlePinConversation = () => {
        if (!socketChat || !contextMenu?.conversation) return;

        const conv = contextMenu.conversation;
        const myParticipant = conv.participants.find(p => p.user._id === user?.id);
        const isPinned = myParticipant?.isPinned;

        const event = isPinned ? 'conversation:unpin' : 'conversation:pin';
        socketChat.emit(event, { conversationId: conv._id }, (response: { success: boolean; error?: string }) => {
            if (response.success) {
                toast.success(isPinned ? 'Đã bỏ ghim hội thoại' : 'Đã ghim hội thoại');
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATIONS] });
            } else {
                toast.error(response.error || 'Thao tác thất bại');
            }
        });
        handleCloseContextMenu();
    };

    const handleDeleteConversation = () => {
        if (!socketChat || !contextMenu?.conversation) return;

        socketChat.emit('conversation:delete', { conversationId: contextMenu.conversation._id }, (response: { success: boolean; error?: string }) => {
            if (response.success) {
                toast.success('Đã xóa hội thoại');
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATIONS] });
            } else {
                toast.error(response.error || 'Không thể xóa hội thoại');
            }
        });
        handleCloseContextMenu();
    };

    const handleDeleteHistory = () => {
        if (!socketChat || !contextMenu?.conversation) return;

        socketChat.emit('conversation:deleteHistory', { conversationId: contextMenu.conversation._id }, (response: { success: boolean; error?: string }) => {
            if (response.success) {
                toast.success('Đã xóa lịch sử trò chuyện');
                queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.CONVERSATIONS] });
            } else {
                toast.error(response.error || 'Không thể xóa lịch sử trò chuyện');
            }
        });
        handleCloseContextMenu();
    };

    // Get real-time status for a user
    const getUserStatus = (userId: string, originalStatus?: string, originalLastActive?: string) => {
        const storeStatus = onlineUsers[userId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }

        // Chỉ tin DB status khi socket chưa kết nối xong
        const isActuallyOnline = isConnected ? false : (originalStatus === 'ACTIVE');

        return {
            isOnline: isActuallyOnline,
            lastActive: originalLastActive
        };
    };

    const getParticipantAvatarData = (participant: {
        user: {
            _id: string;
            avatar?: string;
            firstName?: string;
            lastName?: string;
            username?: string;
        };
    }) => {
        const avatar = normalizeAvatarUrl(participant.user.avatar);
        const fallback = getAvatarFallback({
            firstName: participant.user.firstName,
            lastName: participant.user.lastName,
            username: participant.user.username,
            seed: participant.user._id,
        });

        return { avatar, fallback };
    };

    const renderGroupAvatar = (conversation: ConversationResponseData) => {
        const allParticipants = conversation.participants;
        const groupAvatar = normalizeAvatarUrl(conversation.avatar);

        if (groupAvatar) {
            return <Avatar src={groupAvatar} sx={{ width: 48, height: 48 }} />;
        }

        const itemSize = 22;
        const renderParticipantAvatar = (
            participant: {
                user: {
                    _id: string;
                    avatar?: string;
                    firstName?: string;
                    lastName?: string;
                    username?: string;
                };
            },
            position: Record<string, unknown>
        ) => {
            const { avatar, fallback } = getParticipantAvatarData(participant);

            return (
                <Avatar
                    key={participant.user._id}
                    src={avatar || undefined}
                    sx={{
                        width: itemSize,
                        height: itemSize,
                        position: 'absolute',
                        ...position,
                        border: '2px solid white',
                        boxSizing: 'content-box',
                        bgcolor: avatar ? 'transparent' : fallback.backgroundColor,
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: 10,
                    }}
                >
                    {!avatar && fallback.initials}
                </Avatar>
            );
        };

        if (allParticipants.length === 2) {
            const positions = [
                { top: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];

            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((participant, idx) =>
                        renderParticipantAvatar(participant, positions[idx])
                    )}
                </Box>
            );
        }

        if (allParticipants.length === 3) {
            const positions = [
                { top: 0, left: '50%', transform: 'translateX(-50%)' },
                { bottom: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];

            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((participant, idx) =>
                        renderParticipantAvatar(participant, positions[idx])
                    )}
                </Box>
            );
        }

        if (allParticipants.length === 4) {
            const positions = [
                { top: 0, left: 0 },
                { top: 0, right: 0 },
                { bottom: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];

            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((participant, idx) =>
                        renderParticipantAvatar(participant, positions[idx])
                    )}
                </Box>
            );
        }

        const positions = [
            { top: 0, left: 0 },
            { top: 0, right: 0 },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        const remaining = allParticipants.length - 3;

        return (
            <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                {allParticipants.slice(0, 3).map((participant, idx) =>
                    renderParticipantAvatar(participant, positions[idx])
                )}
                <Box
                    sx={{
                        position: 'absolute',
                        ...positions[3],
                        width: itemSize,
                        height: itemSize,
                        borderRadius: '50%',
                        bgcolor: '#e4e6eb',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '2px solid white',
                        boxSizing: 'content-box',
                        fontSize: 10,
                        fontWeight: 600,
                        color: '#050505',
                    }}
                >
                    +{remaining}
                </Box>
            </Box>
        );
    };

    return (
        <Box
            sx={{
                width: { xs: '100%', sm: '100%', md: 300, lg: 320, xl: 330 },
                maxWidth: '100%',
                height: '100dvh',
                bgcolor: 'white',
                borderRight: { xs: 'none', md: '1px solid #e4e6eb' },
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            {/* Header: ô tìm kiếm + 2 icon giống Zalo */}
            <Box sx={{ px: 2, pt: 2, pb: 1.5, borderBottom: '1px solid #e4e6eb', mb: '4px !important' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <TextField
                        id="chat-sidebar-search-input"
                        fullWidth
                        placeholder="Tìm kiếm"
                        size="small"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ color: '#9ca3af', fontSize: 18 }} />
                                </InputAdornment>
                            ),
                            sx: {
                                borderRadius: 5,
                                bgcolor: '#f0f2f5',
                                color: '#050505',
                                fontSize: '14px',
                                '& .MuiOutlinedInput-notchedOutline': {
                                    border: 'none',
                                },
                                '&:hover': {
                                    bgcolor: '#e4e6eb',
                                },
                                '&.Mui-focused': {
                                    bgcolor: '#e4e6eb',
                                },
                            },
                        }}
                        inputProps={{
                            sx: {
                                py: 1,
                                '&::placeholder': {
                                    color: '#9ca3af',
                                    opacity: 1,
                                },
                            },
                        }}
                    />

                    <IconButton
                        size="small"
                        onClick={() => setCreateGroupDialogOpen(true)}
                        sx={{
                            bgcolor: '#e5efff',
                            color: '#1d4ed8',
                            '&:hover': { bgcolor: '#d6e4ff' },
                        }}
                    >
                        <GroupAddOutlinedIcon fontSize="small" />
                    </IconButton>

                    <IconButton
                        size="small"
                        title="Cloud của tôi"
                        onClick={async () => {
                            try {
                                const aloneConv = await conversationService.getAloneConversation();
                                if (aloneConv?._id) {
                                    router.push(`/chat/${aloneConv._id}`);
                                }
                            } catch {
                                toast.error('Không thể mở Cloud của tôi');
                            }
                        }}
                        sx={{
                            bgcolor: '#e5efff',
                            color: '#1d4ed8',
                            '&:hover': { bgcolor: '#d6e4ff' },
                        }}
                    >
                        <CloudOutlinedIcon fontSize="small" />
                    </IconButton>
                </Box>
            </Box>

            {/* Tabs: Tất cả / Chưa đọc / Phân loại */}
            <Box sx={{ px: 2, borderBottom: '1px solid #e4e6eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
                <Tabs
                    value={tabValue}
                    onChange={(_, val) => setTabValue(val)}
                    sx={{
                        flex: 1,
                        minHeight: 44,
                        '& .MuiTab-root': {
                            minHeight: 44,
                            textTransform: 'none',
                            fontSize: 14,
                            fontWeight: 500,
                            color: '#6b7280',
                            paddingX: 0,
                            marginRight: 3,
                            '&.Mui-selected': {
                                color: '#1d4ed8',
                                fontWeight: 700,
                            },
                        },
                        '& .MuiTabs-indicator': {
                            backgroundColor: '#1d4ed8',
                            height: 3,
                            borderRadius: '999px 999px 0 0',
                        },
                    }}
                >
                    <Tab label="Tất cả" />
                    <Tab label="Chưa đọc" />
                    <Tab label="Đã đọc" />
                </Tabs>
                {/* Icon "..." ở bên phải */}
                <IconButton
                    size="small"
                    sx={{
                        color: '#6b7280',
                        '&:hover': {
                            bgcolor: '#f3f4f6',
                            color: '#1d4ed8',
                        },
                    }}
                >
                    <MoreHorizIcon fontSize="small" />
                </IconButton>
            </Box>

            {/* Conversation List */}
            <Box
                sx={{
                    flex: 1,
                    overflow: 'auto',
                    '&::-webkit-scrollbar': { width: '8px' },
                    '&::-webkit-scrollbar-thumb': {
                        backgroundColor: '#c4c4c4',
                        borderRadius: '4px',
                    },
                }}
            >
                <List disablePadding>
                    {!isLoading &&
                        filteredConversations.map((conversation) => {
                            const isGroup = conversation.type === 'GROUP';
                            const myParticipant = conversation.participants.find((p) => p.user._id === user?.id);
                            const otherParticipant = conversation.participants.find((p) => p.user._id !== user?.id);
                            const chatUser = otherParticipant?.user;
                            const otherNickname = otherParticipant?.nickname;

                            // fullName cho GROUP là tên nhóm, cho DIRECT là tên người kia, ALONE là My Document
                            const isAlone = conversation.type === 'ALONE';
                            const fullName = isAlone
                                ? 'My Document'
                                : isGroup
                                    ? (conversation.nickname || 'Nhóm chat')
                                    : `${chatUser?.firstName || ''} ${chatUser?.lastName || ''}`;
                            const displayName = isAlone ? fullName : isGroup ? fullName : (otherNickname || fullName);
                            const directAvatar = normalizeAvatarUrl(chatUser?.avatar);
                            const directAvatarFallback = getAvatarFallback({
                                firstName: chatUser?.firstName,
                                lastName: chatUser?.lastName,
                                username: chatUser?.username,
                                seed: chatUser?._id || chatUser?.username,
                            });
                            const isSelected = conversation._id === selectedConversationId;
                            const status = !isGroup && chatUser
                                ? getUserStatus(chatUser._id, chatUser.status, chatUser.lastActive)
                                : { isOnline: false, lastActive: undefined };

                            const unreadForUser =
                                typeof conversation.unreadCount === 'number'
                                    ? conversation.unreadCount
                                    : conversation.unreadCount?.[user?.id || ''] ?? 0;

                            const isOwner = conversation.creator === (user?.id || '');
                            const isPinned = myParticipant?.isPinned;

                            return (
                                <ListItemButton
                                    key={conversation._id}
                                    selected={isSelected}
                                    onContextMenu={(e) => handleContextMenu(e, conversation)}
                                    onClick={() => {
                                        if (!chatUser && !isGroup && !isAlone) return;
                                        onSelectConversation(conversation);
                                    }}
                                    sx={{
                                        py: 1.25,
                                        px: 2,
                                        gap: 1,
                                        bgcolor: isSelected ? '#e5f2ff' : 'transparent',
                                        borderRadius: 0,
                                        '&:hover': {
                                            bgcolor: isSelected ? '#e5f2ff' : '#f3f4f6',
                                        },
                                        '&.Mui-selected': {
                                            bgcolor: '#e5f2ff',
                                            '&:hover': {
                                                bgcolor: '#e5f2ff',
                                            },
                                        },
                                    }}
                                >
                                    <ListItemAvatar>
                                        <Box sx={{ position: 'relative' }}>
                                            {isAlone ? (
                                                <Avatar
                                                    sx={{
                                                        width: 48,
                                                        height: 48,
                                                        bgcolor: '#e5efff',
                                                        color: '#1d4ed8',
                                                    }}
                                                >
                                                    <CloudOutlinedIcon sx={{ fontSize: 24 }} />
                                                </Avatar>
                                            ) : isGroup ? (
                                                renderGroupAvatar(conversation)
                                            ) : (
                                                <Badge
                                                    overlap="circular"
                                                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                                    variant="dot"
                                                    sx={{
                                                        '& .MuiBadge-badge': {
                                                            backgroundColor: status.isOnline ? '#31a24c' : 'transparent',
                                                            border: status.isOnline ? '2px solid white' : 'none',
                                                            width: 14,
                                                            borderRadius: '50%',
                                                            height: 14,
                                                        },
                                                    }}
                                                >
                                                    <Avatar
                                                        src={directAvatar || undefined}
                                                        sx={{
                                                            width: 48,
                                                            height: 48,
                                                            bgcolor: directAvatar ? 'transparent' : directAvatarFallback.backgroundColor,
                                                            color: 'white',
                                                            fontSize: 18,
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {!directAvatar ? directAvatarFallback.initials : null}
                                                    </Avatar>
                                                </Badge>
                                            )}
                                            {isGroup && isOwner && (
                                                <Box
                                                    sx={{
                                                        position: 'absolute',
                                                        bottom: -2,
                                                        right: -2,
                                                        width: 20,
                                                        height: 20,
                                                        borderRadius: '50%',
                                                        bgcolor: '#111827',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        border: '2px solid white',
                                                    }}
                                                >
                                                    <VpnKeyIcon sx={{ fontSize: 14, color: '#facc15' }} />
                                                </Box>
                                            )}
                                        </Box>
                                    </ListItemAvatar>
                                    <ListItemText
                                        sx={{ minWidth: 0, flex: 1 }}
                                        primary={
                                            <Typography noWrap fontWeight={600} fontSize={15} color="#111827">
                                                {displayName}
                                            </Typography>
                                        }
                                        secondary={
                                            <Box
                                                component="span"
                                                sx={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 1,
                                                    width: '100%',
                                                }}
                                            >
                                                <Typography
                                                    component="span"
                                                    variant="body2"
                                                    fontSize={13}
                                                    sx={{
                                                        flex: 1,
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap',
                                                        color: unreadForUser ? '#111827' : '#6b7280',
                                                        fontWeight: unreadForUser ? 600 : 400,
                                                    }}
                                                >
                                                    {(() => {
                                                        const isThinking = thinkingConversations[conversation._id];
                                                        if (isThinking) {
                                                            return (
                                                                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                                    <Box component="span" sx={{ bgcolor: '#eaf3ff', color: '#0068ff', px: 0.75, py: 0.25, borderRadius: 1, fontSize: 11, fontWeight: 600 }}>🤖 AI</Box>
                                                                    <Box component="span" sx={{ color: '#0068ff', fontStyle: 'italic' }}>Đang suy nghĩ...</Box>
                                                                </Box>
                                                            );
                                                        }

                                                        const lastMsg = conversation.lastMessage;
                                                        if (!lastMsg) return 'Bắt đầu cuộc trò chuyện mới';
                                                        const prefix = lastMsg.senderId === user?.id ? 'Bạn: ' : '';

                                                        if (lastMsg.isForwarded) {
                                                            if (lastMsg.senderId === user?.id) {
                                                                return 'Bạn đã chuyển tiếp 1 tin nhắn';
                                                            }

                                                            const sender = conversation.participants.find(
                                                                (participant) => participant.user._id === lastMsg.senderId,
                                                            )?.user;
                                                            const senderName = sender
                                                                ? (`${sender.firstName || ''} ${sender.lastName || ''}`.trim() || sender.username || 'Ai đó')
                                                                : 'Ai đó';

                                                            return `${senderName} đã chuyển tiếp 1 tin nhắn`;
                                                        }

                                                        switch (lastMsg.type) {
                                                            case 'IMAGE': return `${prefix}đã gửi một ảnh`;
                                                            case 'VIDEO': return `${prefix}đã gửi một video`;
                                                            case 'FILE': return `${prefix}đã gửi một tệp`;
                                                            case 'POLL': return `${prefix}đã tạo bình chọn`;
                                                            case 'POST': return `${prefix}đã chia sẻ bài viết`;
                                                            case 'CALL': return `${prefix}Cuộc gọi`;
                                                            case 'STORY_REPLY': return `${prefix}đã trả lời story`;
                                                            case 'SYSTEM': return lastMsg.content || 'Thông báo hệ thống';
                                                            case 'EMOJI': return `${prefix}${lastMsg.content || '👍'}`;
                                                            case 'CHATBOT': return `AI: ${(lastMsg.content || '').substring(0, 50)}`;
                                                            case 'SHARE_GROUP': return `${prefix}đã chia sẻ link nhóm`;
                                                            default: {
                                                                // Parse custom mention tags @[ID:Name] to @Name, then extract text only (remove HTML tags)
                                                                const textWithMentions = (lastMsg.content || '').replace(/@\[([^:]+):([^\]]+)\]/g, '@$2');
                                                                const textOnly = textWithMentions.replace(/<[^>]*>?/gm, '');

                                                                if (textOnly.trim().toLowerCase().startsWith('/ai')) {
                                                                    return (
                                                                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                                            <Box component="span" sx={{ bgcolor: '#eaf3ff', color: '#0068ff', px: 0.75, borderRadius: 1, fontSize: 11, fontWeight: 600 }}>🤖 Lệnh AI</Box>
                                                                            <span>{prefix}{textOnly.substring(3).trim() || '...'}</span>
                                                                        </Box>
                                                                    );
                                                                }

                                                                return `${prefix}${textOnly}`;
                                                            }
                                                        }
                                                    })()}
                                                </Typography>
                                                <Typography
                                                    component="span"
                                                    variant="caption"
                                                    fontSize={11}
                                                    sx={{ color: '#9ca3af', whiteSpace: 'nowrap', flexShrink: 0 }}
                                                >
                                                    {conversation.lastMessageAt ? formatTime(conversation.lastMessageAt) : ''}
                                                </Typography>
                                            </Box>
                                        }
                                        secondaryTypographyProps={{
                                            component: 'div',
                                        }}
                                    />
                                    {unreadForUser ? (
                                        <Badge
                                            badgeContent={unreadForUser}
                                            color="primary"
                                            sx={{
                                                '& .MuiBadge-badge': {
                                                    backgroundColor: '#1d4ed8',
                                                    minWidth: 20,
                                                    height: 20,
                                                    borderRadius: 999,
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                },
                                            }}
                                        />
                                    ) : null}
                                    {isPinned && (
                                        <PushPinIcon
                                            sx={{
                                                fontSize: 14,
                                                color: '#1877f2',
                                                ml: 0.5,
                                            }}
                                        />
                                    )}
                                </ListItemButton>
                            );
                        })}
                </List>

                {/* Context Menu for pin/delete */}
                <Menu
                    open={contextMenu !== null}
                    onClose={handleCloseContextMenu}
                    anchorReference="anchorPosition"
                    anchorPosition={
                        contextMenu !== null
                            ? { top: contextMenu.mouseY, left: contextMenu.mouseX }
                            : undefined
                    }
                >
                    <MenuItem onClick={handlePinConversation}>
                        <PushPinIcon sx={{ mr: 1, fontSize: 18 }} />
                        {contextMenu?.conversation?.participants.find(p => p.user._id === user?.id)?.isPinned
                            ? 'Bỏ ghim'
                            : 'Ghim hội thoại'}
                    </MenuItem>
                    <MenuItem onClick={handleDeleteConversation} sx={{ color: 'error.main' }}>
                        <DeleteIcon sx={{ mr: 1, fontSize: 18 }} />
                        Xóa hội thoại
                    </MenuItem>
                    <MenuItem onClick={handleDeleteHistory} sx={{ color: 'warning.main' }}>
                        <DeleteSweepIcon sx={{ mr: 1, fontSize: 18 }} />
                        Xóa lịch sử trò chuyện
                    </MenuItem>
                </Menu>
            </Box>

            {/* Dialog tạo nhóm nhanh từ sidebar */}
            <CreateGroupDialog
                open={createGroupDialogOpen}
                onClose={() => setCreateGroupDialogOpen(false)}
                onCreated={(conversation) => {
                    router.push(`/chat/${conversation._id}`);
                }}
            />
        </Box>
    );
}
