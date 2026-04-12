'use client';

import { useEffect, useState } from 'react';
import { Box, Typography, Avatar, Badge, useTheme } from '@mui/material';
import { MoreHoriz as MoreIcon, VideoCall as VideoIcon, Search as SearchIcon } from '@mui/icons-material';
import { useDisplayListFriends } from '@/queries/useRelationshipQueries';
import { useAuthStore } from '@/stores/useAuthStore';
import { useOnlineStatusStore, formatLastActive, formatLastActiveDetailed } from '@/stores/useOnlineStatusStore';
import { useRouter } from 'next/navigation';
import { useSocket } from '@/contexts/SocketContext';

export default function RightSidebar() {
    const { user } = useAuthStore();
    const theme = useTheme();
    const router = useRouter();
    const isDark = theme.palette.mode === 'dark';
    const { data: friends, isLoading: isLoadingFriends } = useDisplayListFriends(user?.id || "");

    // Online status store - just read, don't subscribe to socket here
    const onlineUsers = useOnlineStatusStore(state => state.onlineUsers);
    const { isConnected } = useSocket();

    // Periodic tick to refresh relative times (every 60 seconds)
    const [, setTick] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => setTick(t => t + 1), 60000);
        return () => clearInterval(interval);
    }, []);

    const hoverBg = isDark ? 'rgba(255,255,255,0.1)' : '#e4e6eb';

    // We don't manually initialize from potentially stale DB status anymore.
    // The SocketContext refreshOnlineUsers will populate the online list accurately.

    // Get status with real-time updates
    const getFriendStatus = (friendId: string, friendStatus: string, friendLastActive?: string) => {
        const storeStatus = onlineUsers[friendId];
        if (storeStatus) {
            return {
                isOnline: storeStatus.isOnline,
                lastActive: storeStatus.lastActive
            };
        }
        
        // Chỉ tin DB status khi socket chưa kết nối xong
        const isActuallyOnline = isConnected ? false : (friendStatus === 'ACTIVE');

        return {
            isOnline: isActuallyOnline,
            lastActive: friendLastActive
        };
    };

    return (
        <Box
            sx={{
                width: 280,
                height: 'calc(100vh - 56px)',
                position: 'fixed',
                right: 0,
                top: 56,
                overflowY: 'auto',
                pt: 2,
                px: 2,
                bgcolor: 'background.default',
                zIndex: 100,
                display: { xs: 'none', lg: 'block' },
                '&::-webkit-scrollbar': {
                    width: '8px',
                },
                '&::-webkit-scrollbar-thumb': {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#b8b8b8',
                    borderRadius: '4px',
                },
            }}
        >
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <Typography sx={{ fontSize: '17px', fontWeight: 600, color: 'text.secondary' }}>
                    Người liên hệ
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Box
                        sx={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            '&:hover': { bgcolor: hoverBg },
                        }}
                    >
                        <VideoIcon sx={{ fontSize: '20px', color: 'text.secondary' }} />
                    </Box>
                    <Box
                        sx={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            '&:hover': { bgcolor: hoverBg },
                        }}
                    >
                        <SearchIcon sx={{ fontSize: '20px', color: 'text.secondary' }} />
                    </Box>
                    <Box
                        sx={{
                            width: 32,
                            height: 32,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            '&:hover': { bgcolor: hoverBg },
                        }}
                    >
                        <MoreIcon sx={{ fontSize: '20px', color: 'text.secondary' }} />
                    </Box>
                </Box>
            </Box>

            {/* Contacts List */}
            <Box>
                {!isLoadingFriends && friends?.data && friends.data.length > 0 &&
                    friends.data.map(friend => {
                        const status = getFriendStatus(friend._id, friend.status, friend.lastActive);
                        // Dùng formatLastActive (ngắn gọn) thay vì Detailed cho sidebar
                        const lastActiveLabel = !status.isOnline ? formatLastActive(status.lastActive) : null;

                        return (
                            <Box
                                key={friend._id}
                                sx={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1.5,
                                    py: 1,
                                    px: 1,
                                    borderRadius: 2,
                                    cursor: 'pointer',
                                    '&:hover': {
                                        bgcolor: hoverBg,
                                    },
                                }}
                                onClick={() => router.push(`/profile/${friend.username}`)}
                            >
                                <Badge
                                    overlap="circular"
                                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                                    variant="dot"
                                    sx={{
                                        '& .MuiBadge-badge': {
                                            backgroundColor: status.isOnline ? '#31a24c' : 'transparent',
                                            border: status.isOnline
                                                ? `2px solid ${theme.palette.background.paper}`
                                                : 'none',
                                            width: 12,
                                            height: 12,
                                            borderRadius: '50%',
                                        },
                                    }}
                                >
                                    <Avatar
                                        src={friend.avatar || ""}
                                        sx={{ width: 36, height: 36 }}
                                    >
                                        {friend.firstName?.[0]}
                                    </Avatar>
                                </Badge>
                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                    <Typography
                                        sx={{
                                            fontSize: '15px',
                                            fontWeight: 500,
                                            color: 'text.primary',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {friend.firstName + " " + friend.lastName}
                                    </Typography>
                                    {/* Show offline time label */}
                                    {lastActiveLabel && (
                                        <Typography
                                            sx={{
                                                fontSize: '12px',
                                                color: 'text.secondary',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {lastActiveLabel}
                                        </Typography>
                                    )}
                                </Box>
                            </Box>
                        );
                    })
                }
            </Box>
        </Box>
    );
}
