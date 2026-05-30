'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
    Box,
    Paper,
    Typography,
    IconButton,
    List,
    ListItemButton,
    ListItemAvatar,
    Avatar,
    ListItemText,
    Skeleton,
    useTheme,
    alpha,
    Button,
    CircularProgress,
} from '@mui/material';
import {
    Visibility as DoneAllIcon,
    Done as ReadDoneIcon,
    Groups as GroupsIcon,
    Comment as CommentIcon,
    ReplyOutlined as ReplyIcon,
    Favorite as FavoriteIcon,
    Info as InfoIcon,
} from '@mui/icons-material';
import { notificationService } from '@/services/notification.service';

import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSocket } from '@/contexts/SocketContext';
import { timeAgo } from '@/utils/formatDate';
import { Notification } from '@/types/notification';
import { FriendType } from '@/types/account';

interface NotificationPopupProps {
    onUnreadCountChange?: (count: number) => void;
    onClose?: () => void;
}

export default function NotificationPopup({ onUnreadCountChange, onClose }: NotificationPopupProps) {
    const router = useRouter();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';
    const { user, accessToken } = useAuthStore();
    const { socketRelationship, socketNotification } = useSocket();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [friendRequests, setFriendRequests] = useState<FriendType[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'invitations'>('all');
    // Pagination state for each tab
    const [paginationState, setPaginationState] = useState<{
        all: { currentPage: number; totalPages: number; hasMore: boolean };
        unread: { currentPage: number; totalPages: number; hasMore: boolean };
        invitations: { currentPage: number; totalPages: number; hasMore: boolean };
    }>({
        all: { currentPage: 1, totalPages: 1, hasMore: false },
        unread: { currentPage: 1, totalPages: 1, hasMore: false },
        invitations: { currentPage: 1, totalPages: 1, hasMore: false },
    });
    const socketRef = useRef<Socket | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);


    const hoverBg = isDark ? 'rgba(255,255,255,0.1)' : 'action.hover';
    const selectedBg = isDark ? alpha(theme.palette.primary.main, 0.3) : alpha(theme.palette.primary.main, 0.1);

    // Connect to notification socket
    useEffect(() => {
        if (!socketNotification) return;

        const handleNewNotification = (notification: Notification) => {
            setNotifications(prev => [notification, ...prev]);
            setUnreadCount(prev => {
                const newCount = prev + 1;
                onUnreadCountChange?.(newCount);
                return newCount;
            });
        };

        const handleUnreadCountUpdate = ({ count }: { count: number }) => {
            setUnreadCount(count);
            onUnreadCountChange?.(count);
        };

        socketNotification.on('newNotification', handleNewNotification);
        socketNotification.on('unreadCountUpdate', handleUnreadCountUpdate);

        return () => {
            socketNotification.off('newNotification', handleNewNotification);
            socketNotification.off('unreadCountUpdate', handleUnreadCountUpdate);
        };
    }, [socketNotification, onUnreadCountChange]);

    // Load existing friend requests from API on mount
    useEffect(() => {
        if (!user?.id) return;
        const loadFriendRequests = async () => {
            try {
                const res = await import('@/services/relationship.service');
                const response = await res.relationshipService.getReceivedFriendRequests();
                console.log('🔔 [NotificationPopup] Loaded friend requests:', response?.data);
                if (response?.data) {
                    setFriendRequests(response.data);
                }
            } catch (error) {
                console.error('Failed to load friend requests:', error);
            }
        };
        loadFriendRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

    // Listen for realtime friend request updates
    useEffect(() => {
        if (!socketRelationship) return;

        const handleFriendReceived = (data: FriendType[]) => {
            console.log('🔔 [NotificationPopup] friend:received realtime', data);
            setFriendRequests(data || []);
        };

        socketRelationship.on('friend:received', handleFriendReceived);

        return () => {
            socketRelationship.off('friend:received', handleFriendReceived);
        };
    }, [socketRelationship]);

    // Load notifications - now respects activeTab
    const loadNotifications = useCallback(async (tab: 'all' | 'unread' | 'invitations' = 'all') => {
        try {
            setIsLoading(true);

            // Determine filter params based on tab
            const status = tab === 'unread' ? 'UNREAD' : undefined;
            const type = tab === 'invitations' ? 'GROUP_INVITATION' : undefined;

            const response = await notificationService.getNotifications(1, 8, status, type);
            setNotifications((response as any).notifications || (response as any).data || []);
            setUnreadCount((response as any).unreadCount || 0);
            setPaginationState(prev => ({
                ...prev,
                [tab]: {
                    currentPage: (response as any).page || 1,
                    totalPages: (response as any).totalPages || 1,
                    hasMore: ((response as any).page || 1) < ((response as any).totalPages || 1),
                },
            }));
            onUnreadCountChange?.((response as any).unreadCount || 0);
        } catch (error) {
            console.error('Failed to load notifications:', error);
        } finally {
            setIsLoading(false);
        }
    }, [onUnreadCountChange]);

    // Load on mount and when tab changes
    useEffect(() => {
        loadNotifications(activeTab);
    }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

    // Get current tab pagination
    const currentPagination = paginationState[activeTab];

    // Load more notifications (infinite scroll)
    const loadMoreNotifications = useCallback(async () => {
        if (isLoadingMore || !currentPagination.hasMore) return;

        try {
            setIsLoadingMore(true);
            const nextPage = currentPagination.currentPage + 1;

            // Determine filter params based on activeTab
            const status = activeTab === 'unread' ? 'UNREAD' : undefined;
            const type = activeTab === 'invitations' ? 'GROUP_INVITATION' : undefined;

            const response = await notificationService.getNotifications(nextPage, 8, status, type);

            setNotifications(prev => [...prev, ...((response as any).notifications || (response as any).data || [])]);
            setPaginationState(prev => ({
                ...prev,
                [activeTab]: {
                    currentPage: (response as any).page || 1,
                    totalPages: (response as any).totalPages || 1,
                    hasMore: ((response as any).page || 1) < ((response as any).totalPages || 1),
                },
            }));
        } catch (error) {
            console.error('Failed to load more notifications:', error);
        } finally {
            setIsLoadingMore(false);
        }
    }, [activeTab, currentPagination.currentPage, currentPagination.hasMore, isLoadingMore]);


    // Mark as read
    const handleMarkAsRead = async (notificationId: string) => {
        try {
            await notificationService.markAsRead(notificationId);
            // setNotifications(prev =>
            //     prev.map(n =>
            //         n._id === notificationId ? { ...n, status: "READ" } : n
            //     )
            // );
            setUnreadCount(prev => Math.max(0, prev - 1));
            onUnreadCountChange?.(Math.max(0, unreadCount - 1));
        } catch (error) {
            console.error('Failed to mark as read:', error);
        }
    };

    // Mark all as read
    const handleMarkAllAsRead = async () => {
        try {
            await notificationService.markAllAsRead();
            // setNotifications(prev => prev.map(n => ({ ...n, status: "READ" })));
            setUnreadCount(0);
            onUnreadCountChange?.(0);
            toast.success('Đã đánh dấu tất cả là đã đọc');
        } catch (error) {
            console.error('Failed to mark all as read:', error);
        }
    };

    // Navigate to related content
    const handleNotificationClick = (notification: Notification) => {
        // Mark as read first
        if (notification.status === "UNREAD") {
            handleMarkAsRead(notification._id);
        }

        // Navigate based on notification type
        if (notification.groupId) {
            router.push(`/groups/${notification.groupId._id}`);
        } else if (notification.postId) {
            // Determine action based on notification type
            let actionStr = '';
            if (notification.type === 'POST_COMMENTED' || notification.type === 'COMMENT_REPLIED') {
                actionStr = '&action=comment';
            } else if (notification.type === 'POST_REACTED' || notification.type === 'COMMENT_REACTED') {
                actionStr = '&action=react';
            }
            
            // Navigate to post if postId exists
            router.push(`/?postId=${notification.postId}${actionStr}`);
        } else if (
            (notification.type === "FRIEND_REQUEST" || notification.type === "FRIEND_ACCEPTED") &&
            notification.senderId
        ) {
            router.push(`/profile/${notification.senderId.username || notification.senderId._id}`);
        }
        
        // Close popup after navigating
        if (onClose) {
            onClose();
        }
    };

    // Format time
    const formatTime = (date: string) => {
        try {
            return timeAgo(new Date(date));
        } catch {
            return '';
        }
    };

    const getNotificationIcon = (type: string, reactionType?: string) => {
        switch (type) {
            case "COMMENT_REPLIED":
                return <CommentIcon sx={{ color: 'white', fontSize: 14 }} />;
            case "POST_COMMENTED":
                return <CommentIcon sx={{ color: 'white', fontSize: 14 }} />;
            case "POST_REACTED":
            case "COMMENT_REACTED": {
                if (!reactionType) return <FavoriteIcon sx={{ color: 'white', fontSize: 14 }} />;
                const emojiMap: Record<string, string> = {
                    LIKE: "👍",
                    LOVE: "❤️",
                    HAHA: "😆",
                    WOW: "😮",
                    SAD: "😢",
                    ANGRY: "😡"
                };
                return <Typography sx={{ fontSize: 14, lineHeight: 1 }}>{emojiMap[reactionType.toUpperCase()] || "👍"}</Typography>;
            }
            case "POST_SHARED":
                return <ReplyIcon sx={{ color: 'white', fontSize: 14 }} />;
            case "GROUP_INVITATION":
            case "GROUP_ROLE_CHANGED":
            case "GROUP_OWNERSHIP_TRANSFERRED":
                return <GroupsIcon sx={{ color: 'white', fontSize: 14 }} />;
            case "SYSTEM":
                return <InfoIcon sx={{ color: 'white', fontSize: 14 }} />;
            default:
                return null;
        }
    };

    // No client-side filtering needed - backend already returns filtered data
    // Just use notifications directly

    // Calculate hasMore for current tab
    const getTabHasMore = () => {
        return currentPagination.hasMore;
    };

    // Group notifications by time
    const groupNotificationsByTime = () => {
        const now = new Date();
        const today: Notification[] = [];
        const earlier: Notification[] = [];

        notifications.forEach(n => {
            const notifDate = new Date(n.createdAt);
            const diffHours = (now.getTime() - notifDate.getTime()) / (1000 * 60 * 60);
            if (diffHours < 24) {
                today.push(n);
            } else {
                earlier.push(n);
            }
        });

        return { today, earlier };
    };

    const { today, earlier } = groupNotificationsByTime();
    // // Handle accept/decline group invitation
    // const handleAcceptInvitedGroup = async (accept: boolean, notificationId: string) => {
    //     try {
    //         await notificationService.respondToGroupInvitation(notificationId, accept ? "ACCEPT" : "REJECT");
    //         setNotifications(prev => prev.map(n => n._id === notificationId
    //             ? {
    //                 ...n,
    //                 actionStatus: accept ? 'ACCEPTED' : 'REJECTED',
    //                 status: "READ",
    //                 message: accept ? 'Bạn đã chấp nhận lời mời tham gia nhóm.' : 'Bạn đã từ chối lời mời tham gia nhóm.'
    //             }
    //             : n
    //         ));
    //     } catch {
    //         toast.error('Đã có lỗi xảy ra. Vui lòng thử lại sau.');
    //     }


    // }

    // Render notification item
    const renderNotificationItem = (notification: Notification) => (
        <ListItemButton
            key={notification._id}
            onClick={() => handleNotificationClick(notification)}
            sx={{
                py: 1.5,
                px: 1.5,
                mx: 1,
                gap: 1.5,
                borderRadius: '8px',
                bgcolor: notification.status === "UNREAD" ? (isDark ? alpha(theme.palette.primary.main, 0.15) : alpha(theme.palette.primary.main, 0.08)) : 'transparent',
                '&:hover': {
                    bgcolor: notification.status === "UNREAD" ? (isDark ? alpha(theme.palette.primary.main, 0.2) : alpha(theme.palette.primary.main, 0.12)) : 'action.hover',
                },
            }}
        >
            <ListItemAvatar sx={{ minWidth: 64 }}>
                <Box sx={{ position: 'relative' }}>
                    {notification.type === 'SYSTEM' ? (
                        <Avatar sx={{ width: 60, height: 60, bgcolor: 'primary.main' }}>
                            <InfoIcon sx={{ fontSize: 32 }} />
                        </Avatar>
                    ) : (
                        <Avatar
                            src={
                                notification.groupId?.avatar ||
                                notification.senderId?.avatar ||
                                ""
                            }
                            sx={{ width: 60, height: 60 }}
                        />
                    )}
                    {getNotificationIcon(notification.type, notification.metadata?.reactionType) && (
                        <Box
                            sx={{
                                position: 'absolute',
                                bottom: -2,
                                right: -2,
                                bgcolor:
                                    notification.type === "COMMENT_REPLIED" ? 'green' :
                                        notification.type === "POST_REACTED" ? theme.palette.background.paper :
                                            notification.type === "COMMENT_REACTED" ? theme.palette.background.paper :
                                                notification.type === "POST_COMMENTED" ? 'green' :
                                                    notification.type === "SYSTEM" ? 'error.main' : 'primary.main',
                                borderRadius: '50%',
                                width: 24,
                                height: 24,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: `2px solid ${theme.palette.background.paper}`,
                            }}
                        >
                            {getNotificationIcon(notification.type, notification.metadata?.reactionType)}
                        </Box>
                    )}
                </Box>
            </ListItemAvatar>
            <ListItemText
                disableTypography
                primary={
                    <Typography
                        sx={{
                            fontSize: 15,
                            fontWeight: notification.status === "UNREAD" ? 600 : 400,
                            color: 'text.primary',
                            display: '-webkit-box',
                            WebkitLineClamp: 3,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: 1.3,
                        }}
                    >
                        {notification.message}
                    </Typography>
                }
                secondary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                        {notification.type === "GROUP_INVITATION" && notification.actionStatus === 'PENDING' ? (
                            <>

                                {/* Chấp nhận */}
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        // handleAcceptInvitedGroup(true, notification._id);
                                    }}
                                    sx={{
                                        textTransform: 'none',
                                        fontSize: 12,
                                        borderRadius: 1,
                                        px: 1,
                                        color: 'primary.main',
                                        borderColor: 'primary.main',
                                        backgroundColor: 'transparent',
                                        boxShadow: 'none',
                                        '&:hover': {
                                            backgroundColor: 'primary.main',
                                            color: '#fff',
                                            borderColor: 'primary.main',
                                            boxShadow: 'none',
                                        },
                                    }}
                                >
                                    Chấp nhận
                                </Button>


                                {/* Từ chối */}
                                <Button
                                    size="small"
                                    variant="outlined"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        // handleAcceptInvitedGroup(false, notification._id);
                                    }}
                                    sx={{
                                        textTransform: 'none',
                                        fontSize: 12,
                                        borderRadius: 1,
                                        px: 1,
                                        color: 'error.main',
                                        borderColor: 'error.main',
                                        backgroundColor: 'transparent',
                                        boxShadow: 'none',
                                        '&:hover': {
                                            backgroundColor: 'error.main',
                                            color: '#fff',
                                            borderColor: 'error.main',
                                            boxShadow: 'none',
                                        },
                                    }}
                                >
                                    Từ chối
                                </Button>


                                <Typography
                                    sx={{
                                        fontSize: 13,
                                        color: notification.status === "UNREAD" ? 'primary.main' : 'text.secondary',
                                        fontWeight: notification.status === "UNREAD" ? 600 : 400,
                                    }}
                                >
                                    {formatTime(notification.createdAt)}
                                </Typography>
                            </>
                        ) :
                            <Typography
                                sx={{
                                    fontSize: 13,
                                    color: notification.status === "UNREAD" ? 'primary.main' : 'text.secondary',
                                    fontWeight: notification.status === "UNREAD" ? 600 : 400,
                                }}
                            >
                                {formatTime(notification.createdAt)}
                            </Typography>
                        }
                    </Box>
                }
            />
            {notification.status === "UNREAD" && (
                <Box
                    sx={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        bgcolor: 'primary.main',
                        ml: 1,
                        flexShrink: 0,
                    }}
                />
            )}
        </ListItemButton>
    );

    return (
        <Paper
            elevation={8}
            sx={{
                position: { xs: 'fixed', sm: 'absolute' },
                top: { xs: 64, sm: 56 },
                right: { xs: 8, sm: 0 },
                left: { xs: 8, sm: 'auto' },
                width: { xs: 'auto', sm: 400 },
                maxHeight: { xs: 'calc(100dvh - 80px)', sm: '70vh' },
                height: { xs: 'calc(100dvh - 80px)', sm: 'auto' },
                borderRadius: '8px',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                zIndex: 1300,
            }}
        >
            {/* Header */}
            <Box sx={{ px: 2, pt: 2.5, pb: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                    <Typography sx={{ fontSize: 24, fontWeight: 700, color: 'text.primary' }}>
                        Thông báo
                    </Typography>
                    {!isLoading &&
                        <IconButton
                            size="small"
                            onClick={unreadCount > 0 ? handleMarkAllAsRead : () => { }}
                            sx={{
                                width: 36,
                                height: 36,
                                bgcolor: 'action.hover',
                            }}
                        >
                            {unreadCount > 0 ?
                                <DoneAllIcon sx={{ fontSize: 20, color: 'text.primary' }} />
                                :
                                <ReadDoneIcon sx={{ fontSize: 20, color: 'text.primary' }} />
                            }
                        </IconButton>
                    }
                </Box>

                {/* Tabs */}
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Box
                        onClick={() => setActiveTab('all')}
                        sx={{
                            px: 1.5,
                            py: 0.75,
                            borderRadius: '20px',
                            bgcolor: activeTab === 'all' ? selectedBg : 'transparent',
                            color: activeTab === 'all' ? 'primary.main' : 'text.secondary',
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            '&:hover': { bgcolor: activeTab === 'all' ? selectedBg : hoverBg },
                        }}
                    >
                        Tất cả
                    </Box>
                    <Box
                        onClick={() => setActiveTab('unread')}
                        sx={{
                            px: 1.5,
                            py: 0.75,
                            borderRadius: '20px',
                            bgcolor: activeTab === 'unread' ? selectedBg : 'transparent',
                            color: activeTab === 'unread' ? 'primary.main' : 'text.secondary',
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            '&:hover': { bgcolor: activeTab === 'unread' ? selectedBg : hoverBg },
                        }}
                    >
                        Chưa đọc
                    </Box>
                    <Box
                        onClick={() => setActiveTab('invitations')}
                        sx={{
                            px: 1.5,
                            py: 0.75,
                            borderRadius: '20px',
                            bgcolor: activeTab === 'invitations' ? selectedBg : 'transparent',
                            color: activeTab === 'invitations' ? 'primary.main' : 'text.secondary',
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                            '&:hover': { bgcolor: activeTab === 'invitations' ? selectedBg : hoverBg },
                        }}
                    >
                        Lời mời
                    </Box>
                </Box>
            </Box>

            {/* Notification List */}
            <Box
                ref={listRef}
                sx={{
                    flex: 1,
                    overflowY: 'auto',
                    maxHeight: { xs: 'none', sm: 'calc(100vh - 250px)' },
                    '&::-webkit-scrollbar': { width: 8 },
                    '&::-webkit-scrollbar-thumb': {
                        backgroundColor: 'rgba(0,0,0,0.2)',
                        borderRadius: 4,
                    },
                }}
            >
                {isLoading ? (
                    <Box sx={{ p: 1 }}>
                        {[1, 2, 3, 4].map(i => (
                            <Box key={i} sx={{ display: 'flex', gap: 1.5, p: 1, mx: 1 }}>
                                <Skeleton variant="circular" width={56} height={56} />
                                <Box sx={{ flex: 1 }}>
                                    <Skeleton variant="text" width="90%" height={20} />
                                    <Skeleton variant="text" width="70%" height={20} />
                                    <Skeleton variant="text" width="40%" height={16} />
                                </Box>
                            </Box>
                        ))}
                    </Box>
                ) : (activeTab === 'invitations' && friendRequests.length === 0 && notifications.length === 0) ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography sx={{ color: 'text.secondary', fontSize: 15 }}>
                            Không có lời mời nào
                        </Typography>
                    </Box>
                ) : (activeTab !== 'invitations' && notifications.length === 0) ? (
                    <Box sx={{ p: 4, textAlign: 'center' }}>
                        <Typography sx={{ color: 'text.secondary', fontSize: 15 }}>
                            {activeTab === 'unread'
                                ? 'Không có thông báo chưa đọc'
                                : 'Chưa có thông báo nào'}
                        </Typography>
                    </Box>
                ) : (
                    <List disablePadding>
                        {/* Friend Requests - show in 'invitations' or 'all' tab */}
                        {(activeTab === 'invitations' || activeTab === 'all') && friendRequests.length > 0 && (
                            <>
                                <Box sx={{ px: 2, py: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Typography sx={{ fontWeight: 600, fontSize: 17, color: 'text.primary' }}>
                                        Lời mời kết bạn
                                    </Typography>
                                </Box>
                                {friendRequests.map((friend: FriendType) => (
                                    <ListItemButton
                                        key={friend._id}
                                        onClick={() => router.push(`/friends`)}
                                        sx={{
                                            py: 1.5,
                                            px: 1.5,
                                            mx: 1,
                                            gap: 1.5,
                                            borderRadius: '8px',
                                            bgcolor: isDark ? alpha(theme.palette.primary.main, 0.15) : alpha(theme.palette.primary.main, 0.08),
                                            '&:hover': {
                                                bgcolor: isDark ? alpha(theme.palette.primary.main, 0.2) : alpha(theme.palette.primary.main, 0.12),
                                            },
                                        }}
                                    >
                                        <ListItemAvatar sx={{ minWidth: 64 }}>
                                            <Avatar
                                                src={friend.avatar || ''}
                                                sx={{ width: 60, height: 60 }}
                                            >
                                                {friend.firstName?.charAt(0)}
                                            </Avatar>
                                        </ListItemAvatar>
                                        <ListItemText
                                            primary={
                                                <Typography sx={{ fontSize: 15, fontWeight: 600, color: 'text.primary' }}>
                                                    {friend.firstName} {friend.lastName} đã gửi lời mời kết bạn
                                                </Typography>
                                            }
                                            secondary={
                                                <Typography sx={{ fontSize: 13, color: 'primary.main', fontWeight: 600 }}>
                                                    {friend.time ? timeAgo(new Date(friend.time)) : 'Vừa xong'}
                                                </Typography>
                                            }
                                        />
                                        <Box
                                            sx={{
                                                width: 12,
                                                height: 12,
                                                borderRadius: '50%',
                                                bgcolor: 'primary.main',
                                                ml: 1,
                                                flexShrink: 0,
                                            }}
                                        />
                                    </ListItemButton>
                                ))}
                            </>
                        )}

                        {/* New notifications */}
                        {today.length > 0 && (
                            <>
                                <Box sx={{ px: 2, py: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Typography sx={{ fontWeight: 600, fontSize: 17, color: 'text.primary' }}>
                                        Mới
                                    </Typography>
                                </Box>
                                {today.map(notification => renderNotificationItem(notification))}
                            </>
                        )}

                        {/* Earlier notifications */}
                        {earlier.length > 0 && (
                            <>
                                <Box sx={{ px: 2, py: 1, mt: 1 }}>
                                    <Typography sx={{ fontWeight: 600, fontSize: 17, color: 'text.primary' }}>
                                        Trước đó
                                    </Typography>
                                </Box>
                                {earlier.map(notification => renderNotificationItem(notification))}
                            </>
                        )}

                    </List>
                )}
            </Box>

            {/* Load more button - inside scrollable area */}
            {getTabHasMore() && (
                <Box
                    onClick={loadMoreNotifications}
                    sx={{
                        px: 2,
                        py: 1.5,
                        mt: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: isLoadingMore ? 'not-allowed' : 'pointer',
                        borderTop: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
                        '&:hover': {
                            bgcolor: isLoadingMore ? 'transparent' : 'action.hover',
                        },
                    }}
                >
                    {isLoadingMore ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <CircularProgress color='primary' size={25} />
                        </Box>
                    ) : (
                        <Typography
                            sx={{
                                fontSize: 14,
                                fontWeight: 500,
                                color: 'primary.main',

                            }}
                        >
                            Xem thông báo trước đó
                        </Typography>
                    )}
                </Box>
            )}
        </Paper>
    );
}
