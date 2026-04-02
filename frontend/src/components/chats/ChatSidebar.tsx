'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
    Dialog,
    DialogTitle,
    DialogContent,
    Button,
    Checkbox,
    ListItem,
    Menu,
    MenuItem,
} from '@mui/material';
import {
    Search as SearchIcon,
    PersonAddOutlined as PersonAddOutlinedIcon,
    GroupAddOutlined as GroupAddOutlinedIcon,
    VpnKey as VpnKeyIcon,
    MoreHoriz as MoreHorizIcon,
    PushPin as PushPinIcon,
    Delete as DeleteIcon,
    CloudOutlined as CloudOutlinedIcon,
} from '@mui/icons-material';
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera';
import { useAuthStore } from '@/stores/useAuthStore';
import { formatTime } from '@/utils/formatDate';
import { ConversationResponseData } from '@/types/conversation';
import { useOnlineStatusStore } from '@/stores/useOnlineStatusStore';
import { relationshipService } from '@/services/relationship.service';
import { uploadService } from '@/services/upload.service';
import { conversationService } from '@/services/conversation.service';
import { useRouter } from 'next/navigation';
import CloseIcon from '@mui/icons-material/Close';
import { useSocket } from '@/contexts/SocketContext';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/constants/query-keys';
import { toast } from 'sonner';

interface Friend {
    _id: string;
    firstName?: string;
    lastName?: string;
    username: string;
    avatar?: string;
}

interface ChatSidebarProps {
    conversations: ConversationResponseData[];
    isLoading: boolean;
    selectedConversationId?: string;
    onSelectConversation: (conversation: {
        _id: string;
        fullName: string;
        avatar: string;
        status: 'online' | 'offline';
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
    }) => void;
}

