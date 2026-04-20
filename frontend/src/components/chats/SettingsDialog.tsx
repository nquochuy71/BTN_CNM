"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import {
    Dialog,
    DialogContent,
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
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SettingsIcon from "@mui/icons-material/Settings";
import LockIcon from "@mui/icons-material/Lock";
import SyncIcon from "@mui/icons-material/Sync";
import PaletteIcon from "@mui/icons-material/Palette";
import NotificationsIcon from "@mui/icons-material/Notifications";
import ChatIcon from "@mui/icons-material/Chat";
import TuneIcon from "@mui/icons-material/Tune";
import VpnKeyIcon from "@mui/icons-material/VpnKey";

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

interface SettingsDialogProps {
    open: boolean;
    onClose: () => void;
}

export default function SettingsDialog({ open, onClose }: SettingsDialogProps) {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<SettingsTab>("general");

    // Local settings state (frontend only, no backend yet)
    const [contactDisplay, setContactDisplay] = useState<"all" | "online">("online");
    const [language, setLanguage] = useState("vi");
    const [theme, setTheme] = useState<"light" | "dark" | "system">("light");
    const [avatarBackground, setAvatarBackground] = useState(false);
    const [notificationEnabled, setNotificationEnabled] = useState(true);
    const [notificationSound, setNotificationSound] = useState(false);

    const renderContent = () => {
        switch (activeTab) {
            case "general":
                return (
                    <Box>
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={1}>
                            Danh bạ
                        </Typography>
                        <Typography fontSize={13} color="#65676b" mb={2}>
                            Danh sách bạn bè được hiển thị trong danh bạ
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: { xs: 1.5, sm: 2 } }}>
                            <RadioGroup value={contactDisplay} onChange={(e) => setContactDisplay(e.target.value as "all" | "online")}>
                                <FormControlLabel
                                    value="all"
                                    control={<Radio size="small" />}
                                    label={<Typography fontSize={14}>Hiển thị tất cả bạn bè</Typography>}
                                />
                                <FormControlLabel
                                    value="online"
                                    control={<Radio size="small" />}
                                    label={<Typography fontSize={14}>Chỉ hiển thị bạn bè đang sử dụng Zalo</Typography>}
                                />
                            </RadioGroup>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={1}>
                            Ngôn ngữ
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: { xs: 1.5, sm: 2 }, display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: { xs: 1.25, sm: 0 } }}>
                            <Typography fontSize={14}>Thay đổi ngôn ngữ</Typography>
                            <Box
                                component="select"
                                value={language}
                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setLanguage(e.target.value)}
                                sx={{
                                    border: "1px solid #ddd",
                                    borderRadius: 1,
                                    px: 2,
                                    py: 0.75,
                                    fontSize: 14,
                                    bgcolor: "white",
                                    width: { xs: "100%", sm: "auto" },
                                    cursor: "pointer",
                                    outline: "none",
                                    "&:focus": { borderColor: "#1877f2" },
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
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Quyền riêng tư
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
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

                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Bảo mật tài khoản
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                                    <VpnKeyIcon sx={{ fontSize: 20, color: "#65676b", "@media (max-width: 767.95px)": { display: "none" } }} />
                                    <Box>
                                        <Typography fontSize={14}>Đổi mật khẩu</Typography>
                                        <Typography fontSize={12} color="#65676b">Xác thực 2 bước qua Email OTP</Typography>
                                    </Box>
                                </Box>
                                <IconButton size="small" onClick={() => { onClose(); router.push(CLIENT_PATH.CHANGE_PASSWORD); }}
                                    sx={{ bgcolor: "#e7f3ff", "&:hover": { bgcolor: "#dbeafe" } }}>
                                    <VpnKeyIcon sx={{ fontSize: 18, color: "#1877f2", "@media (max-width: 767.95px)": { display: "none" } }} />
                                    <Typography sx={{ display: "none", fontSize: 13, fontWeight: 600, color: "#1877f2", "@media (max-width: 767.95px)": { display: "block" } }}>
                                        Đổi
                                    </Typography>
                                </IconButton>
                            </Box>
                        </Box>
                    </Box>
                );

            case "sync":
                return (
                    <Box>
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Đồng bộ tin nhắn
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Tự động đồng bộ tin nhắn</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Typography fontSize={12} color="#65676b">
                                Tin nhắn sẽ được đồng bộ giữa các thiết bị khi bạn đăng nhập.
                            </Typography>
                        </Box>
                    </Box>
                );

            case "appearance":
                return (
                    <Box>
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Cài đặt giao diện
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2 }}>
                            <Box sx={{ display: "flex", gap: 3, mb: 1 }}>
                                {(["light", "dark", "system"] as const).map((t) => (
                                    <Box
                                        key={t}
                                        onClick={() => setTheme(t)}
                                        sx={{
                                            cursor: "pointer",
                                            textAlign: "center",
                                        }}
                                    >
                                        <Box
                                            sx={{
                                                width: 100,
                                                height: 65,
                                                borderRadius: 2,
                                                border: theme === t ? "2px solid #1877f2" : "2px solid #e4e6eb",
                                                bgcolor: t === "dark" ? "#1a1a2e" : t === "system" ? "linear-gradient(135deg, #fff 50%, #1a1a2e 50%)" : "#f0f2f5",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                mb: 0.5,
                                                transition: "border-color 0.2s",
                                            }}
                                        >
                                            <Box sx={{
                                                width: 60,
                                                height: 35,
                                                borderRadius: 1,
                                                bgcolor: t === "dark" ? "#2d2d44" : t === "system" ? "#ddd" : "#fff",
                                                border: "1px solid",
                                                borderColor: t === "dark" ? "#3d3d5c" : "#ccc",
                                            }}>
                                                <Box sx={{ width: 35, height: 6, bgcolor: "#1877f2", borderRadius: 0.5, m: 0.5 }} />
                                                <Box sx={{ width: 25, height: 6, bgcolor: t === "dark" ? "#444" : "#e4e6eb", borderRadius: 0.5, mx: 0.5 }} />
                                            </Box>
                                        </Box>
                                        <FormControlLabel
                                            value={t}
                                            control={<Radio size="small" checked={theme === t} onChange={() => setTheme(t)} />}
                                            label={<Typography fontSize={13}>{t === "light" ? "Sáng" : t === "dark" ? "Tối" : "Hệ Thống"}</Typography>}
                                            sx={{ m: 0 }}
                                        />
                                    </Box>
                                ))}
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Hình nền chat
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <Typography fontSize={14}>Sử dụng Avatar làm hình nền</Typography>
                            <Switch size="small" checked={avatarBackground} onChange={(e) => setAvatarBackground(e.target.checked)} />
                        </Box>
                    </Box>
                );

            case "notifications":
                return (
                    <Box>
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={1}>
                            Cài đặt thông báo
                        </Typography>
                        <Typography fontSize={13} color="#65676b" mb={2}>
                            Nhận được thông báo mỗi khi có tin nhắn mới
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2 }}>
                            <Box sx={{ display: "flex", gap: 3 }}>
                                {([true, false] as const).map((enabled) => (
                                    <Box
                                        key={String(enabled)}
                                        onClick={() => setNotificationEnabled(enabled)}
                                        sx={{ cursor: "pointer", textAlign: "center" }}
                                    >
                                        <Box
                                            sx={{
                                                width: 100,
                                                height: 65,
                                                borderRadius: 2,
                                                border: notificationEnabled === enabled ? "2px solid #1877f2" : "2px solid #e4e6eb",
                                                bgcolor: "#f0f2f5",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                mb: 0.5,
                                                transition: "border-color 0.2s",
                                            }}
                                        >
                                            <Box sx={{
                                                width: 60,
                                                height: 35,
                                                borderRadius: 1,
                                                bgcolor: "#fff",
                                                border: "1px solid #ccc",
                                            }}>
                                                {enabled && <Box sx={{ width: 35, height: 6, bgcolor: "#1877f2", borderRadius: 0.5, m: 0.5 }} />}
                                            </Box>
                                        </Box>
                                        <FormControlLabel
                                            value={String(enabled)}
                                            control={<Radio size="small" checked={notificationEnabled === enabled} onChange={() => setNotificationEnabled(enabled)} />}
                                            label={<Typography fontSize={13}>{enabled ? "Bật" : "Tắt"}</Typography>}
                                            sx={{ m: 0 }}
                                        />
                                    </Box>
                                ))}
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Âm thanh thông báo
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <Typography fontSize={14}>Phát âm thanh khi có tin nhắn & thông báo mới</Typography>
                            <Switch size="small" checked={notificationSound} onChange={(e) => setNotificationSound(e.target.checked)} />
                        </Box>
                    </Box>
                );

            case "messages":
                return (
                    <Box>
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Tin nhắn
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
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
                        <Typography fontSize={16} fontWeight={600} color="#050505" mb={2}>
                            Tiện ích
                        </Typography>
                        <Box sx={{ bgcolor: "#f5f6f8", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Tự động phát GIF</Typography>
                                <Switch size="small" defaultChecked />
                            </Box>
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                <Typography fontSize={14}>Tự động tải file nhỏ hơn 5MB</Typography>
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
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth={false}
            PaperProps={{
                sx: {
                    width: 720,
                    height: 520,
                    maxHeight: "80vh",
                    borderRadius: 2,
                    overflow: "hidden",
                },
            }}
        >
            <DialogContent sx={{ p: 0, display: "flex", height: "100%" }}>
                {/* Left sidebar tabs */}
                <Box
                    sx={{
                        width: 240,
                        borderRight: "1px solid #e4e6eb",
                        display: "flex",
                        flexDirection: "column",
                        bgcolor: "#f5f6f8",
                        "@media (max-width: 767.95px)": {
                            width: 72,
                        },
                    }}
                >
                    <Box sx={{ p: 2, pb: 1, "@media (max-width: 767.95px)": { p: 1, pb: 1 } }}>
                        <Typography fontSize={18} fontWeight={700} color="#050505" sx={{ "@media (max-width: 767.95px)": { display: "none" } }}>
                            Cài đặt
                        </Typography>
                    </Box>
                    <List sx={{ flex: 1, px: 1, "@media (max-width: 767.95px)": { px: 0.5 } }}>
                        {TABS.map((tab) => (
                            <ListItemButton
                                key={tab.key}
                                selected={activeTab === tab.key}
                                onClick={() => setActiveTab(tab.key)}
                                sx={{
                                    borderRadius: 1.5,
                                    mb: 0.25,
                                    py: 1,
                                    "@media (max-width: 767.95px)": {
                                        px: 1,
                                        justifyContent: "center",
                                    },
                                    "&.Mui-selected": {
                                        bgcolor: "#e7f3ff",
                                        color: "#1877f2",
                                        "&:hover": { bgcolor: "#dbeafe" },
                                        "& .MuiListItemIcon-root": { color: "#1877f2" },
                                    },
                                }}
                            >
                                <ListItemIcon sx={{ minWidth: 36, color: "#65676b", "@media (max-width: 767.95px)": { minWidth: 0 } }}>
                                    {tab.icon}
                                </ListItemIcon>
                                <ListItemText
                                    primary={tab.label}
                                    primaryTypographyProps={{ fontSize: 14, fontWeight: activeTab === tab.key ? 600 : 400 }}
                                    sx={{ "@media (max-width: 767.95px)": { display: "none" } }}
                                />
                            </ListItemButton>
                        ))}
                    </List>
                </Box>

                {/* Right content area */}
                <Box sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
                    {/* Close button */}
                    <Box sx={{ display: "flex", justifyContent: "flex-end", p: 1.5, pb: 0 }}>
                        <IconButton onClick={onClose} size="small">
                            <CloseIcon sx={{ fontSize: 22, color: "#65676b" }} />
                        </IconButton>
                    </Box>

                    {/* Tab content */}
                    <Box sx={{ flex: 1, overflow: "auto", px: { xs: 1.5, sm: 3 }, pb: { xs: 1.5, sm: 3 }, pt: 1 }}>
                        {renderContent()}
                    </Box>
                </Box>
            </DialogContent>
        </Dialog>
    );
}
