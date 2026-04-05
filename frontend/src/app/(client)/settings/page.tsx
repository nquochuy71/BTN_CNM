"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import {
    Box,
    Typography,
    IconButton,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Switch,
    Radio,
    RadioGroup,
    FormControlLabel,
    Divider,
    Paper,
    Button,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SettingsIcon from "@mui/icons-material/Settings";
import LockIcon from "@mui/icons-material/Lock";
import SyncIcon from "@mui/icons-material/Sync";
import PaletteIcon from "@mui/icons-material/Palette";
import NotificationsIcon from "@mui/icons-material/Notifications";
import ChatIcon from "@mui/icons-material/Chat";
import TuneIcon from "@mui/icons-material/Tune";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import { useThemeStore, ThemeMode } from "@/stores/useThemeStore";

type SettingsTab =
    | "general"
    | "privacy"
    | "sync"
    | "appearance"
    | "notifications"
    | "messages"
    | "utilities";

const TABS: { key: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { key: "general", label: "Cài đặt chung", icon: <SettingsIcon sx={{ fontSize: 20 }} /> },
    { key: "privacy", label: "Quyền riêng tư", icon: <LockIcon sx={{ fontSize: 20 }} /> },
    { key: "sync", label: "Đồng bộ tin nhắn", icon: <SyncIcon sx={{ fontSize: 20 }} /> },
    { key: "appearance", label: "Giao diện", icon: <PaletteIcon sx={{ fontSize: 20 }} /> },
    { key: "notifications", label: "Thông báo", icon: <NotificationsIcon sx={{ fontSize: 20 }} /> },
    { key: "messages", label: "Tin nhắn", icon: <ChatIcon sx={{ fontSize: 20 }} /> },
    { key: "utilities", label: "Tiện ích", icon: <TuneIcon sx={{ fontSize: 20 }} /> },
];

