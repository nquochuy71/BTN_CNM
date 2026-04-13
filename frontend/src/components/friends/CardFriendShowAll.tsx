'use client';
import { Box, Card, CardContent, Typography, Avatar, Button, CircularProgress, useTheme, AvatarGroup, Tooltip } from '@mui/material';

import {
    PersonAdd as PersonAddIcon,
} from '@mui/icons-material';
import { AccountCardFriendType } from '@/types/account';
import { useState } from 'react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSocket } from '@/contexts/SocketContext';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';



interface CardFriendShowAllProps {
    friend: AccountCardFriendType;
    isPending?: boolean;
    isFriend?: boolean;
}

export default function CardFriendShowAllComponent({ friend, isPending = false, isFriend = false }: CardFriendShowAllProps) {
    const { user } = useAuthStore();
    const router = useRouter();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';
    const [pendingOverride, setPendingOverride] = useState<boolean | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const { socketRelationship } = useSocket();
    const isPendingState = pendingOverride ?? isPending;
    const isFriendState = isFriend;

    const handleAddFriend = (friendId: string) => {
        if (isLoading || !socketRelationship || isFriendState) return;

        setIsLoading(true);
        // Optimistic update
        setPendingOverride(true);

        socketRelationship.emit("friend:request", { userId: user?.id, friendId }, (response: { success: boolean; error?: string }) => {
            setIsLoading(false);
            if (!response?.success) {
                const alreadySent = response?.error?.includes('Đã gửi lời mời kết bạn') || false;
                if (alreadySent) {
                    setPendingOverride(true);
                    return;
                }
                // Revert on error
                setPendingOverride(false);
                toast.error(response?.error || 'Không thể gửi lời mời kết bạn');
            } else {
                toast.success('Đã gửi lời mời kết bạn');
            }
        });
    };

    const handleCancelAddFriend = (friendId: string) => {
        if (isLoading || !socketRelationship) return;

        setIsLoading(true);
        // Optimistic update
        setPendingOverride(false);

        socketRelationship.emit("friend:cancel", { userId: user?.id, friendId, status: 'CANCELED' }, (response: { success: boolean; error?: string }) => {
            setIsLoading(false);
            if (!response?.success) {
                // Revert on error
                setPendingOverride(true);
                toast.error(response?.error || 'Không thể hủy lời mời');
            } else {
                toast.success('Đã hủy lời mời kết bạn');
            }
        });
    };


    const hoverBg = isDark ? 'rgba(255,255,255,0.1)' : '#e4e6eb';
    const cancelBg = isDark ? 'rgba(255,255,255,0.15)' : '#e4e6eb';

    return (
        <Card key={friend.id} sx={{ borderRadius: 2, boxShadow: isDark ? 'none' : '0 1px 2px rgba(0,0,0,0.1)' }}>
            <CardContent sx={{ p: 0 }}>
                <Box
                    onClick={() => friend.username && router.push(`/profile/${friend.username}`)}
                    sx={{ position: 'relative', pb: '100%', bgcolor: hoverBg, borderRadius: '8px 8px 0 0', overflow: 'hidden', cursor: friend.username ? 'pointer' : 'default' }}
                >
                    <Avatar
                        src={friend.avatar || ""}
                        sx={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            width: '100%',
                            height: '100%',
                            borderRadius: '8px 8px 0 0',
                        }}
                    />
                </Box>
                <Box sx={{ p: 2 }}>
                    <Typography
                        onClick={() => friend.username && router.push(`/profile/${friend.username}`)}
                        fontWeight={600}
                        fontSize={15}
                        color="text.primary"
                        sx={{ mb: 0.5, cursor: friend.username ? 'pointer' : 'default', '&:hover': friend.username ? { textDecoration: 'underline' } : {} }}
                    >
                        {friend.name}
                    </Typography>
                    <Typography variant="body2" component="div" color="text.secondary" fontSize={13} sx={{ mb: 1.5 }}>
                        {friend.mutualFriends > 0 && friend.mutualFriendsList && friend.mutualFriendsList.length > 0 ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <AvatarGroup max={3} sx={{
                                    '& .MuiAvatar-root': { width: 20, height: 20, fontSize: 10, border: '1px solid #fff' },
                                }}>
                                    {friend.mutualFriendsList.map((mf) => (
                                        <Tooltip key={mf._id} title={`${mf.firstName} ${mf.lastName}`.trim()}>
                                            <Avatar src={mf.avatar || undefined} sx={{ width: 20, height: 20 }}>
                                                {!mf.avatar ? (mf.firstName || 'U').charAt(0) : null}
                                            </Avatar>
                                        </Tooltip>
                                    ))}
                                </AvatarGroup>
                                <span>{friend.mutualFriends} bạn chung</span>
                            </Box>
                        ) : (
                            `${friend.mutualFriends} bạn chung`
                        )}
                    </Typography>


                    {isFriendState ? (
                        <Button
                            fullWidth
                            disabled
                            variant="contained"
                            sx={{
                                bgcolor: cancelBg,
                                color: 'text.primary',
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: 14,
                                py: 1,
                                boxShadow: 'none',
                                '&.Mui-disabled': {
                                    bgcolor: cancelBg,
                                    color: 'text.primary',
                                    opacity: 1,
                                },
                            }}
                        >
                            Bạn bè
                        </Button>
                    ) : !isPendingState ?
                        // Chưa kết bạn
                        <Button
                            fullWidth
                            onClick={() => handleAddFriend(friend.id)}
                            disabled={isLoading}
                            variant="contained"
                            startIcon={isLoading ? <CircularProgress size={16} sx={{ color: 'white' }} /> : <PersonAddIcon />}
                            sx={{
                                bgcolor: '#1877f2',
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: 14,
                                py: 1,
                                boxShadow: 'none',
                                '&:hover': {
                                    bgcolor: '#166fe5',
                                    boxShadow: 'none',
                                },
                                '&.Mui-disabled': {
                                    bgcolor: '#1877f2',
                                    color: 'white',
                                    opacity: 0.7,
                                },
                            }}
                        >
                            {isLoading ? 'Đang gửi...' : 'Thêm bạn'}
                        </Button>
                        :
                        // Đã gửi lời mời
                        <Button
                            fullWidth
                            onClick={() => handleCancelAddFriend(friend.id)}
                            disabled={isLoading}
                            variant="contained"
                            startIcon={isLoading ? <CircularProgress size={16} sx={{ color: 'text.primary' }} /> : null}
                            sx={{
                                bgcolor: cancelBg,
                                color: 'text.primary',
                                textTransform: 'none',
                                fontWeight: 600,
                                fontSize: 14,
                                py: 1,
                                boxShadow: 'none',
                                '&:hover': {
                                    bgcolor: isDark ? 'rgba(255,255,255,0.2)' : '#d8dadf',
                                    boxShadow: 'none',
                                },
                                '&.Mui-disabled': {
                                    bgcolor: cancelBg,
                                    color: 'text.primary',
                                    opacity: 0.7,
                                },
                            }}
                        >
                            {isLoading ? 'Đang hủy...' : 'Hủy'}
                        </Button>
                    }



                </Box>
            </CardContent>
        </Card>
    );
}
