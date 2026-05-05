'use client';

import React, { useState, useEffect } from 'react';
import {
    Box,
    Paper,
    Typography,
    IconButton,
    TextField,
    InputAdornment,
    List,
    ListItemButton,
    ListItemAvatar,
    Avatar,
    ListItemText,
    Badge,
    Tabs,
    Tab,
    Skeleton,
    useTheme,
} from '@mui/material';
import {
    Search as SearchIcon,
    MoreHoriz as MoreIcon,
    VideoCall as VideoIcon,
    Create as CreateIcon,
    NotificationsOff as NotificationsOffIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { formatTime } from '@/utils/formatDate';
import { ConversationResponseData } from '@/types/conversation';
import { CLIENT_PATH } from '@/constants/paths';
import { useAuthStore } from '@/stores/useAuthStore';
import { useOnlineStatusStore } from '@/stores/useOnlineStatusStore';
import { useSocket } from '@/contexts/SocketContext';
import { renderContentWithMentionsPlain } from '@/utils/hashtagParser';
import { getAvatarFallback, normalizeAvatarUrl } from '@/utils/avatarFallback';
import { GroupAvatarComposite } from './area-chat-message/GroupAvatarComposite';
import { useGetAllConversations } from '@/queries/useConversationQueries';
import { useAiStore } from "@/stores/useAiStore";

interface ChatPopupProps {
    conversations: ConversationResponseData[];
    isLoading: boolean;
    userId?: string;
}

export default function ChatPopup({ conversations: convsProp, isLoading: isLoadingProp, userId }: ChatPopupProps) {
    const router = useRouter();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';
    const [tabValue, setTabValue] = useState(0);
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const { user } = useAuthStore();
    const { socketChat } = useSocket();
    const thinkingConversations = useAiStore(state => state.thinkingConversations);

    // Debounce search input to avoid spamming API
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
        return () => clearTimeout(t);
    }, [searchQuery]);

    // Backend-driven filter: tab 0=all, 1=unread, 2=group
    const filterKey: 'all' | 'unread' | 'group' = tabValue === 1 ? 'unread' : tabValue === 2 ? 'group' : 'all';
    const { data: filteredData, isLoading: isLoadingFiltered } = useGetAllConversations({
        filter: filterKey,
        search: debouncedSearch || undefined,
    });

    // Use server result when available; fall back to prop only on initial 'all' tab without search
    const conversations = (filteredData?.data && Array.isArray(filteredData.data))
        ? filteredData.data
        : (filterKey === 'all' && !debouncedSearch ? convsProp : []);
    const isLoading = isLoadingFiltered || (filterKey === 'all' && !debouncedSearch && isLoadingProp);

    const hoverBg = isDark ? 'rgba(255,255,255,0.1)' : '#f0f2f5';
    const inputBg = isDark ? 'rgba(255,255,255,0.1)' : '#f0f2f5';
    const selectedBg = isDark ? 'rgba(66, 133, 244, 0.3)' : '#e7f3ff';

    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);
    const setUserOnline = useOnlineStatusStore(state => state.setUserOnline);
    const setUserOffline = useOnlineStatusStore(state => state.setUserOffline);

    // Initialize online status from conversation participants (sync with ChatSidebar)
    useEffect(() => {
        conversations.forEach(conv => {
            conv.participants.forEach(p => {
                // Skip if user is not populated or is current user
                if (!p.user || !p.user._id || p.user._id === user?.id) return;

                const existing = useOnlineStatusStore.getState().onlineUsers[p.user._id];
                if (!existing) {
                    if (p.user.status === 'ACTIVE') {
                        setUserOnline(p.user._id);
                    } else if (p.user.status === 'HIDDEN') {
                        // User has hidden activity status - show as offline without lastActive
                        setUserOffline(p.user._id, undefined);
                    } else if (p.user.lastActive) {
                        setUserOffline(p.user._id, p.user.lastActive);
                    }
                }
            });
        });
    }, [conversations, user?.id, setUserOnline, setUserOffline]);

    // Listen for kicked event
    useEffect(() => {
        if (!socketChat) return;

        const handleKicked = (data: { conversationId: string; kickedByName: string }) => {
            // Toast notification will be shown - conversations will be refetched by parent
            console.log('You were kicked from conversation:', data.conversationId);
        };

        socketChat.on('conversation:kicked', handleKicked);

        // Listen for mute toggle updates to refresh conversation list
        const handleMuteUpdated = (data: { conversationId: string; isMuted: boolean }) => {
            console.log('🔔 Mute status updated:', data);
            // Force re-render by updating conversation data
            // Since conversations prop comes from parent, parent should handle refetch
            // But we can trigger a visual update by listening to this event
        };
        socketChat.on('conversation:mute:updated', handleMuteUpdated);

        return () => {
            socketChat.off('conversation:kicked', handleKicked);
            socketChat.off('conversation:mute:updated', handleMuteUpdated);
        };
    }, [socketChat]);

    const handleConversationClick = (conversationId: string) => {
        router.push(CLIENT_PATH.CHAT_BY_ID(conversationId));
    };

    // Filter conversations: backend has already filtered by tab + search.
    // Only keep current-user-as-participant guard here.
    const filteredConversations = conversations.filter((conversation) => {
        const currentParticipant = conversation.participants.find(p => p.user?._id === user?.id);
        return Boolean(currentParticipant);
    });

    const getUserStatus = (userId: string, originalStatus?: string, originalLastActive?: string) => {
        const storeStatus = onlineUsers[userId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: typeof storeStatus.lastActive === 'string' ? storeStatus.lastActive : storeStatus.lastActive?.toISOString()
            };
        }
        // Handle HIDDEN status - show as offline without lastActive
        if (originalStatus === 'HIDDEN') {
            return {
                isOnline: false,
                lastActive: undefined
            };
        }
        return {
            isOnline: originalStatus === 'ACTIVE',
            lastActive: originalLastActive
        };
    };

    return (
        <Paper
            elevation={8}
            sx={{
                position: { xs: 'fixed', sm: 'absolute' },
                top: { xs: 64, sm: 56 },
                right: { xs: 8, sm: 0 },
                left: { xs: 8, sm: 'auto' },
                width: { xs: 'auto', sm: 360 },
                height: { xs: 'calc(100dvh - 80px)', sm: 500 },
                maxHeight: { xs: 'calc(100dvh - 80px)', sm: 500 },
                borderRadius: 2,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                zIndex: 1300,
            }}
        >
            {/* Header */}
            <Box sx={{ p: 2, borderBottom: `1px solid ${theme.palette.divider}` }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                    <Typography variant="h6" fontWeight={700} color="text.primary">
                        Đoạn chat
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <IconButton
                            size="small"
                            sx={{
                                color: 'text.secondary',
                                bgcolor: hoverBg,
                            }}
                        >
                            <MoreIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            sx={{
                                color: 'text.secondary',
                                bgcolor: hoverBg,
                            }}
                        >
                            <VideoIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            sx={{
                                color: 'text.secondary',
                                bgcolor: hoverBg,
                            }}
                        >
                            <CreateIcon fontSize="small" />
                        </IconButton>
                    </Box>
                </Box>

                {/* Search */}
                <TextField
                    fullWidth
                    placeholder="Tìm kiếm trên Messenger"
                    size="small"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    InputProps={{
                        startAdornment: (
                            <InputAdornment position="start">
                                <SearchIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
                            </InputAdornment>
                        ),
                        sx: {
                            borderRadius: 5,
                            bgcolor: inputBg,
                            color: 'text.primary',
                            fontSize: '14px',
                            '& .MuiOutlinedInput-notchedOutline': {
                                border: 'none',
                            },
                        },
                    }}
                    inputProps={{
                        sx: {
                            py: 1,
                            '&::placeholder': {
                                color: 'text.secondary',
                                opacity: 1,
                            },
                        },
                    }}
                />
            </Box>

            {/* Tabs */}
            <Tabs
                value={tabValue}
                onChange={(e, newValue) => setTabValue(newValue)}
                sx={{
                    borderBottom: `1px solid ${theme.palette.divider}`,
                    minHeight: 44,
                    '& .MuiTab-root': {
                        color: 'text.secondary',
                        fontSize: '15px',
                        fontWeight: 600,
                        textTransform: 'none',
                        minHeight: 44,
                        '&.Mui-selected': {
                            color: 'primary.main',
                        },
                    },
                    '& .MuiTabs-indicator': {
                        backgroundColor: theme.palette.primary.main,
                        height: 3,
                    },
                }}
            >
                <Tab label="Tất cả" />
                <Tab label="Chưa đọc" />
                <Tab label="Nhóm" />
            </Tabs>

            {/* Conversation List */}
            <Box
                sx={{
                    flex: 1,
                    overflow: 'auto',
                    '&::-webkit-scrollbar': { width: '8px' },
                    '&::-webkit-scrollbar-thumb': {
                        backgroundColor: isDark ? '#555' : '#c4c4c4',
                        borderRadius: '4px',
                    },
                }}
            >
                {/* Skeleton Loading */}
                {isLoading && (
                    <List disablePadding>
                        {[1, 2, 3, 4, 5].map((item) => (
                            <Box
                                key={item}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1.5,
                                    py: 1.5,
                                    px: 2,
                                }}
                            >
                                <Skeleton
                                    variant="circular"
                                    width={56}
                                    height={56}
                                    animation="wave"
                                />
                                <Box sx={{ flex: 1 }}>
                                    <Skeleton
                                        variant="text"
                                        width="70%"
                                        height={20}
                                        animation="wave"
                                    />
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <Skeleton
                                            variant="text"
                                            width="50%"
                                            height={16}
                                            animation="wave"
                                        />
                                        <Skeleton
                                            variant="text"
                                            width="20%"
                                            height={16}
                                            animation="wave"
                                        />
                                    </Box>
                                </Box>
                            </Box>
                        ))}
                    </List>
                )}

                {/* Empty State */}
                {!isLoading && filteredConversations.length === 0 && (
                    <Box
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            py: 4,
                            px: 2,
                        }}
                    >
                        <Typography
                            sx={{
                                fontSize: 15,
                                color: 'text.secondary',
                                textAlign: 'center',
                            }}
                        >
                            {searchQuery
                                ? 'Không tìm thấy cuộc trò chuyện nào'
                                : tabValue === 1
                                    ? 'Không có tin nhắn chưa đọc'
                                    : tabValue === 2
                                        ? 'Không có nhóm nào'
                                        : 'Bắt đầu cuộc trò chuyện mới'}
                        </Typography>
                    </Box>
                )}

                {/* Conversation List */}
                <List disablePadding>
                    {!isLoading &&
                        filteredConversations.map((conversation) => {
                            const isGroup = conversation.type === 'GROUP';
                            // For DIRECT: get other user info
                            // For GROUP: use group info
                            let displayName = '';
                            let displayAvatar = '';
                            let chatUser:
                                | {
                                    _id: string;
                                    firstName?: string;
                                    lastName?: string;
                                    username?: string;
                                    avatar?: string;
                                    status?: string;
                                    lastActive?: string;
                                }
                                | undefined;
                            let status: { isOnline: boolean; lastActive: string | undefined } = { isOnline: false, lastActive: undefined };

                            if (isGroup) {
                                displayName = conversation.nickname || 'Nhóm chat';
                                displayAvatar = normalizeAvatarUrl(conversation.avatar);
                                // Groups don't have online status
                            } else {
                                const otherParticipant = conversation.participants.find((p) => p.user?._id !== user?.id);
                                chatUser = otherParticipant?.user;
                                const nickname = otherParticipant?.nickname;
                                displayName = (!nickname || nickname === "") ? `${chatUser?.firstName || ''} ${chatUser?.lastName || ''}` : nickname;
                                displayAvatar = normalizeAvatarUrl(chatUser?.avatar);
                                status = chatUser?._id ? getUserStatus(chatUser._id, chatUser.status, chatUser.lastActive) : { isOnline: false, lastActive: undefined };
                            }

                            const avatarFallback = getAvatarFallback({
                                firstName: chatUser?.firstName,
                                lastName: chatUser?.lastName,
                                fullName: displayName,
                                username: chatUser?.username,
                                seed: isGroup ? conversation._id : chatUser?._id || conversation._id,
                            });

                            return (
                                <ListItemButton
                                    key={conversation._id}
                                    onClick={() => {
                                        handleConversationClick(conversation._id);
                                    }}
                                    sx={{
                                        py: 1.5,
                                        px: 2,
                                        gap: 1,
                                        bgcolor: 'transparent',
                                        '&:hover': {
                                            bgcolor: hoverBg,
                                        },
                                        '&.Mui-selected': {
                                            bgcolor: selectedBg,
                                            '&:hover': {
                                                bgcolor: selectedBg,
                                            },
                                        },
                                    }}
                                >
                                    <ListItemAvatar>
                                        <Badge
                                            overlap="circular"
                                            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                            variant="dot"
                                            sx={{
                                                '& .MuiBadge-badge': {
                                                    backgroundColor: (!isGroup && status.isOnline) ? '#31a24c' : 'transparent',
                                                    border: (!isGroup && status.isOnline) ? `2px solid ${theme.palette.background.paper}` : 'none',
                                                    width: 15,
                                                    borderRadius: '50%',
                                                    height: 15,
                                                },
                                            }}
                                        >
                                            {isGroup && !displayAvatar && conversation.participants.length > 1 ? (
                                                <GroupAvatarComposite participants={conversation.participants} size={56} />
                                            ) : (
                                                <Avatar
                                                    src={displayAvatar || undefined}
                                                    sx={{
                                                        width: 56,
                                                        height: 56,
                                                        bgcolor: displayAvatar ? 'transparent' : avatarFallback.backgroundColor,
                                                        color: '#ffffff',
                                                        fontWeight: 700,
                                                        fontSize: 18,
                                                    }}
                                                >
                                                    {!displayAvatar ? avatarFallback.initials : null}
                                                </Avatar>
                                            )}
                                        </Badge>
                                    </ListItemAvatar>
                                    <ListItemText
                                        primary={
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <Typography noWrap fontWeight={600} fontSize={15} color="text.primary">
                                                    {displayName}
                                                </Typography>
                                                {/* Mute bell icon when user has muted this conversation */}
                                                {conversation.mutedBy?.includes(user?.id || '') && (
                                                    <NotificationsOffIcon
                                                        sx={{
                                                            fontSize: 16,
                                                            color: 'text.secondary',
                                                            opacity: 0.7,
                                                            ml: 0.5
                                                        }}
                                                    />
                                                )}
                                            </Box>
                                        }
                                        secondaryTypographyProps={{ component: 'div' }}
                                        secondary={
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                <Typography
                                                    noWrap
                                                    variant="body2"
                                                    color="text.secondary"
                                                    component="span"
                                                    fontSize={13}
                                                    sx={{ flex: 1, maxWidth: '75%' }}
                                                >
                                                    {(() => {
                                                        const isThinking = thinkingConversations[conversation._id];
                                                        if (isThinking) {
                                                            return (
                                                                <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                                    <Box component="span" sx={{ bgcolor: isDark ? 'rgba(0,104,255,0.2)' : '#eaf3ff', color: '#0068ff', px: 0.75, py: 0.25, borderRadius: 1, fontSize: 11, fontWeight: 600 }}>🤖 AI</Box>
                                                                    <Box component="span" sx={{ color: '#0068ff', fontStyle: 'italic' }}>Đang suy nghĩ...</Box>
                                                                </Box>
                                                            );
                                                        }

                                                        const lastMsg = conversation.lastMessage;
                                                        if (!lastMsg) return 'Bắt đầu cuộc trò chuyện mới';

                                                        // Get sender prefix for group chats
                                                        const getSenderPrefix = () => {
                                                            if (!isGroup) return '';
                                                            if (lastMsg.senderId === user?.id) return 'Bạn: ';
                                                            const sender = conversation.participants.find(p => p.user._id === lastMsg.senderId)?.user;
                                                            return sender ? `${sender.firstName || ''}: ` : '';
                                                        };

                                                        const prefix = getSenderPrefix();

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
                                                            case 'IMAGE':
                                                                return lastMsg.senderId === user?.id ? 'Bạn đã gửi một ảnh' : prefix + 'đã gửi một ảnh';
                                                            case 'VIDEO':
                                                                return lastMsg.senderId === user?.id ? 'Bạn đã gửi một video' : prefix + 'đã gửi một video';
                                                            case 'FILE':
                                                                return lastMsg.senderId === user?.id ? 'Bạn đã gửi một tệp' : prefix + 'đã gửi một tệp';
                                                            case 'POST':
                                                                return lastMsg.senderId === user?.id ? 'Bạn đã chia sẻ bài viết' : prefix + 'đã chia sẻ bài viết';
                                                            case 'SYSTEM':
                                                                return lastMsg.content || 'Thông báo';
                                                            case "CHATBOT": {
                                                                const textOnly = (lastMsg.content || 'Tin nhắn từ Chatbot').replace(/<[^>]*>?/gm, '');
                                                                return "AI Assistant: " + textOnly;
                                                            }
                                                            default: {
                                                                if (lastMsg.attachments && lastMsg.attachments.length > 0 && !lastMsg.content) {
                                                                    return lastMsg.senderId === user?.id ? 'Bạn đã gửi ảnh' : prefix + 'đã gửi ảnh';
                                                                }
                                                                const rawString = typeof lastMsg.content === 'string' ? lastMsg.content : '';
                                                                const textOnly = rawString.replace(/<[^>]*>?/gm, '');

                                                                if (textOnly.trim().toLowerCase().startsWith('/ai')) {
                                                                    return (
                                                                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                                            <Box component="span" sx={{ bgcolor: isDark ? 'rgba(0,104,255,0.2)' : '#eaf3ff', color: '#0068ff', px: 0.75, borderRadius: 1, fontSize: 11, fontWeight: 600 }}>🤖 Lệnh AI</Box>
                                                                            <span>{prefix}{textOnly.substring(3).trim() || '...'}</span>
                                                                        </Box>
                                                                    );
                                                                }

                                                                // Giữ nguyên ReactNode từ format cũ
                                                                const plainContent = (renderContentWithMentionsPlain(lastMsg.content) || 'Bắt đầu cuộc trò chuyện mới');
                                                                return (
                                                                    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                                                        {prefix && <span>{prefix}</span>}
                                                                        <span>{plainContent}</span>
                                                                    </Box>
                                                                );
                                                            }
                                                        }
                                                    })()}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary" fontSize={12} sx={{ whiteSpace: 'nowrap' }}>
                                                    · {conversation.lastMessageAt ? formatTime(conversation.lastMessageAt) : ''}
                                                </Typography>
                                            </Box>
                                        }
                                    />
                                    {/* Unread Count Badge */}
                                    {(() => {
                                        return null;
                                    })()}
                                </ListItemButton>
                            );
                        })}
                </List>
            </Box>

            {/* Footer */}
            <Box
                sx={{
                    p: 1.5,
                    borderTop: `1px solid ${theme.palette.divider}`,
                    textAlign: 'center',
                }}
            >
                <Typography
                    onClick={() => router.push('/chat')}
                    sx={{
                        color: 'primary.main',
                        fontSize: '14px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        '&:hover': {
                            textDecoration: 'underline',
                        },
                    }}
                >
                    Xem tất cả trong Messenger
                </Typography>
            </Box>
        </Paper>
    );
}
