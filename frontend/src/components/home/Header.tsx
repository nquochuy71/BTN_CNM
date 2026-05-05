'use client';

import { useState, useEffect } from 'react';
import { AppBar, Toolbar, Box, IconButton, Avatar, Badge, ClickAwayListener, Tooltip, Typography, useTheme, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText, useMediaQuery } from '@mui/material';
import {
    Search as SearchIcon,
    Home as HomeIcon,
    HomeOutlined as HomeOutlinedIcon,
    People as PeopleIcon,
    PeopleOutline as PeopleOutlinedIcon,
    OndemandVideo as OndemandVideoIcon,
    OndemandVideoOutlined as OndemandVideoOutlinedIcon,
    Groups as GroupsIcon,
    GroupsOutlined as GroupsOutlinedIcon,
    SportsEsports as GamesIcon,
    SportsEsportsOutlined as GamesOutlinedIcon,
    Apps as AppsIcon,
    Message as MessageIcon,
    Notifications as NotificationsIcon,
    Bookmark as BookmarkIcon
} from '@mui/icons-material';
import Link from 'next/link';
import { useAuthStore } from '@/stores/useAuthStore';
import { useConversationByUserId } from '@/queries/useConversationQueries';
import { useRouter } from 'next/navigation';

import AvatarMenu from '../AvatarMenu';
import ChatPopup from '@/components/chats/ChatPopup';
import NotificationPopup from '@/components/NotificationPopup';
import HeaderSearchBox from '@/components/home/HeaderSearchBox';
import { usePathname } from 'next/navigation';
import { useSocket } from '@/contexts/SocketContext';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/constants/query-keys';
import { ConversationResponseData } from '@/types/conversation';
import { MessageResponse } from '@/types/chat';
import { CLIENT_PATH } from '@/constants/paths';
import { getAvatarFallback, normalizeAvatarUrl } from '@/utils/avatarFallback';
import { notificationService } from '@/services/notification.service';

