"use client";
import React, { useState } from "react";
import { Box, Avatar, IconButton, Tooltip } from "@mui/material";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRouter } from "next/navigation";
import { conversationService } from "@/services/conversation.service";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import ChatBubbleIcon from "@mui/icons-material/ChatBubble";
import ContactsOutlinedIcon from "@mui/icons-material/ContactsOutlined";
import ContactsIcon from "@mui/icons-material/Contacts";
import CloudOutlinedIcon from "@mui/icons-material/CloudOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import WorkOutlineIcon from "@mui/icons-material/WorkOutline";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import { getAvatarFallback, normalizeAvatarUrl } from "@/utils/avatarFallback";

export type SidebarMode = "chat" | "contacts";

interface LeftNavigationSidebarProps {
    mode?: SidebarMode;
    onModeChange?: (mode: SidebarMode) => void;
    hideOnSmall?: boolean;
}

export default function LeftNavigationSidebar({ mode = "chat", onModeChange, hideOnSmall = false }: LeftNavigationSidebarProps) {
    const { user } = useAuthStore();
    const router = useRouter();

    const avatarUrl = normalizeAvatarUrl(user?.avatar);
    const displayName = user?.fullName || user?.username || "User";
    const avatarFallback = getAvatarFallback({ fullName: displayName, username: user?.username });

    const isChatActive = mode === "chat";
    const isContactActive = mode === "contacts";

    const handleCloudClick = async () => {
        try {
            let res = await conversationService.getAloneConversation();
            if (res?._id) {
                router.push(`/chat/${res._id}`);
                onModeChange?.("chat");
                return;
            }
            res = await conversationService.createAloneConversation();
            if (res?._id) {
                router.push(`/chat/${res._id}`);
                onModeChange?.("chat");
            }
        } catch {
            // silently ignore
        }
    };

    const navIconSx = (isActive: boolean) => ({
        width: { xs: 42, sm: 42, md: 44, lg: 46, xl: 48 },
        height: { xs: 42, sm: 42, md: 44, lg: 46, xl: 48 },
        borderRadius: "14px",
        color: "white",
        fontSize: 0, // reset for react-icons
        bgcolor: isActive ? "rgba(255,255,255,0.22)" : "transparent",
        "&:hover": {
            bgcolor: isActive ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.12)",
        },
        transition: "background 0.15s",
        "& svg": { color: "white", fill: "white" },
    });

    const bottomIconSx = {
        width: { xs: 38, sm: 38, md: 40, lg: 42, xl: 44 },
        height: { xs: 38, sm: 38, md: 40, lg: 42, xl: 44 },
        borderRadius: "12px",
        color: "rgba(255,255,255,0.85)",
        fontSize: 0,
        "&:hover": {
            bgcolor: "rgba(255,255,255,0.12)",
            color: "white",
        },
        transition: "all 0.15s",
        "& svg": { color: "inherit", fill: "currentColor" },
    };

    return (
        <Box
            sx={{
                display: {
                    xs: hideOnSmall ? "none" : "flex",
                    sm: hideOnSmall ? "none" : "flex",
                    md: "flex",
                },
                width: { xs: 52, sm: 56, md: 56, lg: 60, xl: 64 },
                height: "100dvh",
                position: "fixed",
                left: 0,
                top: 0,
                bgcolor: "#0068ff",
                flexDirection: "column",
                alignItems: "center",
                pt: 2,
                pb: 1.5,
                zIndex: 1000,
            }}
        >
            {/* Avatar */}
            <Tooltip title="Trang cá nhân" placement="right">
                <Avatar
                    src={avatarUrl || undefined}
                    sx={{
                        width: { xs: 34, sm: 38, md: 40, lg: 42, xl: 44 },
                        height: { xs: 34, sm: 38, md: 40, lg: 42, xl: 44 },
                        mb: { xs: 1.5, sm: 1.75, md: 2, lg: 2.25, xl: 2.5 },
                        bgcolor: !avatarUrl ? avatarFallback.backgroundColor : "transparent",
                        color: "white",
                        fontWeight: 700,
                        fontSize: 16,
                        cursor: "pointer",
                        border: "2px solid rgba(255,255,255,0.35)",
                        "&:hover": { borderColor: "rgba(255,255,255,0.6)" },
                        transition: "border-color 0.15s",
                    }}
                    onClick={() => router.push("/profile/" + user?.username)}
                >
                    {!avatarUrl && avatarFallback.initials}
                </Avatar>
            </Tooltip>

            {/* Active indicator + Chat */}
            <Box sx={{ position: "relative", mb: 1 }}>
                {isChatActive && (
                    <Box sx={{
                        position: "absolute",
                        left: { xs: -8, sm: -8, md: -9, lg: -9, xl: -10 },
                        top: "50%",
                        transform: "translateY(-50%)",
                        width: 3,
                        height: 28,
                        bgcolor: "white",
                        borderRadius: "0 3px 3px 0",
                    }} />
                )}
                <Tooltip title="Tin nhắn" placement="right">
                    <IconButton onClick={() => onModeChange?.("chat")} sx={navIconSx(isChatActive)}>
                        {isChatActive
                            ? <ChatBubbleIcon sx={{ fontSize: 26, color: "white" }} />
                            : <ChatBubbleOutlineIcon sx={{ fontSize: 26, color: "white" }} />
                        }
                    </IconButton>
                </Tooltip>
            </Box>

            {/* Active indicator + Contacts */}
            <Box sx={{ position: "relative", mb: 1 }}>
                {isContactActive && (
                    <Box sx={{
                        position: "absolute",
                        left: { xs: -8, sm: -8, md: -9, lg: -9, xl: -10 },
                        top: "50%",
                        transform: "translateY(-50%)",
                        width: 3,
                        height: 28,
                        bgcolor: "white",
                        borderRadius: "0 3px 3px 0",
                    }} />
                )}
                <Tooltip title="Danh bạ" placement="right">
                    <IconButton onClick={() => onModeChange?.("contacts")} sx={navIconSx(isContactActive)}>
                        {isContactActive
                            ? <ContactsIcon sx={{ fontSize: 25, color: "white" }} />
                            : <ContactsOutlinedIcon sx={{ fontSize: 25, color: "white" }} />
                        }
                    </IconButton>
                </Tooltip>
            </Box>

            {/* Spacer */}
            <Box sx={{ flex: 1 }} />

            {/* Bottom icons */}
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, alignItems: "center" }}>
                <Tooltip title="Cloud của tôi" placement="right">
                    <IconButton onClick={handleCloudClick} sx={bottomIconSx}>
                        <CloudOutlinedIcon sx={{ fontSize: 24 }} />
                    </IconButton>
                </Tooltip>

                <Tooltip title="Bộ sưu tập" placement="right">
                    <IconButton sx={bottomIconSx}>
                        <FolderOutlinedIcon sx={{ fontSize: 23 }} />
                    </IconButton>
                </Tooltip>

                <Tooltip title="Công việc" placement="right">
                    <IconButton sx={bottomIconSx}>
                        <WorkOutlineIcon sx={{ fontSize: 21 }} />
                    </IconButton>
                </Tooltip>

                <Tooltip title="Cài đặt" placement="right">
                    <IconButton onClick={() => router.push("/settings")} sx={bottomIconSx}>
                        <SettingsOutlinedIcon sx={{ fontSize: 22 }} />
                    </IconButton>
                </Tooltip>
            </Box>
        </Box>
    );
}
