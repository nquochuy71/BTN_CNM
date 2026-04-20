import React from 'react';
import { Box, Avatar, Badge, Typography, IconButton } from '@mui/material';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import FolderIcon from '@mui/icons-material/Folder';
import PeopleIcon from '@mui/icons-material/People';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import VideocamIcon from '@mui/icons-material/Videocam';
import SearchIcon from '@mui/icons-material/Search';
import ViewModuleIcon from '@mui/icons-material/ViewModule';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import { ConversationResponseData } from '@/types/conversation';
import { GroupAvatarComposite } from './GroupAvatarComposite';
import { normalizeAvatarUrl, getAvatarFallback } from '@/utils/avatarFallback';

export interface ChatHeaderProps {
    selectedConversation: ConversationResponseData;
    userId: string;
    displayName: string;
    displayAvatar: string;
    otherUserStatus: { isOnline: boolean; lastActive?: string | Date };
    statusText: string;
    searchOpen: boolean;
    setSearchOpen: (open: boolean) => void;
    sidebarOpen: boolean;
    setSidebarOpen: (open: boolean) => void;
    setCreateGroupDialogOpen: (open: boolean) => void;
    handleOpenDialogAddmember: () => void;
    onVideoCall: () => void;
    showBackToListButton?: boolean;
    onBackToList?: () => void;
    setLightboxImages: (images: { src: string }[]) => void;
    setLightboxIndex: (index: number) => void;
    setLightboxOpen: (open: boolean) => void;
}