export default function Header() {
    const { user } = useAuthStore();
    const pathname = usePathname();
    const router = useRouter();
    const [showChatPopup, setShowChatPopup] = useState(false);
    const [showNotificationPopup, setShowNotificationPopup] = useState(false);
    const [showAvatarMenu, setShowAvatarMenu] = useState(false);
    const [chatUnreadCount, setChatUnreadCount] = useState(0);
    const [notificationUnreadCount, setNotificationUnreadCount] = useState(0);
    const { socketChat, socketNotification } = useSocket();
    const queryClient = useQueryClient();
    const [mobileOpen, setMobileOpen] = useState(false);

    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const isCompactHeaderRange = useMediaQuery('(min-width:946px) and (max-width:990px)');
    const userAvatar = normalizeAvatarUrl(user?.avatar);
    const userAvatarFallback = getAvatarFallback({
        fullName: user?.fullName,
        username: user?.username,
        seed: user?.username || user?.id,
    });

    // Keep conversations loaded in the header so the unread badge updates even when the popup is closed.
    const { data: listConversation, isLoading: isLoadingConversations, refetch: refetchConversations } = useConversationByUserId(
        user?.id || ""
    );




    const getUnreadCountForUser = (unreadCount: unknown, userId?: string): number => {
        if (!userId) return 0;
        if (typeof unreadCount === 'number' && Number.isFinite(unreadCount)) return Math.max(0, unreadCount);
        if (unreadCount && typeof unreadCount === 'object') {
            const value = Number((unreadCount as Record<string, unknown>)[userId]);
            return Number.isFinite(value) ? Math.max(0, value) : 0;
        }
        return 0;
    };

    const isConversationMutedForUser = (conversation: ConversationResponseData, userId?: string): boolean => {
        if (!userId) return false;
        const participantMuted = conversation.participants?.some(
            (participant) => participant.user?._id === userId && participant.isMuted
        );
        return Boolean(participantMuted || conversation.mutedBy?.includes(userId));
    };

    const getTotalUnread = (conversations: ConversationResponseData[], userId?: string): number => {
        return conversations.reduce((acc, conv) => {
            if (isConversationMutedForUser(conv, userId)) return acc;
            return acc + getUnreadCountForUser(conv.unreadCount, userId);
        }, 0);
    };

    // Calculate total unread count from conversations
    useEffect(() => {
        const fetchUnreadCount = () => {
            if (listConversation?.data && user?.id) {
                setChatUnreadCount(getTotalUnread(listConversation.data, user.id));
            }
        }
        fetchUnreadCount();
    }, [listConversation, user?.id]);

    // Fetch initial notification unread count and listen to socket updates
    useEffect(() => {
        if (!user?.id) return;

        const fetchNotificationUnreadCount = async () => {
            try {
                const data = await notificationService.getUnreadCount();
                if (data && typeof data.unreadCount === 'number') {
                    setNotificationUnreadCount(data.unreadCount);
                }
            } catch (error) {
                console.error("Failed to fetch notification unread count:", error);
            }
        };

        fetchNotificationUnreadCount();

        if (socketNotification) {
            const handleNewNotification = () => {
                setNotificationUnreadCount(prev => prev + 1);
            };

            const handleUnreadCountUpdate = ({ count }: { count: number }) => {
                setNotificationUnreadCount(count);
            };

            socketNotification.on('newNotification', handleNewNotification);
            socketNotification.on('unreadCountUpdate', handleUnreadCountUpdate);

            return () => {
                socketNotification.off('newNotification', handleNewNotification);
                socketNotification.off('unreadCountUpdate', handleUnreadCountUpdate);
            };
        }
    }, [user?.id, socketNotification]);

    // Real-time updates for conversations and unread count
    useEffect(() => {
        if (!socketChat || !user?.id) return;

        const getCurrentUserParticipant = (conversation: ConversationResponseData) =>
            conversation.participants?.find((participant) => participant.user?._id === user.id);

        const isPinnedForCurrentUser = (conversation: ConversationResponseData) =>
            Boolean(getCurrentUserParticipant(conversation)?.isPinned);

        const toTimestamp = (value: unknown): number => {
            if (!value) return 0;
            if (value instanceof Date) return value.getTime();

            if (typeof value === 'number') {
                return Number.isFinite(value) ? value : 0;
            }

            const parsed = Date.parse(String(value));
            return Number.isNaN(parsed) ? 0 : parsed;
        };

        const sortConversationsWithPinnedLock = (
            nextConversations: ConversationResponseData[],
            previousConversations: ConversationResponseData[] = nextConversations,
        ) => {
            const pinnedReferenceOrder = new Map<string, number>();

            previousConversations.forEach((conversation, index) => {
                if (isPinnedForCurrentUser(conversation)) {
                    pinnedReferenceOrder.set(conversation._id, index);
                }
            });

            return [...nextConversations].sort((a, b) => {
                const aPinned = isPinnedForCurrentUser(a);
                const bPinned = isPinnedForCurrentUser(b);

                if (aPinned !== bPinned) {
                    return aPinned ? -1 : 1;
                }

                if (aPinned && bPinned) {
                    const aRef = pinnedReferenceOrder.get(a._id);
                    const bRef = pinnedReferenceOrder.get(b._id);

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

        // Update unread count when new message arrives
        const handleGlobalMessageNew = (msg: MessageResponse) => {
            // Increment unread count if message is not from current user
            const senderId = typeof msg.senderId === 'object' ? msg.senderId._id : msg.senderId;
            const messageConversationId = String((msg as any)?.conversationId || '');
            if (!messageConversationId) return;
            const isFromOther = String(senderId || '') !== user.id;
            let cacheHadConversation = false;

            // Update conversation data if popup is open
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user.id],
                (oldData) => {
                    if (!oldData?.data) return oldData;

                    const previousConversations = oldData.data;
                    cacheHadConversation = previousConversations.some((conv) => conv._id === messageConversationId);

                    return {
                        ...oldData,
                        data: sortConversationsWithPinnedLock(oldData.data.map(conv => {
                            if (conv._id === messageConversationId) {
                                // Update unread count for this conversation
                                const unreadFromServer = (msg as any)?._unreadCount;
                                let newUnreadCount = getUnreadCountForUser(conv.unreadCount, user.id);

                                if (typeof unreadFromServer === 'object' && unreadFromServer !== null) {
                                    const value = Number((unreadFromServer as Record<string, unknown>)[user.id]);
                                    if (Number.isFinite(value)) {
                                        newUnreadCount = Math.max(0, value);
                                    } else if (isFromOther) {
                                        newUnreadCount += 1;
                                    }
                                } else if (typeof unreadFromServer === 'number' && Number.isFinite(unreadFromServer)) {
                                    newUnreadCount = Math.max(0, unreadFromServer);
                                } else if (isFromOther) {
                                    newUnreadCount += 1;
                                }

                                const messageCreatedAt = (msg as any)?.createdAt || new Date().toISOString();

                                return {
                                    ...conv,
                                    lastMessage: {
                                        _id: msg._id,
                                        type: msg.type,
                                        content: msg.content || '',
                                        createdAt: new Date(messageCreatedAt),
                                        senderId: senderId,
                                        attachments: msg.attachments,
                                    },
                                    lastMessageAt: new Date(messageCreatedAt),
                                    unreadCount: newUnreadCount,
                                };
                            }
                            return conv;
                        }), previousConversations)
                    };
                }
            );

            const latestData = queryClient.getQueryData<{ data: ConversationResponseData[] }>([
                QUERY_KEYS.CONVERSATION_BY_USER,
                user.id,
            ]);

            if (latestData?.data) {
                setChatUnreadCount(getTotalUnread(latestData.data, user.id));
            }

            if (!cacheHadConversation) {
                void refetchConversations();
            }
        };

        // Handle unread count update from server
        const handleUnreadCountUpdate = (data: { conversationId: string; unreadCount: number | Record<string, number> }) => {
            const unreadCount = getUnreadCountForUser(data.unreadCount, user.id);
            let cacheHadConversation = false;
            // Recalculate total unread
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user.id],
                (oldData) => {
                    if (!oldData?.data) return oldData;

                    cacheHadConversation = oldData.data.some((conv) => conv._id === data.conversationId);

                    const updatedData = oldData.data.map(conv => {
                        if (conv._id === data.conversationId) {
                            return { ...conv, unreadCount };
                        }
                        return conv;
                    });

                    // Recalculate total
                    setChatUnreadCount(getTotalUnread(updatedData, user.id));

                    return { ...oldData, data: updatedData };
                }
            );

            if (!cacheHadConversation) {
                void refetchConversations();
            }
        };

        // Handle message read - decrease unread count
        const handleMessageRead = (data: { conversationId: string; userId: string }) => {
            if (data.userId === user.id) {
                queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                    [QUERY_KEYS.CONVERSATION_BY_USER, user.id],
                    (oldData) => {
                        if (!oldData?.data) return oldData;

                        const updatedData = oldData.data.map(conv => {
                            if (conv._id === data.conversationId) {
                                return {
                                    ...conv,
                                    unreadCount: 0
                                };
                            }
                            return conv;
                        });

                        // Recalculate total
                        setChatUnreadCount(getTotalUnread(updatedData, user.id));

                        return { ...oldData, data: updatedData };
                    }
                );
            }
        };

        // Listen for conversation updates to refresh conversations
        const handleConversationUpdate = () => {
            void refetchConversations();
        };

        const handleConversationCreated = (data: ConversationResponseData | { conversation?: ConversationResponseData }) => {
            const incomingConversation = (data as any)?.conversation || data;
            const incomingConversationId = String(incomingConversation?._id || '');

            if (!incomingConversationId) {
                void refetchConversations();
                return;
            }

            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user.id],
                (oldData) => {
                    if (!oldData?.data) {
                        return oldData;
                    }

                    const previousConversations = oldData.data;
                    const existingConversation = previousConversations.find((conversation) => conversation._id === incomingConversationId);

                    const mergedConversation = existingConversation
                        ? {
                            ...existingConversation,
                            ...incomingConversation,
                            participants: incomingConversation.participants || existingConversation.participants,
                        }
                        : incomingConversation;

                    const withoutCurrent = previousConversations.filter((conversation) => conversation._id !== incomingConversationId);
                    const nextConversations = sortConversationsWithPinnedLock([mergedConversation, ...withoutCurrent], previousConversations);

                    setChatUnreadCount(getTotalUnread(nextConversations, user.id));

                    return { ...oldData, data: nextConversations };
                }
            );

            void refetchConversations();
        };

        // Update notification unread count
        const handleNotificationUnreadUpdate = (data: { count: number }) => {
            setNotificationUnreadCount(data.count);
        };

        // Handle mute toggle update - update mutedBy in conversation cache
        const handleMuteUpdated = (data: { conversationId: string; userId: string; isMuted: boolean }) => {
            console.log('🔔 Mute status updated:', data);
            queryClient.setQueryData<{ data: ConversationResponseData[] }>(
                [QUERY_KEYS.CONVERSATION_BY_USER, user.id],
                (oldData) => {
                    if (!oldData?.data) return oldData;

                    return {
                        ...oldData,
                        data: oldData.data.map(conv => {
                            if (conv._id === data.conversationId) {
                                const currentMutedBy = conv.mutedBy || [];
                                let newMutedBy: string[];

                                if (data.isMuted) {
                                    // Add user to mutedBy if not already there
                                    newMutedBy = currentMutedBy.includes(data.userId)
                                        ? currentMutedBy
                                        : [...currentMutedBy, data.userId];
                                } else {
                                    // Remove user from mutedBy
                                    newMutedBy = currentMutedBy.filter(id => id !== data.userId);
                                }

                                return { ...conv, mutedBy: newMutedBy };
                            }
                            return conv;
                        })
                    };
                }
            );
        };



        socketChat.on("message:new", handleGlobalMessageNew);
        socketChat.on("conversation:unread:update", handleUnreadCountUpdate);
        socketChat.on("conversation:unread:reset", handleUnreadCountUpdate);
        socketChat.on("message:read", handleMessageRead);
        socketChat.on("conversation:read", handleMessageRead);
        socketChat.on("conversation:member:added", handleConversationUpdate);
        socketChat.on("conversation:member:removed", handleConversationUpdate);
        socketChat.on("conversation:member:left", handleConversationUpdate);
        socketChat.on("conversation:owner:transferred", handleConversationUpdate);
        socketChat.on("conversation:kicked", handleConversationUpdate);
        socketChat.on("conversation:avatar:updated", handleConversationUpdate);
        socketChat.on("conversation:name:updated", handleConversationUpdate);
        socketChat.on("conversation:nickname:updated", handleConversationUpdate);
        socketChat.on("conversation:settings:updated", handleConversationUpdate);
        socketChat.on("conversation:created", handleConversationCreated);
        socketChat.on("conversation:mute:updated", handleMuteUpdated);

        return () => {
            socketChat.off("message:new", handleGlobalMessageNew);
            socketChat.off("conversation:unread:update", handleUnreadCountUpdate);
            socketChat.off("conversation:unread:reset", handleUnreadCountUpdate);
            socketChat.off("message:read", handleMessageRead);
            socketChat.off("conversation:read", handleMessageRead);
            socketChat.off("conversation:member:added", handleConversationUpdate);
            socketChat.off("conversation:member:removed", handleConversationUpdate);
            socketChat.off("conversation:member:left", handleConversationUpdate);
            socketChat.off("conversation:owner:transferred", handleConversationUpdate);
            socketChat.off("conversation:kicked", handleConversationUpdate);
            socketChat.off("conversation:avatar:updated", handleConversationUpdate);
            socketChat.off("conversation:name:updated", handleConversationUpdate);
            socketChat.off("conversation:nickname:updated", handleConversationUpdate);
            socketChat.off("conversation:settings:updated", handleConversationUpdate);
            socketChat.off("conversation:created", handleConversationCreated);
            socketChat.off("conversation:mute:updated", handleMuteUpdated);
        };
    }, [socketChat, user?.id, queryClient, showChatPopup, refetchConversations]);

    // Fetch conversations when popup opens
    useEffect(() => {
        if (showChatPopup && user?.id) {
            refetchConversations();
        }
    }, [showChatPopup, user?.id, refetchConversations]);

    const isDark = theme.palette.mode === 'dark';

    // Theme variables
    const searchBg = isDark ? 'rgba(255,255,255,0.1)' : '#f0f2f5';
    const searchHoverBg = isDark ? 'rgba(255,255,255,0.15)' : '#e4e6eb';
    const iconBg = isDark ? 'rgba(255,255,255,0.1)' : '#e4e6eb';
    const iconActiveBg = isDark ? 'rgba(255,255,255,0.15)' : '#d8dadf';

    const handleDrawerToggle = () => {
        setMobileOpen(!mobileOpen);
    };

    const drawerContent = (
        <Box sx={{ width: 280, pt: 2 }} role="presentation" onClick={handleDrawerToggle}>
            <List>
                {[
                    { label: 'Trang chủ', icon: <HomeIcon />, path: '/' },
                    { label: 'Bạn bè', icon: <PeopleIcon />, path: '/friends' },
                    { label: 'Watch', icon: <OndemandVideoIcon />, path: '/reels' },
                    { label: 'Nhóm', icon: <GroupsIcon />, path: '/groups' },
                    { label: 'Gamestore', icon: <GamesIcon />, path: '/game' },
                    { label: 'Đã lưu', icon: <BookmarkIcon />, path: '/saved' },
                ].map((text) => (
                    <ListItem key={text.label} disablePadding>
                        <ListItemButton onClick={() => router.push(text.path)}>
                            <ListItemIcon sx={{ color: 'primary.main' }}>
                                {text.icon}
                            </ListItemIcon>
                            <ListItemText primary={text.label} primaryTypographyProps={{ fontWeight: 600 }} />
                        </ListItemButton>
                    </ListItem>
                ))}
            </List>
        </Box>
    );

    return (
        <>
            <AppBar
                position="fixed"
                sx={{
                    bgcolor: 'background.paper',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                    borderBottom: `1px solid ${theme.palette.divider}`
                }}
            >
                <Toolbar sx={{ justifyContent: 'space-between', py: 0.5 }}>
                    {/* Left Section - Logo & Search */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, minWidth: 0 }}>
                        {isMobile ? (
                            <Box
                                onClick={handleDrawerToggle}
                                sx={{
                                    width: 40,
                                    height: 40,
                                    borderRadius: '50%',
                                    bgcolor: '#0068ff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '20px',
                                    fontWeight: 'bold',
                                    color: 'white',
                                    cursor: 'pointer',
                                    '&:hover': {
                                        opacity: 0.9
                                    }
                                }}
                            >
                                Z
                            </Box>
                        ) : (
                            <Link href={CLIENT_PATH.HOME} style={{ textDecoration: 'none' }}>
                                <Box
                                    sx={{
                                        width: 40,
                                        height: 40,
                                        borderRadius: '50%',
                                        bgcolor: '#0068ff',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '20px',
                                        fontWeight: 'bold',
                                        color: 'white',
                                        cursor: 'pointer',
                                        '&:hover': {
                                            opacity: 0.9
                                        }
                                    }}
                                >
                                    Z
                                </Box>
                            </Link>
                        )}

                        <HeaderSearchBox />
                    </Box>

                    {/* Center Section - Navigation */}
                    <Box
                        sx={{
                            display: { xs: 'none', md: 'flex' },
                            gap: { md: 0.25, lg: 1 },
                            flex: 2,
                            justifyContent: 'center',
                            minWidth: 0,
                        }}
                    >
                        <Tooltip title="Trang chủ" arrow placement="bottom">
                            <Link href={CLIENT_PATH.HOME} style={{ textDecoration: 'none' }}>
                                <IconButton
                                    sx={{
                                        px: { md: 2.25, lg: 4 },
                                        py: 1.5,
                                        borderRadius: pathname === CLIENT_PATH.HOME ? 0 : 2,
                                        borderBottom: pathname === CLIENT_PATH.HOME ? '3px solid' : 'none',
                                        borderBottomColor: 'primary.main',
                                        color: pathname === CLIENT_PATH.HOME ? 'primary.main' : 'text.secondary',
                                    }}
                                >
                                    {pathname === CLIENT_PATH.HOME ? <HomeIcon sx={{ fontSize: 28 }} /> : <HomeOutlinedIcon sx={{ fontSize: 28 }} />}
                                </IconButton>
                            </Link>
                        </Tooltip>
                        <Tooltip title="Bạn bè" arrow placement="bottom">
                            <Link href="/friends" style={{ textDecoration: 'none' }}>
                                <IconButton
                                    sx={{
                                        px: { md: 2.25, lg: 4 },
                                        py: 1.5,
                                        borderRadius: pathname === CLIENT_PATH.FRIENDS ? 0 : 2,
                                        borderBottom: pathname === CLIENT_PATH.FRIENDS ? '3px solid' : 'none',
                                        borderBottomColor: 'primary.main',
                                        color: pathname === CLIENT_PATH.FRIENDS ? 'primary.main' : 'text.secondary',
                                    }}
                                >
                                    {pathname === CLIENT_PATH.FRIENDS ? <PeopleIcon sx={{ fontSize: 28 }} /> : <PeopleOutlinedIcon sx={{ fontSize: 28 }} />}
                                </IconButton>
                            </Link>
                        </Tooltip>
                        <Tooltip title="Thước phim" arrow placement="bottom">
                            <Link href={CLIENT_PATH.REELS} style={{ textDecoration: 'none' }}>
                                <IconButton
                                    sx={{
                                        px: { md: 2.25, lg: 4 },
                                        py: 1.5,
                                        borderRadius: pathname === CLIENT_PATH.REELS ? 0 : 2,
                                        borderBottom: pathname === CLIENT_PATH.REELS ? '3px solid' : 'none',
                                        borderBottomColor: 'primary.main',
                                        color: pathname === CLIENT_PATH.REELS ? 'primary.main' : 'text.secondary',
                                    }}
                                >
                                    {pathname === CLIENT_PATH.REELS ? <OndemandVideoIcon sx={{ fontSize: 28 }} /> : <OndemandVideoOutlinedIcon sx={{ fontSize: 28 }} />}
                                </IconButton>
                            </Link>
                        </Tooltip>
                        <Tooltip title="Nhóm" arrow placement="bottom">
                            <Link href={CLIENT_PATH.GROUPS} style={{ textDecoration: 'none' }}>
                                <IconButton
                                    sx={{
                                        px: { md: 2.25, lg: 4 },
                                        py: 1.5,
                                        borderRadius: pathname?.startsWith(CLIENT_PATH.GROUPS) ? 0 : 2,
                                        borderBottom: pathname?.startsWith(CLIENT_PATH.GROUPS) ? '3px solid' : 'none',
                                        borderBottomColor: 'primary.main',
                                        color: pathname?.startsWith(CLIENT_PATH.GROUPS) ? 'primary.main' : 'text.secondary',
                                    }}
                                >
                                    {pathname?.startsWith(CLIENT_PATH.GROUPS) ? <GroupsIcon sx={{ fontSize: 28 }} /> : <GroupsOutlinedIcon sx={{ fontSize: 28 }} />}
                                </IconButton>
                            </Link>
                        </Tooltip>
                        <Tooltip title="Trò chơi" arrow placement="bottom">
                            <Link href={CLIENT_PATH.GAMES} style={{ textDecoration: 'none' }}>
                                <IconButton
                                    sx={{
                                        px: { md: 2.25, lg: 4 },
                                        py: 1.5,
                                        borderRadius: pathname === CLIENT_PATH.GAMES ? 0 : 2,
                                        borderBottom: pathname === CLIENT_PATH.GAMES ? '3px solid' : 'none',
                                        borderBottomColor: 'primary.main',
                                        color: pathname === CLIENT_PATH.GAMES ? 'primary.main' : 'text.secondary',
                                    }}
                                >
                                    {pathname === CLIENT_PATH.GAMES ? <GamesIcon sx={{ fontSize: 28 }} /> : <GamesOutlinedIcon sx={{ fontSize: 28 }} />}
                                </IconButton>
                            </Link>
                        </Tooltip>
                    </Box>


                    {/* Right Section - Icons & Avatar */}
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: { xs: 0.5, md: 0.75, lg: 1 },
                            flex: 1,
                            justifyContent: 'flex-end',
                            position: 'relative',
                            minWidth: isCompactHeaderRange ? 156 : 0,
                            flexShrink: 0,
                        }}
                    >
                        <IconButton
                            sx={{
                                bgcolor: iconBg,
                                width: 40,
                                height: 40,
                                '@media (min-width:946px) and (max-width:990px)': {
                                    display: 'none',
                                },
                            }}
                        >
                            <AppsIcon sx={{ color: 'text.primary' }} />
                        </IconButton>

                        <Box sx={{ position: 'relative' }}>
                            <IconButton
                                onClick={() => {
                                    setShowChatPopup(!showChatPopup);
                                    setShowNotificationPopup(false);
                                }}
                                sx={{
                                    bgcolor: showChatPopup
                                        ? iconActiveBg
                                        : iconBg,
                                    width: 40,
                                    height: 40,
                                }}
                            >
                                <Badge badgeContent={chatUnreadCount > 0 ? chatUnreadCount : undefined} color="error">
                                    <MessageIcon sx={{ color: 'text.primary' }} />
                                </Badge>
                            </IconButton>

                            {showChatPopup && (
                                <ClickAwayListener onClickAway={() => setShowChatPopup(false)}>
                                    <Box>
                                        <ChatPopup
                                            conversations={listConversation?.data || []}
                                            isLoading={isLoadingConversations}
                                            userId={user?.id}
                                        />
                                    </Box>
                                </ClickAwayListener>
                            )}
                        </Box>

                        <Box sx={{ position: 'relative' }}>
                            <IconButton
                                onClick={() => {
                                    setShowNotificationPopup(!showNotificationPopup);
                                    setShowChatPopup(false);
                                }}
                                sx={{
                                    bgcolor: showNotificationPopup
                                        ? iconActiveBg
                                        : iconBg,
                                    width: 40,
                                    height: 40,
                                }}
                            >
                                <Badge badgeContent={notificationUnreadCount > 0 ? notificationUnreadCount : undefined} color="error">
                                    <NotificationsIcon sx={{ color: 'text.primary' }} />
                                </Badge>
                            </IconButton>

                            {showNotificationPopup && (
                                <ClickAwayListener onClickAway={() => setShowNotificationPopup(false)}>
                                    <Box>
                                        <NotificationPopup 
                                            onUnreadCountChange={setNotificationUnreadCount} 
                                            onClose={() => setShowNotificationPopup(false)}
                                        />
                                    </Box>
                                </ClickAwayListener>
                            )}
                        </Box>

                        <Box sx={{ position: 'relative' }}>
                            <Avatar
                                onClick={() => {
                                    setShowAvatarMenu(!showAvatarMenu);
                                    setShowChatPopup(false);
                                    setShowNotificationPopup(false);
                                }}
                                sx={{
                                    width: 40,
                                    height: 40,
                                    cursor: 'pointer',
                                    border: showAvatarMenu ? `2px solid ${theme.palette.primary.main}` : 'none',
                                    bgcolor: userAvatar ? 'transparent' : userAvatarFallback.backgroundColor,
                                    color: '#ffffff',
                                    fontWeight: 700,
                                }}
                                alt={user?.fullName || user?.username || 'User'}
                                src={userAvatar || undefined}
                            >
                                {!userAvatar && userAvatarFallback.initials}
                            </Avatar>

                            {showAvatarMenu && (
                                <ClickAwayListener onClickAway={() => setShowAvatarMenu(false)}>
                                    <Box>
                                        <AvatarMenu onClose={() => setShowAvatarMenu(false)} />
                                    </Box>
                                </ClickAwayListener>
                            )}
                        </Box>
                    </Box>
                </Toolbar>
            </AppBar>
            <Drawer
                anchor="left"
                open={mobileOpen}
                onClose={handleDrawerToggle}
                ModalProps={{
                    keepMounted: true, // Better open performance on mobile.
                }}
                sx={{
                    display: { xs: 'block', md: 'none' },
                    '& .MuiDrawer-paper': { boxSizing: 'border-box', width: 280 },
                }}
            >
                {drawerContent}
            </Drawer>
        </>
    );
}