export default function SettingsPage() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<SettingsTab>("general");

    const { mode: themeMode, setMode } = useThemeStore();

    // Local settings state (frontend only for now)
    const [contactDisplay, setContactDisplay] = useState<"all" | "online">("online");
    const [language, setLanguage] = useState("vi");
    const [avatarBackground, setAvatarBackground] = useState(false);
    const [notificationEnabled, setNotificationEnabled] = useState(true);
    const [notificationSound, setNotificationSound] = useState(false);

    const handleThemeChange = (newTheme: ThemeMode) => {
        setMode(newTheme);
    };

    const handleBack = () => {
        router.back();
    };

    const renderContent = () => {
        switch (activeTab) {
            case "general":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Cài đặt chung
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Tùy chỉnh các cài đặt chung cho tài khoản của bạn.
                        </Typography>

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={1}>
                            Danh bạ
                        </Typography>
                        <Typography fontSize={13} color="text.secondary" mb={2}>
                            Danh sách bạn bè được hiển thị trong danh bạ
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <RadioGroup name="contactDisplay" value={contactDisplay} onChange={(e) => setContactDisplay(e.target.value as "all" | "online")}>
                                <FormControlLabel
                                    value="all"
                                    control={<Radio size="small" />}
                                    label={<Typography fontSize={14}>Hiển thị tất cả bạn bè</Typography>}
                                />
                                <FormControlLabel
                                    value="online"
                                    control={<Radio size="small" />}
                                    label={<Typography fontSize={14}>Chỉ hiển thị bạn bè đang online</Typography>}
                                />
                            </RadioGroup>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Ngôn ngữ
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <Typography fontSize={14}>Ngôn ngữ hiển thị</Typography>
                            <Box
                                component="select"
                                value={language}
                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLanguage(e.target.value)}
                                sx={{
                                    border: "1px solid",
                                    borderColor: "divider",
                                    borderRadius: 1,
                                    px: 2,
                                    py: 1,
                                    fontSize: 14,
                                    bgcolor: "background.default",
                                    color: "text.primary",
                                    cursor: "pointer",
                                    outline: "none",
                                    "&:focus": { borderColor: "primary.main" },
                                }}
                            >
                                <option value="vi">Tiếng Việt</option>
                                <option value="en">English</option>
                            </Box>
                        </Box>
                    </Box>
                );

            case "privacy":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Quyền riêng tư
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Quản lý quyền riêng tư và bảo mật tài khoản.
                        </Typography>

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Tương tác
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Cho phép người lạ nhắn tin</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Hiển thị trạng thái trực tuyến</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Hiển thị trạng thái &quot;Đã xem&quot;</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Bảo mật
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                                    <Box sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1.5 }}>
                                        <VpnKeyIcon sx={{ fontSize: 24, color: "text.secondary" }} />
                                    </Box>
                                    <Box>
                                        <Typography fontSize={15} fontWeight={500}>Đổi mật khẩu</Typography>
                                        <Typography fontSize={13} color="text.secondary">Xác thực 2 bước qua OTP</Typography>
                                    </Box>
                                </Box>
                                <Button
                                    variant="outlined" 
                                    size="small"
                                    onClick={() => router.push(CLIENT_PATH.CHANGE_PASSWORD)}
                                    sx={{ textTransform: "none", borderRadius: 2 }}
                                >
                                    Đổi
                                </Button>
                            </Box>
                        </Box>
                    </Box>
                );

            case "sync":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Đồng bộ tin nhắn
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Tin nhắn sẽ được đồng bộ giữa các thiết bị khi bạn đăng nhập.
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14} fontWeight={500}>Tự động đồng bộ</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                        </Box>
                    </Box>
                );

            case "appearance":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Giao diện
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Tùy chỉnh cách ứng dụng hiển thị trên thiết bị của bạn.
                        </Typography>

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Chủ đề
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <Box sx={{ display: "flex", gap: 3, mb: 1, flexWrap: "wrap" }}>
                                {(["light", "dark", "system"] as const).map((t) => (
                                    <Box
                                        key={t}
                                        onClick={() => handleThemeChange(t)}
                                        sx={{
                                            cursor: "pointer",
                                            textAlign: "center",
                                        }}
                                    >
                                        <Box
                                            sx={{
                                                width: 120,
                                                height: 80,
                                                borderRadius: 2,
                                                border: themeMode === t ? "2px solid #1877f2" : "2px solid",
                                                borderColor: "divider",
                                                bgcolor: t === "dark" ? "#1a1a2e" : t === "system" ? "linear-gradient(135deg, #fff 50%, #1a1a2e 50%)" : "#f0f2f5",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                mb: 1,
                                                transition: "border-color 0.2s",
                                            }}
                                        >
                                            <Box sx={{
                                                width: 80,
                                                height: 50,
                                                borderRadius: 1,
                                                bgcolor: t === "dark" ? "#2d2d44" : t === "system" ? "#ddd" : "#fff",
                                                border: "1px solid",
                                                borderColor: t === "dark" ? "#3d3d5c" : "#ccc",
                                                boxShadow: 1,
                                            }}>
                                                <Box sx={{ width: 40, height: 6, bgcolor: "#1877f2", borderRadius: 0.5, m: 1 }} />
                                                <Box sx={{ width: 30, height: 6, bgcolor: t === "dark" ? "#444" : "#e4e6eb", borderRadius: 0.5, mx: 1 }} />
                                            </Box>
                                        </Box>
                                        <FormControlLabel
                                            value={t}
                                            control={<Radio name="theme" size="small" checked={themeMode === t} onChange={() => handleThemeChange(t)} />}
                                            label={<Typography fontSize={14}>{t === "light" ? "Sáng" : t === "dark" ? "Tối" : "Hệ Thống"}</Typography>}
                                            sx={{ m: 0 }}
                                        />
                                    </Box>
                                ))}
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Hình nền
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <Typography fontSize={14}>Hiển thị nền gradient</Typography>
                            <Switch size="small" checked={avatarBackground} onChange={(e) => setAvatarBackground(e.target.checked)} />
                        </Box>
                    </Box>
                );

            case "notifications":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Thông báo
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Kiểm soát cách và thời điểm bạn nhận thông báo.
                        </Typography>

                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14} fontWeight={500}>Hiển thị thông báo</Typography>
                                <Switch size="small" checked={notificationEnabled} onChange={(e) => setNotificationEnabled(e.target.checked)} />
                            </Box>
                            <Divider />
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", opacity: notificationEnabled ? 1 : 0.5 }}>
                                <Box>
                                    <Typography fontSize={14}>Phát âm thanh</Typography>
                                    <Typography fontSize={12} color="text.secondary">Kêu "ting" khi có tin nhắn mới</Typography>
                                </Box>
                                <Switch size="small" disabled={!notificationEnabled} checked={notificationSound} onChange={(e) => setNotificationSound(e.target.checked)} />
                            </Box>
                        </Box>
                    </Box>
                );

            case "messages":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Tin nhắn
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Tùy chỉnh trải nghiệm trong khung chat.
                        </Typography>
                        
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Gửi tin nhắn bằng phím Enter</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Hiển thị xem trước link</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Hiển thị trạng thái đang nhập</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                        </Box>
                    </Box>
                );

            case "utilities":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Tiện ích
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Các tính năng nâng cao.
                        </Typography>
                        
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Tự động phát GIF</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Tự động tải file nhỏ</Typography>
                                <Switch size="small" />
                            </Box>
                        </Box>
                    </Box>
                );

            default:
                return null;
        }
    };

    return (
        <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "background.default" }}>
            {/* Left Sidebar Menu */}
            <Box
                sx={{
                    width: 300,
                    borderRight: "1px solid",
                    borderColor: "divider",
                    bgcolor: "background.paper",
                    display: "flex",
                    flexDirection: "column",
                }}
            >
                <Box sx={{ p: 2, display: "flex", alignItems: "center", gap: 2, borderBottom: "1px solid", borderColor: "divider" }}>
                    <IconButton onClick={handleBack} size="small" sx={{ bgcolor: "action.hover" }}>
                        <ArrowBackIcon />
                    </IconButton>
                    <Typography fontSize={20} fontWeight={700} color="text.primary">
                        Cài đặt
                    </Typography>
                </Box>
                <List sx={{ flex: 1, px: 1.5, py: 2 }}>
                    {TABS.map((tab) => (
                        <ListItemButton
                            key={tab.key}
                            selected={activeTab === tab.key}
                            onClick={() => setActiveTab(tab.key)}
                            sx={{
                                borderRadius: 2,
                                mb: 0.5,
                                py: 1.5,
                                "&.Mui-selected": {
                                    bgcolor: "primary.main",
                                    color: "white",
                                    "&:hover": { bgcolor: "primary.dark" },
                                    "& .MuiListItemIcon-root": { color: "white" },
                                    "& .MuiTypography-root": { fontWeight: 600 },
                                    boxShadow: "0 4px 12px rgba(24, 119, 242, 0.2)",
                                },
                            }}
                        >
                            <ListItemIcon sx={{ minWidth: 40, color: activeTab === tab.key ? "white" : "text.secondary" }}>
                                {tab.icon}
                            </ListItemIcon>
                            <ListItemText
                                primary={tab.label}
                                primaryTypographyProps={{ fontSize: 15 }}
                            />
                        </ListItemButton>
                    ))}
                </List>
            </Box>

            {/* Right Content Area */}
            <Box sx={{ flex: 1, height: "100vh", overflowY: "auto", bgcolor: "background.default", p: 4, display: "flex", justifyContent: "center" }}>
                <Box sx={{ width: "100%", maxWidth: 800 }}>
                    {renderContent()}
                </Box>
            </Box>
        </Box>
    );
}
