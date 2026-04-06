'use client';

import { useState } from 'react';
import { Box, List, ListItemButton, ListItemIcon, ListItemText, Avatar, Divider, Collapse, Typography, useTheme } from '@mui/material';
import {
    Groups as GroupsIcon,
    People as PeopleIcon,
    OndemandVideo as VideoIcon,
    Bookmark as BookmarkIcon,
    KeyboardArrowDown as ArrowDownIcon,
    KeyboardArrowUp as ArrowUpIcon,
    SmartToy as AIIcon,
    Message as MessageIcon,
    Gamepad as GamepadIcon,
} from '@mui/icons-material';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRouter } from 'next/navigation';
import { CLIENT_PATH } from '@/constants/paths';
import { getAvatarFallback, normalizeAvatarUrl } from '@/utils/avatarFallback';

export default function Sidebar() {
    const { user } = useAuthStore();
    const router = useRouter();
    const theme = useTheme();
    const isDark = theme.palette.mode === 'dark';
    const [expanded, setExpanded] = useState(false);

    const mainMenuItems = [
        {
            icon: null,
            label: user?.fullName || user?.username || 'User',
            avatar: true,
            avatarSrc: user?.avatar,
            path: user?.username ? CLIENT_PATH.PROFILE_BY_USERNAME(user.username) : '/'
        },
        { icon: <PeopleIcon sx={{ fontSize: 28 }} />, label: 'Bạn bè', path: '/friends', color: '#0068ff' },
        { icon: <GroupsIcon sx={{ fontSize: 28 }} />, label: 'Nhóm', path: '/groups', color: '#1e9f1cff' },
        { icon: <VideoIcon sx={{ fontSize: 28 }} />, label: 'Watch', path: '/reels', color: '#0068ff' },
        { icon: <BookmarkIcon sx={{ fontSize: 28 }} />, label: 'Đã lưu', path: '/saved', color: '#a333c8' },
    ];

    const expandedItems = [
        { icon: <AIIcon sx={{ fontSize: 28 }} />, label: 'Chat với AI', path: '/ai-chat', color: '#00a67e' },
        { icon: <MessageIcon sx={{ fontSize: 28 }} />, label: 'Messenger', path: '/chat', color: '#0084ff' },
        { icon: <GamepadIcon sx={{ fontSize: 28 }} />, label: 'Gamestore', path: '/games', color: '#f44336' },
    ];

    const handleItemClick = async (path: string) => {
        // if (path === '/ai-chat') {
        //     try {
        //         const conversation = await conversationService.createChatbotConversation();
        //         router.push(`/chat/${conversation._id}`);
        //     } catch (error) {
        //         console.error("Failed to create chatbot conversation", error);
        //     }
        // } else {
        //     router.push(path);
        // }
        router.push(path);
    };

    const hoverBgColor = isDark ? 'rgba(255,255,255,0.1)' : '#e4e6eb';
    const iconBgColor = isDark ? 'rgba(255,255,255,0.1)' : '#e4e6eb';

    return (
        <Box
            sx={{
                width: 280,
                height: 'calc(100vh - 56px)',
                position: 'fixed',
                left: 0,
                top: 56,
                overflowY: 'auto',
                pt: 1,
                px: 1,
                display: { xs: 'none', md: 'block' },
                '&::-webkit-scrollbar': {
                    width: '8px',
                },
                '&::-webkit-scrollbar-thumb': {
                    backgroundColor: 'transparent',
                    borderRadius: '4px',
                },
                '&:hover::-webkit-scrollbar-thumb': {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#bcc0c4',
                },
            }}
        >
            <List sx={{ p: 0 }}>
                {mainMenuItems.map((item, index) => (
                    <ListItemButton
                        key={index}
                        onClick={() => handleItemClick(item.path)}
                        sx={{
                            borderRadius: 2,
                            py: 1,
                            '&:hover': {
                                bgcolor: hoverBgColor,
                            },
                        }}
                    >
                        {item.avatar ? (
                            <ListItemIcon sx={{ minWidth: 44 }}>
                                {(() => {
                                    const avatarSrc = normalizeAvatarUrl(item.avatarSrc);
                                    const avatarFallback = getAvatarFallback({
                                        fullName: user?.fullName || item.label,
                                        username: user?.username,
                                        seed: user?.username || user?.id,
                                    });

                                    return (
                                        <Avatar
                                            sx={{
                                                width: 36,
                                                height: 36,
                                                bgcolor: avatarSrc ? 'transparent' : avatarFallback.backgroundColor,
                                                color: '#ffffff',
                                                fontWeight: 700,
                                                fontSize: 13,
                                            }}
                                            src={avatarSrc || undefined}
                                        >
                                            {!avatarSrc && avatarFallback.initials}
                                        </Avatar>
                                    );
                                })()}
                            </ListItemIcon>
                        ) : (
                            <ListItemIcon sx={{ minWidth: 44 }}>
                                <Box
                                    sx={{
                                        width: 36,
                                        height: 36,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: item.color || 'primary.main',
                                    }}
                                >
                                    {item.icon}
                                </Box>
                            </ListItemIcon>
                        )}
                        <ListItemText
                            primary={item.label}
                            primaryTypographyProps={{
                                fontSize: '15px',
                                fontWeight: 500,
                                color: 'text.primary',
                            }}
                        />
                    </ListItemButton>
                ))}

                {/* See More / See Less Toggle */}
                <ListItemButton
                    onClick={() => setExpanded(!expanded)}
                    sx={{
                        borderRadius: 2,
                        py: 1,
                        '&:hover': {
                            bgcolor: hoverBgColor,
                        },
                    }}
                >
                    <ListItemIcon sx={{ minWidth: 44 }}>
                        <Box
                            sx={{
                                width: 36,
                                height: 36,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                bgcolor: iconBgColor,
                                borderRadius: '50%',
                            }}
                        >
                            {expanded ? <ArrowUpIcon sx={{ color: 'text.primary' }} /> : <ArrowDownIcon sx={{ color: 'text.primary' }} />}
                        </Box>
                    </ListItemIcon>
                    <ListItemText
                        primary={expanded ? "Thu gọn" : "Xem thêm"}
                        primaryTypographyProps={{
                            fontSize: '15px',
                            fontWeight: 500,
                            color: 'text.primary',
                        }}
                    />
                </ListItemButton>

                {/* Expanded Items */}
                <Collapse in={expanded} timeout="auto" unmountOnExit>
                    {expandedItems.map((item, index) => (
                        <ListItemButton
                            key={index}
                            onClick={() => handleItemClick(item.path)}
                            sx={{
                                borderRadius: 2,
                                py: 1,
                                '&:hover': {
                                    bgcolor: hoverBgColor,
                                },
                            }}
                        >
                            <ListItemIcon sx={{ minWidth: 44 }}>
                                <Box
                                    sx={{
                                        width: 36,
                                        height: 36,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: item.color || '#1877f2',
                                    }}
                                >
                                    {item.icon}
                                </Box>
                            </ListItemIcon>
                            <ListItemText
                                primary={item.label}
                                primaryTypographyProps={{
                                    fontSize: '15px',
                                    fontWeight: 500,
                                    color: 'text.primary',
                                }}
                            />
                        </ListItemButton>
                    ))}
                </Collapse>
            </List>

            <Divider sx={{ my: 1.5, mx: 1 }} />

            {/* Your Groups Section */}
            <Box sx={{ px: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, px: 1 }}>
                    <Typography
                        sx={{
                            fontSize: '17px',
                            fontWeight: 600,
                            color: 'text.secondary',
                        }}
                    >
                        Lối tắt của bạn
                    </Typography>
                </Box>
            </Box>

            {/* Footer */}
            <Box sx={{ px: 2, py: 2, mt: 2 }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.5 }}>
                    Quyền riêng tư · Điều khoản · Quảng cáo · Lựa chọn quảng cáo · Cookie · Xem thêm · Meta © 2024
                </Typography>
            </Box>
        </Box>
    );
}