export default function ChatSidebar({
    conversations,
    isLoading,
    selectedConversationId,
    onSelectConversation,
}: ChatSidebarProps) {
    const user = useAuthStore((state) => state.user);
    const router = useRouter();
    const { socketChat } = useSocket();
    const queryClient = useQueryClient();
    const [createGroupDialogOpen, setCreateGroupDialogOpen] = useState(false);
    const [friendsList, setFriendsList] = useState<Friend[]>([]);
    const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
    const [groupName, setGroupName] = useState('');
    const [groupAvatar, setGroupAvatar] = useState<string | null>(null);
    const [isCreatingGroup, setIsCreatingGroup] = useState(false);
    const [searchFriendQuery, setSearchFriendQuery] = useState('');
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
    const setUserOnline = useOnlineStatusStore(state => state.setUserOnline);
    const setUserOffline = useOnlineStatusStore(state => state.setUserOffline);

    // Initialize from conversation participants (only once when conversations load)
    useEffect(() => {
        conversations.forEach(conv => {
            conv.participants.forEach(p => {
                if (p.user._id !== user?.id) {
                    const existing = useOnlineStatusStore.getState().onlineUsers[p.user._id];
                    if (!existing) {
                        if (p.user.status === 'ACTIVE') {
                            setUserOnline(p.user._id);
                        } else {
                            setUserOffline(p.user._id, p.user.lastActive || undefined);
                        }
                    }
                }
            });
        });
    }, [conversations, user?.id, setUserOnline, setUserOffline]);

    const filteredConversations = useMemo(() => {
        const lowerSearch = searchQuery.toLowerCase();

        let result = conversations.filter((conversation) => {
            if (conversation.isDeleted) return false;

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

    // Get real-time status for a user
    const getUserStatus = (userId: string, originalStatus?: string, originalLastActive?: string) => {
        const storeStatus = onlineUsers[userId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }
        return {
            isOnline: originalStatus === 'ACTIVE',
            lastActive: originalLastActive
        };
    };

    const renderGroupAvatar = (conversation: ConversationResponseData) => {
        // Hiển thị TẤT CẢ thành viên (bao gồm cả user)
        const allParticipants = conversation.participants;

        if (conversation.avatar) {
            return (
                <Avatar
                    src={conversation.avatar}
                    sx={{ width: 48, height: 48 }}
                />
            );
        }

        const itemSize = 22;

        // 2 người: 2 góc
        if (allParticipants.length === 2) {
            const positions = [
                { top: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];
            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((p, idx) => (
                        <Avatar
                            key={p.user._id}
                            src={p.user.avatar}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                            }}
                        />
                    ))}
                </Box>
            );
        }

        // 3 người: 3 góc tam giác
        if (allParticipants.length === 3) {
            const positions = [
                { top: 0, left: '50%', transform: 'translateX(-50%)' },
                { bottom: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];
            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((p, idx) => (
                        <Avatar
                            key={p.user._id}
                            src={p.user.avatar}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                            }}
                        />
                    ))}
                </Box>
            );
        }

        // 4 người: 4 góc, đủ 4 avatar
        if (allParticipants.length === 4) {
            const positions = [
                { top: 0, left: 0 },
                { top: 0, right: 0 },
                { bottom: 0, left: 0 },
                { bottom: 0, right: 0 },
            ];
            return (
                <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                    {allParticipants.map((p, idx) => (
                        <Avatar
                            key={p.user._id}
                            src={p.user.avatar}
                            sx={{
                                width: itemSize,
                                height: itemSize,
                                position: 'absolute',
                                ...positions[idx],
                                border: '2px solid white',
                                boxSizing: 'content-box',
                            }}
                        />
                    ))}
                </Box>
            );
        }

        // 5+ người: 4 góc, 3 avatar + số còn lại
        const positions = [
            { top: 0, left: 0 },
            { top: 0, right: 0 },
            { bottom: 0, left: 0 },
            { bottom: 0, right: 0 },
        ];
        const remaining = allParticipants.length - 3;

        return (
            <Box sx={{ position: 'relative', width: 48, height: 48 }}>
                {allParticipants.slice(0, 3).map((p, idx) => (
                    <Avatar
                        key={p.user._id}
                        src={p.user.avatar}
                        sx={{
                            width: itemSize,
                            height: itemSize,
                            position: 'absolute',
                            ...positions[idx],
                            border: '2px solid white',
                            boxSizing: 'content-box',
                        }}
                    />
                ))}
                {/* Góc thứ 4: số còn lại */}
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
                width: 330,
                height: '100vh',
                bgcolor: 'white',
                borderRight: '1px solid #e4e6eb',
                display: 'flex',
                flexDirection: 'column',
            }}
        >
            {/* Header: ô tìm kiếm + 2 icon giống Zalo */}
            <Box sx={{ p: 2, borderBottom: '1px solid #e4e6eb' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <TextField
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
                        onClick={async () => {
                            try {
                                const friendsResponse = await relationshipService.getFriends();
                                setFriendsList(friendsResponse.data || []);
                                setSelectedFriends([]);
                                setGroupName('');
                                setSearchFriendQuery('');
                                setCreateGroupDialogOpen(true);
                            } catch (error) {
                                console.error("Failed to load friends:", error);
                            }
                        }}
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
                            const myNickname = myParticipant?.nickname;

                            // fullName cho GROUP là tên nhóm, cho DIRECT là tên người kia, ALONE là My Document
                            const isAlone = conversation.type === 'ALONE';
                            const fullName = isAlone
                                ? 'My Document'
                                : isGroup
                                    ? (conversation.nickname || 'Nhóm chat')
                                    : `${chatUser?.firstName || ''} ${chatUser?.lastName || ''}`;
                            const displayName = isAlone ? fullName : isGroup ? fullName : (otherNickname || fullName);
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
                                        // Cho GROUP: otherId có thể là empty string (không cần thiết)
                                        // Cho DIRECT: otherId là ID của người kia
                                        const otherId = chatUser?._id || '';

                                        onSelectConversation({
                                            _id: conversation._id,
                                            fullName, // Đã đúng: GROUP = tên nhóm, DIRECT = tên người
                                            avatar: isAlone
                                                ? ''
                                                : isGroup
                                                    ? (conversation.avatar || '')
                                                    : (
                                                        chatUser?.avatar ||
                                                        `https://ui-avatars.com/api/?name=${chatUser?.username?.[0] || 'U'}&background=1877f2&color=fff`
                                                    ),
                                            status: status.isOnline ? 'online' : 'offline',
                                            otherId,
                                            lastActive: status.lastActive as string | undefined,
                                            quickReaction: conversation.quickReaction,
                                            nickname: otherNickname,
                                            myNickname: myNickname,
                                            isMuted: myParticipant?.isMuted,
                                            theme: conversation.theme,
                                            type: conversation.type as "DIRECT" | "GROUP" | undefined,
                                            participantsCount: isGroup ? conversation.participants.length : undefined,
                                            creator: conversation.creator,
                                            settings: conversation.settings,
                                            participants: isGroup ? conversation.participants.map(p => ({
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
                                            })) : conversation.participants.map(p => ({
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
                                                        src={chatUser?.avatar}
                                                        sx={{
                                                            width: 48,
                                                            height: 48,
                                                            bgcolor: chatUser?.avatar ? 'transparent' : '#1d4ed8',
                                                            color: 'white',
                                                            fontSize: 18,
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {chatUser?.avatar
                                                            ? null
                                                            : (chatUser?.username?.[0] || chatUser?.firstName?.[0] || 'U').toUpperCase()}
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
                                                    {conversation.lastMessage
                                                        ? `${conversation.lastMessage.senderId === user?.id ? 'Bạn: ' : ''}${conversation.lastMessage.content}`
                                                        : 'Bắt đầu cuộc trò chuyện mới'}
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
                </Menu>
            </Box>

            {/* Dialog tạo nhóm nhanh từ sidebar */}
            <Dialog
                open={createGroupDialogOpen}
                onClose={() => {
                    setCreateGroupDialogOpen(false);
                    setSelectedFriends([]);
                    setGroupName('');
                    setGroupAvatar(null);
                    setSearchFriendQuery('');
                }}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
                    <Typography fontWeight={600} fontSize={18}>
                        Tạo nhóm
                    </Typography>
                    <IconButton
                        size="small"
                        onClick={() => {
                            setCreateGroupDialogOpen(false);
                            setSelectedFriends([]);
                            setGroupName('');
                            setGroupAvatar(null);
                            setSearchFriendQuery('');
                        }}
                    >
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ pt: 0 }}>
                    <Box sx={{ mt: 1 }}>
                        {/* Tên nhóm + Avatar */}
                        <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
                            <IconButton
                                component="label"
                                sx={{
                                    width: 56,
                                    height: 56,
                                    borderRadius: '50%',
                                    bgcolor: '#e4e6eb',
                                    border: '2px solid #e4e6eb',
                                    '&:hover': { bgcolor: '#d1d5db' },
                                }}
                            >
                                {groupAvatar ? (
                                    <Avatar src={groupAvatar} sx={{ width: 52, height: 52 }} />
                                ) : (
                                    <PhotoCameraIcon sx={{ color: '#65676b' }} />
                                )}
                                <input
                                    type="file"
                                    hidden
                                    accept="image/*"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        try {
                                            const uploadResult = await uploadService.uploadFile(file);
                                            setGroupAvatar(uploadResult.url);
                                        } catch (error) {
                                            console.error('Failed to upload avatar:', error);
                                        }
                                    }}
                                />
                            </IconButton>
                            <TextField
                                fullWidth
                                placeholder="Nhập tên nhóm..."
                                value={groupName}
                                onChange={(e) => setGroupName(e.target.value)}
                                size="small"
                            />
                        </Box>

                        {/* Ô tìm kiếm bạn bè */}
                        <TextField
                            fullWidth
                            placeholder="Nhập tên, số điện thoại, hoặc danh sách số điện thoại"
                            size="small"
                            value={searchFriendQuery}
                            onChange={(e) => setSearchFriendQuery(e.target.value)}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon sx={{ color: '#9ca3af', fontSize: 18 }} />
                                    </InputAdornment>
                                ),
                            }}
                            sx={{ mb: 2 }}
                        />

                        {/* Danh sách bạn bè gần đây */}
                        <Typography variant="subtitle2" sx={{ mb: 1, color: '#4b5563', fontWeight: 600 }}>
                            Trò chuyện gần đây
                        </Typography>
                        <List sx={{ maxHeight: 320, overflow: 'auto' }}>
                            {friendsList
                                .filter((friend) => {
                                    const name = `${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username;
                                    const query = searchFriendQuery.toLowerCase();
                                    return (
                                        name.toLowerCase().includes(query) ||
                                        friend.username?.toLowerCase().includes(query)
                                    );
                                })
                                .map((friend) => (
                                    <ListItem
                                        key={friend._id}
                                        sx={{
                                            cursor: 'pointer',
                                            borderRadius: 2,
                                            '&:hover': { bgcolor: '#f3f4f6' },
                                        }}
                                        onClick={() => {
                                            setSelectedFriends((prev) =>
                                                prev.includes(friend._id)
                                                    ? prev.filter((id) => id !== friend._id)
                                                    : [...prev, friend._id],
                                            );
                                        }}
                                    >
                                        <Checkbox checked={selectedFriends.includes(friend._id)} sx={{ mr: 1 }} />
                                        <ListItemAvatar>
                                            <Avatar src={friend.avatar} />
                                        </ListItemAvatar>
                                        <ListItemText
                                            primary={`${friend.firstName || ''} ${friend.lastName || ''}`.trim() || friend.username}
                                            secondary={friend.username}
                                        />
                                    </ListItem>
                                ))}
                        </List>

                        {/* Nút hành động */}
                        <Box
                            sx={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: 1,
                                pt: 2,
                                borderTop: '1px solid #e4e6eb',
                            }}
                        >
                            <Button
                                onClick={() => {
                                    setCreateGroupDialogOpen(false);
                                    setSelectedFriends([]);
                                    setGroupName('');
                                    setGroupAvatar(null);
                                    setSearchFriendQuery('');
                                }}
                                sx={{ color: '#65676b' }}
                            >
                                Hủy
                            </Button>
                            <Button
                                variant="contained"
                                disabled={selectedFriends.length < 2 || isCreatingGroup}
                                onClick={async () => {
                                    if (selectedFriends.length < 2) return;
                                    if (!socketChat) {
                                        toast.error('Kết nối không ổn định. Vui lòng thử lại.');
                                        return;
                                    }
                                    setIsCreatingGroup(true);
                                    try {
                                        // Use socket to create group (includes system message)
                                        const result = await new Promise<{ success: boolean; conversation?: ConversationResponseData; error?: string }>((resolve) => {
                                            socketChat.emit(
                                                'conversation:create-group',
                                                { memberIds: selectedFriends, groupName: groupName || undefined, avatar: groupAvatar || undefined },
                                                (response: { success: boolean; conversation?: ConversationResponseData; error?: string }) => resolve(response)
                                            );
                                        });

                                        if (result.success && result.conversation) {
                                            // Invalidate query to ensure creator sees the new group
                                            await queryClient.invalidateQueries({
                                                queryKey: [QUERY_KEYS.CONVERSATION_BY_USER, user?.id]
                                            });
                                            router.push(`/chat/${result.conversation._id}`);
                                            setCreateGroupDialogOpen(false);
                                            setSelectedFriends([]);
                                            setGroupName('');
                                            setSearchFriendQuery('');
                                        } else {
                                            throw new Error(result.error || 'Không thể tạo nhóm');
                                        }
                                    } catch (error: unknown) {
                                        console.error('Failed to create group:', error);
                                        toast.error(
                                            (error as Error)?.message ||
                                            'Không thể tạo nhóm. Vui lòng thử lại.',
                                        );
                                    } finally {
                                        setIsCreatingGroup(false);
                                    }
                                }}
                                sx={{
                                    bgcolor: '#1877f2',
                                    '&:hover': { bgcolor: '#1565c0' },
                                    '&:disabled': { bgcolor: '#e4e6eb', color: '#bcc0c4' },
                                }}
                            >
                                {isCreatingGroup ? 'Đang tạo...' : `Tạo nhóm (${selectedFriends.length})`}
                            </Button>
                        </Box>
                    </Box>
                </DialogContent>
            </Dialog>
        </Box>
    );
}