export function ChatHeader({
    selectedConversation,
    userId,
    displayName,
    displayAvatar,
    otherUserStatus,
    statusText,
    searchOpen,
    setSearchOpen,
    sidebarOpen,
    setSidebarOpen,
    setCreateGroupDialogOpen,
    handleOpenDialogAddmember,
    onVideoCall,
    showBackToListButton = false,
    onBackToList,
    setLightboxImages,
    setLightboxIndex,
    setLightboxOpen
}: ChatHeaderProps) {
    const otherParticipant = selectedConversation.participants?.find(
        p => p.user._id !== userId
    );
    const directFallbackAvatar = getAvatarFallback({
        firstName: otherParticipant?.user?.firstName,
        lastName: otherParticipant?.user?.lastName,
        username: otherParticipant?.user?.username,
        seed: otherParticipant?.user?._id,
    });
    const groupHeaderAvatar = normalizeAvatarUrl(selectedConversation.avatar);
    const headerAvatarSx = {
        "@media (max-width: 575.95px)": {
            display: "none",
        },
    };
    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                px: { xs: 1.25, sm: 1.5, md: 2 },
                py: { xs: 1, md: 1.25 },
                borderBottom: "1px solid #dce0e3",
                bgcolor: "#ffffff",
                minHeight: 56,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 1, md: 1.5 }, minWidth: 0 }}>
                {showBackToListButton && (
                    <IconButton
                        size="small"
                        onClick={() => onBackToList?.()}
                        sx={{
                            display: { xs: "inline-flex", md: "none" },
                            color: "#5b6b7a",
                            mr: 0.25,
                            borderRadius: 1.5,
                            "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                        }}
                    >
                        <ArrowBackIosNewIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                )}
                {/* Avatar nhóm hoặc avatar cá nhân */}
                <Box sx={headerAvatarSx}>
                    {selectedConversation.type === 'ALONE' ? (
                        <Avatar sx={{ width: 44, height: 44, bgcolor: '#e5efff', color: '#1d4ed8' }}>
                            <CloudQueueIcon />
                        </Avatar>
                    ) : selectedConversation.type === "GROUP" ? (
                        selectedConversation.avatar ? (
                            <Avatar
                                src={selectedConversation.avatar}
                                sx={{ width: 40, height: 40, cursor: 'pointer' }}
                                onClick={() => {
                                    if (selectedConversation.avatar) {
                                        setLightboxImages([{ src: selectedConversation.avatar }]);
                                        setLightboxIndex(0);
                                        setLightboxOpen(true);
                                    }
                                }}
                            />
                        ) : selectedConversation.participants && selectedConversation.participants.length > 0 ? (
                            <GroupAvatarComposite
                                participants={selectedConversation.participants}
                                size={40}
                            />
                        ) : (
                            <Avatar sx={{ width: 40, height: 40, bgcolor: '#1d4ed8' }}>
                                <FolderIcon />
                            </Avatar>
                        )
                    ) : (
                        <Badge
                            overlap="circular"
                            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
                            variant="dot"
                            sx={{
                                "& .MuiBadge-badge": {
                                    backgroundColor: otherUserStatus.isOnline ? "#00a67e" : "transparent",
                                    border: "2px solid white",
                                    display: otherUserStatus.isOnline ? "block" : "none",
                                    width: 12,
                                    borderRadius: '50%',
                                    height: 12,
                                },
                            }}
                        >
                            <Avatar
                                src={displayAvatar || undefined}
                                sx={{
                                    width: 44,
                                    height: 44,
                                    bgcolor: displayAvatar ? 'transparent' : directFallbackAvatar.backgroundColor,
                                    color: '#ffffff',
                                    fontWeight: 700,
                                }}
                            >
                                {!displayAvatar && directFallbackAvatar.initials}
                            </Avatar>
                        </Badge>
                    )}
                </Box>
                <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography
                            fontWeight={700}
                            fontSize={16}
                            color="#081c36"
                            noWrap
                            sx={{ maxWidth: { xs: 120, sm: 180, md: 260, lg: 320 } }}
                        >
                            {displayName}
                        </Typography>
                        {otherParticipant?.user?.username === 'ai_assistant' && (
                            <Box sx={{
                                bgcolor: '#0068ff',
                                color: 'white',
                                fontSize: '10px',
                                fontWeight: 800,
                                px: 1,
                                py: 0.3,
                                borderRadius: '4px',
                                textTransform: 'uppercase',
                                boxShadow: '0 2px 4px rgba(0, 104, 255, 0.2)'
                            }}>
                                AI Assistant
                            </Box>
                        )}
                    </Box>
                    {selectedConversation.type === "GROUP" && selectedConversation.participants ? (
                        <Box
                            onClick={() => setSidebarOpen(true)}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25, cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                        >
                            <PeopleIcon sx={{ fontSize: 14, color: "#7589a3" }} />
                            <Typography variant="body2" fontSize={12} color="#7589a3">
                                {selectedConversation.participants.filter((p: { kickedAt?: string | Date; leftAt?: string | Date }) => !p.kickedAt && !p.leftAt).length} thành viên
                            </Typography>
                        </Box>
                    ) : selectedConversation.type === 'ALONE' ? (
                        <Typography variant="body2" fontSize={12} color="#7589a3">
                            Lưu trữ cá nhân
                        </Typography>
                    ) : (
                        <Typography
                            variant="body2"
                            fontSize={12}
                            color={otherUserStatus.isOnline ? "#00a67e" : "#7589a3"}
                        >
                            {statusText}
                        </Typography>
                    )}
                </Box>
            </Box>
            <Box sx={{ display: "flex", gap: { xs: 0.25, md: 0.5 }, alignItems: "center", flexShrink: 0 }}>
                {/* Icon Tạo nhóm - Chỉ hiển thị khi là DIRECT chat (không hiện cho ALONE/My Document) */}
                {selectedConversation.type !== "GROUP" && selectedConversation.type !== 'ALONE' && (
                    <IconButton
                        size="small"
                        onClick={() => setCreateGroupDialogOpen(true)}
                        sx={{
                            color: "#5b6b7a",
                            "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                            borderRadius: 1.5,
                        }}
                    >
                        <GroupAddOutlinedIcon fontSize="small" />
                    </IconButton>
                )}
                {selectedConversation.type === "GROUP" && (
                    <IconButton
                        size="small"
                        onClick={handleOpenDialogAddmember}
                        sx={{
                            color: "#5b6b7a",
                            "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                            borderRadius: 1.5,
                        }}
                    >
                        <PersonAddIcon fontSize="small" />
                    </IconButton>
                )}
                {/* Icon Video Call - Không hiện cho ALONE/My Document */}
                {selectedConversation.type !== 'ALONE' && (
                    <IconButton
                        size="small"
                        onClick={onVideoCall}
                        sx={{
                            color: "#5b6b7a",
                            "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                            borderRadius: 1.5,
                        }}
                    >
                        <VideocamIcon fontSize="small" />
                    </IconButton>
                )}
                {/* Icon Search */}
                <IconButton
                    size="small"
                    onClick={() => {
                        setSearchOpen(!searchOpen);
                        if (!searchOpen) setSidebarOpen(false);
                    }}
                    sx={{
                        color: searchOpen ? "#0068ff" : "#5b6b7a",
                        "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                        borderRadius: 1.5,
                    }}
                >
                    <SearchIcon fontSize="small" />
                </IconButton>
                {/* Icon Sidebar Toggle/Grid */}
                <IconButton
                    size="small"
                    onClick={() => {
                        setSidebarOpen(!sidebarOpen);
                        if (!sidebarOpen) setSearchOpen(false);
                    }}
                    sx={{
                        color: "#5b6b7a",
                        "&:hover": { bgcolor: "#eef1f4", color: "#0068ff" },
                        borderRadius: 1.5,
                    }}
                >
                    <ViewModuleIcon fontSize="small" />
                </IconButton>
            </Box>
        </Box>
    );
}
