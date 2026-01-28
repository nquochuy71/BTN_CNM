"use client";
import React from "react";
import { Box, Avatar, IconButton, Typography, Badge } from "@mui/material";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutline";
import CloudIcon from "@mui/icons-material/Cloud";
import FolderIcon from "@mui/icons-material/Folder";
import BusinessIcon from "@mui/icons-material/Business";
import SettingsIcon from "@mui/icons-material/Settings";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRouter, usePathname } from "next/navigation";

export default function LeftNavigationSidebar() {
    const { user } = useAuthStore();
    const router = useRouter();
    const pathname = usePathname();

    // Lấy initials từ tên user
    const getInitials = (name?: string) => {
        if (!name) return "U";
        const parts = name.trim().split(" ");
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    };

    const initials = getInitials(user?.fullName || user?.username);

    // Kiểm tra route hiện tại để highlight icon
    // Match cả /chat và /chat/[id] vì cả hai đều bắt đầu bằng "/chat"
    const isChatActive = pathname?.startsWith("/chat");
    const isContactActive = pathname?.startsWith("/contact") || pathname?.startsWith("/friends");

    return (
        <Box
            sx={{
                width: 60,
                height: "100vh",
                position: "fixed",
                left: 0,
                top: 0,
                bgcolor: "#1877f2", // Màu xanh dương Zalo
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                py: 2,
                zIndex: 1000,
            }}
        >
            {/* Thanh màu xanh nước sát viền trái của sidebar khi icon Chat được chọn */}
            {isChatActive && (
                <Box
                    sx={{
                        position: "absolute",
                        left: 0,
                        top: "calc(16px + 40px + 24px)", // py: 2 (16px) + avatar (40px) + mb: 3 (24px)
                        width: 4,
                        height: 48, // Chiều cao của icon
                        bgcolor: "#00bcd4", // Màu xanh nước rõ ràng
                        zIndex: 10,
                    }}
                />
            )}

            {/* Thanh màu xanh nước sát viền trái của sidebar khi icon Contact được chọn */}
            {isContactActive && (
                <Box
                    sx={{
                        position: "absolute",
                        left: 0,
                        top: "calc(16px + 40px + 24px + 48px + 16px)", // py: 2 + avatar + mb: 3 + icon Chat + mb: 2
                        width: 4,
                        height: 48, // Chiều cao của icon
                        bgcolor: "#00bcd4", // Màu xanh nước rõ ràng
                        zIndex: 10,
                    }}
                />
            )}

            {/* Avatar ở trên cùng */}
            <Avatar
                src={user?.avatar}
                sx={{
                    width: 40,
                    height: 40,
                    mb: 3,
                    bgcolor: user?.avatar ? "transparent" : "#6a9bd8",
                    color: "white",
                    fontWeight: 600,
                    fontSize: 16,
                    cursor: "pointer",
                    "&:hover": {
                        opacity: 0.8,
                    },
                }}
                onClick={() => router.push("/profile")}
            >
                {!user?.avatar && initials}
            </Avatar>

            {/* Icon Chat - Active khi ở trang chat */}
            <Box
                sx={{
                    mb: 2,
                    position: "relative",
                }}
            >
                <IconButton
                    onClick={() => router.push("/chat")}
                    sx={{
                        width: 48,
                        height: 48,
                        bgcolor: isChatActive ? "rgba(255, 255, 255, 0.2)" : "transparent",
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <ChatBubbleOutlineIcon sx={{ fontSize: 24 }} />
                </IconButton>
            </Box>

            {/* Icon Contact */}
            <Box
                sx={{
                    mb: 2,
                }}
            >
                <IconButton
                    onClick={() => router.push("/friends")}
                    sx={{
                        width: 48,
                        height: 48,
                        bgcolor: isContactActive ? "rgba(255, 255, 255, 0.2)" : "transparent",
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <PeopleOutlineIcon sx={{ fontSize: 24 }} />
                </IconButton>
            </Box>

            {/* Khoảng trống ở giữa */}
            <Box sx={{ flex: 1 }} />

            {/* 4 icon ở dưới */}
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                    mb: 2,
                }}
            >
                {/* Cloud với Z */}
                <IconButton
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <Box
                        sx={{
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <CloudIcon sx={{ fontSize: 24 }} />
                        <Typography
                            sx={{
                                position: "absolute",
                                fontSize: 12,
                                fontWeight: 700,
                                color: "white",
                            }}
                        >
                            Z
                        </Typography>
                    </Box>
                </IconButton>

                {/* Folder với cloud icon nhỏ */}
                <IconButton
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <Box
                        sx={{
                            position: "relative",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                        }}
                    >
                        <FolderIcon sx={{ fontSize: 24 }} />
                        <CloudIcon
                            sx={{
                                fontSize: 12,
                                position: "absolute",
                                top: 2,
                                right: 2,
                            }}
                        />
                    </Box>
                </IconButton>

                {/* Briefcase */}
                <IconButton
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <BusinessIcon sx={{ fontSize: 24 }} />
                </IconButton>

                {/* Settings */}
                <IconButton
                    onClick={() => router.push("/settings")}
                    sx={{
                        width: 48,
                        height: 48,
                        borderRadius: 2,
                        color: "white",
                        "&:hover": {
                            bgcolor: "rgba(255, 255, 255, 0.15)",
                        },
                    }}
                >
                    <SettingsIcon sx={{ fontSize: 24 }} />
                </IconButton>
            </Box>

            {/* Status bar ở dưới cùng - placeholder cho weather */}
            <Box
                sx={{
                    width: "100%",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    px: 1,
                }}
            >
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.5,
                        mb: 0.5,
                    }}
                >
                    <CloudIcon sx={{ fontSize: 16, color: "rgba(255, 255, 255, 0.7)" }} />
                    <Typography sx={{ fontSize: 10, color: "rgba(255, 255, 255, 0.7)" }}>
                        78°F
                    </Typography>
                </Box>
                <Typography sx={{ fontSize: 9, color: "rgba(255, 255, 255, 0.6)", textAlign: "center" }}>
                    Mostly Cloudy
                </Typography>
            </Box>
        </Box>
    );
}
