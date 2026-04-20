"use client";

import React, { useState, useEffect, useCallback } from "react";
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
    Button,
    CircularProgress,
    Collapse,
    TextField,
    Chip,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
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
import SecurityIcon from "@mui/icons-material/Security";
import EmailIcon from "@mui/icons-material/Email";
import PhonelinkLockIcon from "@mui/icons-material/PhonelinkLock";
import KeyIcon from "@mui/icons-material/Key";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useThemeStore, ThemeMode } from "@/stores/useThemeStore";
import { authService } from "@/services/auth.service";
import { accountService, UserSettings } from "@/services/account.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { QRCodeSVG } from "qrcode.react";

import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import LockClockIcon from "@mui/icons-material/LockClock";

type SettingsTab =
    | "general"
    | "privacy"
    | "security"
    | "sync"
    | "appearance"
    | "notifications"
    | "messages"
    | "utilities";

const TABS: { key: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { key: "general", label: "Cài đặt chung", icon: <SettingsIcon sx={{ fontSize: 20 }} /> },
    { key: "privacy", label: "Quyền riêng tư", icon: <LockIcon sx={{ fontSize: 20 }} /> },
    { key: "security", label: "Bảo mật MFA", icon: <SecurityIcon sx={{ fontSize: 20 }} /> },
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

    // Account settings state (from backend)
    const [accountSettings, setAccountSettings] = useState<UserSettings | null>(null);
    const [settingsLoading, setSettingsLoading] = useState(false);
    const [selfBlockLoading, setSelfBlockLoading] = useState(false);
    const [selfBlockDialogOpen, setSelfBlockDialogOpen] = useState(false);
    const [profileBlockLoading, setProfileBlockLoading] = useState(false);
    const { logout } = useAuthStore();

    // Fetch account settings
    useEffect(() => {
        if (activeTab === "privacy" && !accountSettings) {
            const fetchSettings = async () => {
                setSettingsLoading(true);
                try {
                    const data = await accountService.getSettings();
                    setAccountSettings(data);
                } catch { /* ignore */ }
                finally { setSettingsLoading(false); }
            };
            fetchSettings();
        }
    }, [activeTab, accountSettings]);

    const handleSelfBlock = async () => {
        if (selfBlockLoading) return;
        setSelfBlockLoading(true);
        try {
            await accountService.selfBlockAccount();
            toast.success("Tài khoản đã được tạm khóa 30 ngày");
            await authService.logout();
            logout();
            router.push(CLIENT_PATH.LOGIN);
        } catch { toast.error("Không thể khóa tài khoản"); }
        finally { setSelfBlockLoading(false); }
    };

    const handleToggleProfileBlock = async () => {
        if (profileBlockLoading || !accountSettings) return;
        const newValue = !accountSettings.selfProfileBlocked;
        setProfileBlockLoading(true);
        try {
            await accountService.toggleProfileBlock(newValue);
            setAccountSettings(prev => prev ? { ...prev, selfProfileBlocked: newValue } : prev);
            toast.success(newValue ? "Trang cá nhân đã được ẩn" : "Trang cá nhân đã hiển thị trở lại");
        } catch { toast.error("Không thể cập nhật cài đặt"); }
        finally { setProfileBlockLoading(false); }
    };

    // MFA state
    interface MfaStatus {
        mfaEmailVerified: boolean;
        mfaTotpEnabled: boolean;
        mfaRsaEnabled: boolean;
        mfaSetupCompleted: boolean;
        email: string | null;
    }
    const [mfaStatus, setMfaStatus] = useState<MfaStatus | null>(null);
    const [mfaLoading, setMfaLoading] = useState(false);
    const [mfaExpandedMethod, setMfaExpandedMethod] = useState<"email" | "totp" | "rsa" | null>(null);

    // MFA Email state
    const [mfaEmail, setMfaEmail] = useState("");
    const [mfaEmailOtp, setMfaEmailOtp] = useState("");
    const [mfaEmailOtpSent, setMfaEmailOtpSent] = useState(false);
    const [mfaEmailLoading, setMfaEmailLoading] = useState(false);
    const [mfaEmailResetPhase, setMfaEmailResetPhase] = useState<"idle" | "verify" | "setup">("idle");
    const [mfaEmailResetOtp, setMfaEmailResetOtp] = useState("");
    const [mfaEmailResetMasked, setMfaEmailResetMasked] = useState("");

    // MFA TOTP state
    const [mfaTotpSecret, setMfaTotpSecret] = useState("");
    const [mfaTotpOtpauthUrl, setMfaTotpOtpauthUrl] = useState("");
    const [mfaTotpToken, setMfaTotpToken] = useState("");
    const [mfaTotpGenerated, setMfaTotpGenerated] = useState(false);
    const [mfaTotpLoading, setMfaTotpLoading] = useState(false);
    const [mfaTotpResetPhase, setMfaTotpResetPhase] = useState<"idle" | "verify" | "setup">("idle");
    const [mfaTotpResetToken, setMfaTotpResetToken] = useState("");
    const [showMfaTotpSecret, setShowMfaTotpSecret] = useState(false);

    // MFA RSA state
    const [mfaRsaLoading, setMfaRsaLoading] = useState(false);

    const fetchMfaStatus = useCallback(async () => {
        setMfaLoading(true);
        try {
            const res = await authService.getMfaStatus();
            const data = res.data || res;
            setMfaStatus(data);
        } catch { /* ignore */ }
        finally { setMfaLoading(false); }
    }, []);

    useEffect(() => {
        if (activeTab === "security" && !mfaStatus) {
            fetchMfaStatus();
        }
    }, [activeTab, mfaStatus, fetchMfaStatus]);

    const handleMfaEmailSendOtp = async () => {
        if (!mfaEmail) return;
        setMfaEmailLoading(true);
        try {
            await authService.mfaEmailSendOtp(mfaEmail);
            setMfaEmailOtpSent(true);
            toast.success("Đã gửi OTP đến email");
        } catch { toast.error("Gửi OTP thất bại"); }
        finally { setMfaEmailLoading(false); }
    };

    const handleMfaEmailVerify = async () => {
        if (!mfaEmailOtp) return;
        setMfaEmailLoading(true);
        try {
            await authService.mfaEmailVerify(mfaEmailOtp);
            toast.success("Xác thực email thành công!");
            await fetchMfaStatus();
            setMfaExpandedMethod(null);
            setMfaEmailOtpSent(false);
            setMfaEmailOtp("");
            setMfaEmailResetPhase("idle");
        } catch { toast.error("Mã OTP không hợp lệ"); }
        finally { setMfaEmailLoading(false); }
    };

    // Email reset: send OTP to current email
    const handleMfaEmailResetSend = async () => {
        setMfaEmailLoading(true);
        try {
            const res = await authService.mfaEmailResetSendOtp();
            const data = res.data || res;
            setMfaEmailResetMasked(data.maskedEmail || "***");
            setMfaEmailResetPhase("verify");
            toast.success("Đã gửi mã xác thực đến email hiện tại");
        } catch { toast.error("Gửi OTP thất bại"); }
        finally { setMfaEmailLoading(false); }
    };

    // Email reset: verify current OTP then allow new setup
    const handleMfaEmailResetVerify = async () => {
        if (!mfaEmailResetOtp) return;
        setMfaEmailLoading(true);
        try {
            await authService.mfaEmailResetVerify(mfaEmailResetOtp);
            toast.success("Xác thực thành công. Thiết lập email mới.");
            setMfaEmailResetPhase("setup");
            setMfaEmailResetOtp("");
            await fetchMfaStatus();
        } catch { toast.error("Mã OTP không hợp lệ"); }
        finally { setMfaEmailLoading(false); }
    };

    const handleMfaTotpGenerate = async () => {
        setMfaTotpLoading(true);
        try {
            const res = await authService.mfaTotpGenerate();
            const data = res.data || res;
            setMfaTotpSecret(data.secret);
            setMfaTotpOtpauthUrl(data.otpauthUrl || "");
            setMfaTotpGenerated(true);
        } catch { toast.error("Tạo TOTP thất bại"); }
        finally { setMfaTotpLoading(false); }
    };

    const handleMfaTotpVerify = async () => {
        if (!mfaTotpToken) return;
        setMfaTotpLoading(true);
        try {
            await authService.mfaTotpVerify(mfaTotpToken);
            toast.success("Xác thực TOTP thành công!");
            await fetchMfaStatus();
            setMfaExpandedMethod(null);
            setMfaTotpGenerated(false);
            setMfaTotpToken("");
            setMfaTotpResetPhase("idle");
        } catch { toast.error("Mã xác thực không hợp lệ"); }
        finally { setMfaTotpLoading(false); }
    };

    // TOTP reset: verify current code then generate new secret
    const handleMfaTotpResetVerify = async () => {
        if (!mfaTotpResetToken) return;
        setMfaTotpLoading(true);
        try {
            const res = await authService.mfaTotpReset(mfaTotpResetToken);
            const data = res.data || res;
            setMfaTotpSecret(data.secret);
            setMfaTotpOtpauthUrl(data.otpauthUrl || "");
            setMfaTotpGenerated(true);
            setMfaTotpResetPhase("setup");
            setMfaTotpResetToken("");
            toast.success("Đã tạo mã TOTP mới. Xác nhận mã từ Authenticator.");
            await fetchMfaStatus();
        } catch { toast.error("Mã xác thực hiện tại không hợp lệ"); }
        finally { setMfaTotpLoading(false); }
    };

    const handleMfaRsaGenerate = async () => {
        setMfaRsaLoading(true);
        try {
            const res = await authService.mfaRsaGenerate();
            const data = res.data || res;
            const blob = new Blob([data.privateKeyPem], { type: "application/x-pem-file" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${data.username || "socialchat"}_private_key.pem`;
            a.click();
            URL.revokeObjectURL(url);
            toast.success("Đã tải file khóa bảo mật mới!");
            await fetchMfaStatus();
            setMfaExpandedMethod(null);
        } catch { toast.error("Tạo RSA thất bại"); }
        finally { setMfaRsaLoading(false); }
    };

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
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: { xs: 1.5, sm: 2 }, boxShadow: 1 }}>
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
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: { xs: 1.5, sm: 2 }, boxShadow: 1, display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: { xs: 1.25, sm: 0 } }}>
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
                                    width: { xs: "100%", sm: "auto" },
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
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: { xs: 1, sm: 0 } }}>
                                <Typography fontSize={14}>Cho phép người lạ nhắn tin</Typography>
                                <Switch size="small" defaultChecked sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }} />
                            </Box>
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: { xs: 1, sm: 0 } }}>
                                <Typography fontSize={14}>Hiển thị trạng thái trực tuyến</Typography>
                                <Switch size="small" defaultChecked sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }} />
                            </Box>
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: { xs: 1, sm: 0 } }}>
                                <Typography fontSize={14}>Hiển thị trạng thái &quot;Đã xem&quot;</Typography>
                                <Switch size="small" defaultChecked sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }} />
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Bảo mật
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: { xs: 1.5, sm: 0 } }}>
                                <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, gap: { xs: 1, sm: 2 } }}>
                                    <Box sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1.5, "@media (max-width: 767.95px)": { display: "none" } }}>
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
                                    sx={{ textTransform: "none", borderRadius: 2, alignSelf: { xs: "flex-end", sm: "auto" } }}
                                >
                                    Đổi
                                </Button>
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Trang cá nhân
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1, display: "flex", flexDirection: "column", gap: 2 }}>
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: { xs: 1.5, sm: 0 } }}>
                                <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, gap: { xs: 1, sm: 2 } }}>
                                    <Box sx={{ p: 1, bgcolor: accountSettings?.selfProfileBlocked ? "warning.main" : "action.hover", borderRadius: 1.5, "@media (max-width: 767.95px)": { display: "none" } }}>
                                        <VisibilityOffIcon sx={{ fontSize: 24, color: accountSettings?.selfProfileBlocked ? "white" : "text.secondary" }} />
                                    </Box>
                                    <Box>
                                        <Typography fontSize={15} fontWeight={500}>Ẩn trang cá nhân</Typography>
                                        <Typography fontSize={13} color="text.secondary">Người khác sẽ không thể xem được trang cá nhân của bạn</Typography>
                                    </Box>
                                </Box>
                                <Switch
                                    size="small"
                                    checked={accountSettings?.selfProfileBlocked ?? false}
                                    disabled={settingsLoading || profileBlockLoading}
                                    onChange={handleToggleProfileBlock}
                                    sx={{ alignSelf: { xs: "flex-end", sm: "auto" } }}
                                />
                            </Box>
                        </Box>

                        <Divider sx={{ my: 3 }} />

                        <Typography fontSize={15} fontWeight={600} color="text.primary" mb={2}>
                            Tạm khóa tài khoản
                        </Typography>
                        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, p: 2, boxShadow: 1 }}>
                            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between", gap: { xs: 1.5, sm: 0 } }}>
                                <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "flex-start", sm: "center" }, gap: { xs: 1, sm: 2 } }}>
                                    <Box sx={{ p: 1, bgcolor: "#fef2f2", borderRadius: 1.5, "@media (max-width: 767.95px)": { display: "none" } }}>
                                        <LockClockIcon sx={{ fontSize: 24, color: "#ef4444" }} />
                                    </Box>
                                    <Box>
                                        <Typography fontSize={15} fontWeight={500}>Tạm khóa tài khoản 30 ngày</Typography>
                                        <Typography fontSize={13} color="text.secondary">
                                            Tài khoản sẽ bị khóa và tự động mở lại sau 30 ngày.
                                            Bạn có thể mở khóa sớm khi đăng nhập lại.
                                        </Typography>
                                    </Box>
                                </Box>
                                <Button
                                    variant="contained"
                                    size="small"
                                    color="error"
                                    disabled={selfBlockLoading || settingsLoading}
                                    onClick={() => setSelfBlockDialogOpen(true)}
                                    sx={{ textTransform: "none", borderRadius: 2, minWidth: 100, alignSelf: { xs: "flex-end", sm: "auto" } }}
                                >
                                    {selfBlockLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Tạm khóa"}
                                </Button>
                                <Dialog open={selfBlockDialogOpen} onClose={() => setSelfBlockDialogOpen(false)}>
                                    <DialogTitle sx={{ fontWeight: 600 }}>Tạm khóa tài khoản?</DialogTitle>
                                    <DialogContent>
                                        <DialogContentText>
                                            Bạn có chắc muốn tạm khóa tài khoản trong 30 ngày? Bạn sẽ bị đăng xuất ngay lập tức.
                                            Bạn có thể mở khóa sớm bằng cách đăng nhập lại và xác thực.
                                        </DialogContentText>
                                    </DialogContent>
                                    <DialogActions>
                                        <Button onClick={() => setSelfBlockDialogOpen(false)} sx={{ textTransform: "none" }}>Hủy</Button>
                                        <Button
                                            onClick={() => { setSelfBlockDialogOpen(false); handleSelfBlock(); }}
                                            color="error" variant="contained"
                                            sx={{ textTransform: "none" }}
                                        >
                                            Xác nhận tạm khóa
                                        </Button>
                                    </DialogActions>
                                </Dialog>
                            </Box>
                        </Box>
                    </Box>
                );

            case "security":
                return (
                    <Box>
                        <Typography fontSize={18} fontWeight={600} color="text.primary" mb={1}>
                            Xác thực đa yếu tố (MFA)
                        </Typography>
                        <Typography fontSize={14} color="text.secondary" mb={3}>
                            Thêm các phương thức bảo mật để bảo vệ tài khoản của bạn.
                        </Typography>

                        {mfaLoading ? (
                            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                                <CircularProgress size={32} />
                            </Box>
                        ) : (
                            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                {/* Email MFA */}
                                <Box sx={{ bgcolor: "background.paper", borderRadius: 2, boxShadow: 1, overflow: "hidden" }}>
                                    <Box
                                        onClick={() => !mfaStatus?.mfaEmailVerified && setMfaExpandedMethod(mfaExpandedMethod === "email" ? null : "email")}
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 2, cursor: mfaStatus?.mfaEmailVerified ? "default" : "pointer", "&:hover": { bgcolor: mfaStatus?.mfaEmailVerified ? "transparent" : "action.hover" } }}
                                    >
                                        <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0.75, sm: 2 }, minWidth: 0 }}>
                                            <Box sx={{ p: 1, bgcolor: mfaStatus?.mfaEmailVerified ? "success.main" : "action.hover", borderRadius: 1.5, display: { xs: "none", sm: "flex" } }}>
                                                <EmailIcon sx={{ fontSize: 24, color: mfaStatus?.mfaEmailVerified ? "white" : "text.secondary" }} />
                                            </Box>
                                            <Box>
                                                <Typography fontSize={15} fontWeight={500}>Xác thực Email</Typography>
                                                <Typography fontSize={13} color="text.secondary">Nhận mã OTP qua email</Typography>
                                            </Box>
                                        </Box>
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                            {mfaStatus?.mfaEmailVerified && (
                                                <>
                                                    <Chip label="Đã bật" color="success" size="small" icon={<CheckCircleIcon />} />
                                                    <Button variant="outlined" size="small" onClick={(e) => { e.stopPropagation(); setMfaExpandedMethod(mfaExpandedMethod === "email" ? null : "email"); setMfaEmailResetPhase("idle"); }} sx={{ textTransform: "none", ml: 1, fontSize: 12 }}>
                                                        Thay đổi
                                                    </Button>
                                                </>
                                            )}
                                            {!mfaStatus?.mfaEmailVerified && (
                                                <ExpandMoreIcon sx={{ transform: mfaExpandedMethod === "email" ? "rotate(180deg)" : "none", transition: "0.2s" }} />
                                            )}
                                        </Box>
                                    </Box>
                                    <Collapse in={mfaExpandedMethod === "email"}>
                                        <Box sx={{ p: 2, pt: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
                                            <Divider />
                                            {/* Reset flow: verify current email first */}
                                            {mfaStatus?.mfaEmailVerified && mfaEmailResetPhase === "idle" && (
                                                <>
                                                    <Typography fontSize={13} color="text.secondary">Xác thực email hiện tại để thay đổi.</Typography>
                                                    <Button variant="contained" disabled={mfaEmailLoading} onClick={handleMfaEmailResetSend} sx={{ textTransform: "none", py: 1.25 }}>
                                                        {mfaEmailLoading ? <CircularProgress size={18} /> : "Gửi mã xác thực đến email hiện tại"}
                                                    </Button>
                                                </>
                                            )}
                                            {mfaStatus?.mfaEmailVerified && mfaEmailResetPhase === "verify" && (
                                                <>
                                                    <Typography fontSize={13} color="text.secondary">Mã OTP đã gửi đến <strong>{mfaEmailResetMasked}</strong></Typography>
                                                    <TextField size="small" fullWidth label="Nhập mã OTP" value={mfaEmailResetOtp} onChange={(e) => setMfaEmailResetOtp(e.target.value)} />
                                                    <Button variant="contained" disabled={mfaEmailLoading || !mfaEmailResetOtp} onClick={handleMfaEmailResetVerify} sx={{ textTransform: "none", py: 1.25 }}>
                                                        {mfaEmailLoading ? <CircularProgress size={18} /> : "Xác nhận"}
                                                    </Button>
                                                </>
                                            )}
                                            {/* Normal setup flow (new or after reset) */}
                                            {(!mfaStatus?.mfaEmailVerified || mfaEmailResetPhase === "setup") && (
                                                <>
                                                    {!mfaEmailOtpSent ? (
                                                        <>
                                                            <TextField size="small" fullWidth label="Email mới" value={mfaEmail} onChange={(e) => setMfaEmail(e.target.value)} />
                                                            <Button variant="contained" disabled={mfaEmailLoading || !mfaEmail} onClick={handleMfaEmailSendOtp} sx={{ textTransform: "none", py: 1.25 }}>
                                                                {mfaEmailLoading ? <CircularProgress size={18} /> : "Gửi mã OTP"}
                                                            </Button>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <TextField size="small" fullWidth label="Nhập mã OTP" value={mfaEmailOtp} onChange={(e) => setMfaEmailOtp(e.target.value)} />
                                                            <Button variant="contained" disabled={mfaEmailLoading || !mfaEmailOtp} onClick={handleMfaEmailVerify} sx={{ textTransform: "none", py: 1.25 }}>
                                                                {mfaEmailLoading ? <CircularProgress size={18} /> : "Xác nhận"}
                                                            </Button>
                                                        </>
                                                    )}
                                                </>
                                            )}
                                        </Box>
                                    </Collapse>
                                </Box>

                                {/* TOTP MFA */}
                                <Box sx={{ bgcolor: "background.paper", borderRadius: 2, boxShadow: 1, overflow: "hidden" }}>
                                    <Box
                                        onClick={() => !mfaStatus?.mfaTotpEnabled && setMfaExpandedMethod(mfaExpandedMethod === "totp" ? null : "totp")}
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 2, cursor: mfaStatus?.mfaTotpEnabled ? "default" : "pointer", "&:hover": { bgcolor: mfaStatus?.mfaTotpEnabled ? "transparent" : "action.hover" } }}
                                    >
                                        <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0.75, sm: 2 }, minWidth: 0 }}>
                                            <Box sx={{ p: 1, bgcolor: mfaStatus?.mfaTotpEnabled ? "success.main" : "action.hover", borderRadius: 1.5, display: { xs: "none", sm: "flex" } }}>
                                                <PhonelinkLockIcon sx={{ fontSize: 24, color: mfaStatus?.mfaTotpEnabled ? "white" : "text.secondary" }} />
                                            </Box>
                                            <Box>
                                                <Typography fontSize={15} fontWeight={500}>Authenticator (TOTP)</Typography>
                                                <Typography fontSize={13} color="text.secondary">Microsoft / Google Authenticator</Typography>
                                            </Box>
                                        </Box>
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                            {mfaStatus?.mfaTotpEnabled && (
                                                <>
                                                    <Chip label="Đã bật" color="success" size="small" icon={<CheckCircleIcon />} />
                                                    <Button variant="outlined" size="small" onClick={(e) => { e.stopPropagation(); setMfaExpandedMethod(mfaExpandedMethod === "totp" ? null : "totp"); setMfaTotpResetPhase("idle"); setMfaTotpGenerated(false); }} sx={{ textTransform: "none", ml: 1, fontSize: 12 }}>
                                                        Thay đổi
                                                    </Button>
                                                </>
                                            )}
                                            {!mfaStatus?.mfaTotpEnabled && (
                                                <ExpandMoreIcon sx={{ transform: mfaExpandedMethod === "totp" ? "rotate(180deg)" : "none", transition: "0.2s" }} />
                                            )}
                                        </Box>
                                    </Box>
                                    <Collapse in={mfaExpandedMethod === "totp"}>
                                        <Box sx={{ p: 2, pt: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
                                            <Divider />
                                            {/* Reset flow: verify current TOTP first */}
                                            {mfaStatus?.mfaTotpEnabled && mfaTotpResetPhase === "idle" && (
                                                <>
                                                    <Typography fontSize={13} color="text.secondary">Nhập mã 6 số từ Authenticator hiện tại để thay đổi.</Typography>
                                                    <TextField size="small" fullWidth label="Mã 6 số hiện tại" value={mfaTotpResetToken} onChange={(e) => setMfaTotpResetToken(e.target.value)} />
                                                    <Button variant="contained" disabled={mfaTotpLoading || !mfaTotpResetToken} onClick={handleMfaTotpResetVerify} sx={{ textTransform: "none", py: 1.25 }}>
                                                        {mfaTotpLoading ? <CircularProgress size={18} /> : "Xác nhận & tạo mã mới"}
                                                    </Button>
                                                </>
                                            )}
                                            {/* Normal setup flow (new or after reset) */}
                                            {(!mfaStatus?.mfaTotpEnabled || mfaTotpResetPhase === "setup") && (
                                                <>
                                                    {!mfaTotpGenerated ? (
                                                        <Button variant="contained" disabled={mfaTotpLoading} onClick={handleMfaTotpGenerate} sx={{ textTransform: "none", py: 1.25 }}>
                                                            {mfaTotpLoading ? <CircularProgress size={18} /> : "Tạo mã bí mật"}
                                                        </Button>
                                                    ) : (
                                                        <>
                                                            {mfaTotpOtpauthUrl && (
                                                                <Box sx={{ display: "flex", justifyContent: "center", py: 1 }}>
                                                                    <Box sx={{ bgcolor: "white", p: 2, borderRadius: 2, border: "1px solid #e5e7eb" }}>
                                                                        <QRCodeSVG value={mfaTotpOtpauthUrl} size={180} />
                                                                    </Box>
                                                                </Box>
                                                            )}
                                                            <Typography fontSize={12} color="text.secondary" textAlign="center">
                                                                Quét mã QR hoặc nhập mã bí mật bên dưới vào ứng dụng Authenticator
                                                            </Typography>
                                                            <Box sx={{ bgcolor: "grey.100", borderRadius: 1, p: 1.5 }}>
                                                                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: showMfaTotpSecret ? 0.5 : 0 }}>
                                                                    <Typography fontSize={12} color="text.secondary">Secret Key:</Typography>
                                                                    <Button size="small" onClick={() => setShowMfaTotpSecret(!showMfaTotpSecret)} sx={{ textTransform: "none", fontSize: 12, minWidth: 0, p: 0.5 }}>
                                                                        {showMfaTotpSecret ? "Ẩn" : "Hiện mã"}
                                                                    </Button>
                                                                </Box>
                                                                <Collapse in={showMfaTotpSecret}>
                                                                    <Typography fontSize={14} fontFamily="monospace" fontWeight={600} sx={{ wordBreak: "break-all" }}>{mfaTotpSecret}</Typography>
                                                                </Collapse>
                                                            </Box>
                                                            <TextField size="small" fullWidth label="Nhập mã 6 số từ Authenticator" value={mfaTotpToken} onChange={(e) => setMfaTotpToken(e.target.value)} />
                                                            <Button variant="contained" disabled={mfaTotpLoading || !mfaTotpToken} onClick={handleMfaTotpVerify} sx={{ textTransform: "none", py: 1.25 }}>
                                                                {mfaTotpLoading ? <CircularProgress size={18} /> : "Xác nhận"}
                                                            </Button>
                                                        </>
                                                    )}
                                                </>
                                            )}
                                        </Box>
                                    </Collapse>
                                </Box>

                                {/* RSA MFA */}
                                <Box sx={{ bgcolor: "background.paper", borderRadius: 2, boxShadow: 1, overflow: "hidden" }}>
                                    <Box
                                        onClick={() => !mfaStatus?.mfaRsaEnabled && setMfaExpandedMethod(mfaExpandedMethod === "rsa" ? null : "rsa")}
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", p: 2, cursor: mfaStatus?.mfaRsaEnabled ? "default" : "pointer", "&:hover": { bgcolor: mfaStatus?.mfaRsaEnabled ? "transparent" : "action.hover" } }}
                                    >
                                        <Box sx={{ display: "flex", alignItems: "center", gap: { xs: 0.75, sm: 2 }, minWidth: 0 }}>
                                            <Box sx={{ p: 1, bgcolor: mfaStatus?.mfaRsaEnabled ? "success.main" : "action.hover", borderRadius: 1.5, display: { xs: "none", sm: "flex" } }}>
                                                <KeyIcon sx={{ fontSize: 24, color: mfaStatus?.mfaRsaEnabled ? "white" : "text.secondary" }} />
                                            </Box>
                                            <Box>
                                                <Typography fontSize={15} fontWeight={500}>Khóa bảo mật RSA</Typography>
                                                <Typography fontSize={13} color="text.secondary">Tải file .pem để đăng nhập</Typography>
                                            </Box>
                                        </Box>
                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                            {mfaStatus?.mfaRsaEnabled && (
                                                <>
                                                    <Chip label="Đã bật" color="success" size="small" icon={<CheckCircleIcon />} />
                                                    <Button variant="outlined" size="small" onClick={(e) => { e.stopPropagation(); setMfaExpandedMethod(mfaExpandedMethod === "rsa" ? null : "rsa"); }} sx={{ textTransform: "none", ml: 1, fontSize: 12 }}>
                                                        Tạo lại
                                                    </Button>
                                                </>
                                            )}
                                            {!mfaStatus?.mfaRsaEnabled && (
                                                <ExpandMoreIcon sx={{ transform: mfaExpandedMethod === "rsa" ? "rotate(180deg)" : "none", transition: "0.2s" }} />
                                            )}
                                        </Box>
                                    </Box>
                                    <Collapse in={mfaExpandedMethod === "rsa"}>
                                        <Box sx={{ p: 2, pt: 0, display: "flex", flexDirection: "column", gap: 1.5 }}>
                                            <Divider />
                                            <Typography fontSize={13} color="text.secondary">
                                                {mfaStatus?.mfaRsaEnabled
                                                    ? "Tạo cặp khóa RSA mới. Khóa cũ sẽ bị thay thế — file .pem mới sẽ được tải về."
                                                    : "Hệ thống sẽ tạo cặp khóa RSA 2048-bit. File .pem sẽ tự động tải về — hãy giữ an toàn."}
                                            </Typography>
                                            <Button variant="contained" disabled={mfaRsaLoading} onClick={handleMfaRsaGenerate} sx={{ textTransform: "none", py: 1.25 }}>
                                                {mfaRsaLoading ? <CircularProgress size={18} /> : mfaStatus?.mfaRsaEnabled ? "Tạo & tải khóa RSA mới" : "Tạo & tải khóa RSA"}
                                            </Button>
                                        </Box>
                                    </Collapse>
                                </Box>
                            </Box>
                        )}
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
                                    <Typography fontSize={12} color="text.secondary">Kêu &quot;ting&quot; khi có tin nhắn mới</Typography>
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
                    "@media (max-width: 767.95px)": {
                        width: 72,
                    },
                }}
            >
                <Box sx={{ p: 2, display: "flex", alignItems: "center", gap: 2, borderBottom: "1px solid", borderColor: "divider", "@media (max-width: 767.95px)": { p: 1, gap: 0, justifyContent: "center" } }}>
                    <IconButton onClick={handleBack} size="small" sx={{ bgcolor: "action.hover" }}>
                        <ArrowBackIcon />
                    </IconButton>
                    <Typography fontSize={20} fontWeight={700} color="text.primary" sx={{ "@media (max-width: 767.95px)": { display: "none" } }}>
                        Cài đặt
                    </Typography>
                </Box>
                <List sx={{ flex: 1, px: 1.5, py: 2, "@media (max-width: 767.95px)": { px: 0.5 } }}>
                    {TABS.map((tab) => (
                        <ListItemButton
                            key={tab.key}
                            selected={activeTab === tab.key}
                            onClick={() => setActiveTab(tab.key)}
                            sx={{
                                borderRadius: 2,
                                mb: 0.5,
                                py: 1.5,
                                "@media (max-width: 767.95px)": {
                                    px: 1,
                                    justifyContent: "center",
                                },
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
                            <ListItemIcon sx={{ minWidth: 40, color: activeTab === tab.key ? "white" : "text.secondary", "@media (max-width: 767.95px)": { minWidth: 0 } }}>
                                {tab.icon}
                            </ListItemIcon>
                            <ListItemText
                                primary={tab.label}
                                primaryTypographyProps={{ fontSize: 15 }}
                                sx={{ "@media (max-width: 767.95px)": { display: "none" } }}
                            />
                        </ListItemButton>
                    ))}
                </List>
            </Box>

            {/* Right Content Area */}
            <Box sx={{ flex: 1, height: "100vh", overflowY: "auto", bgcolor: "background.default", p: { xs: 1.5, sm: 2.5, md: 4 }, display: "flex", justifyContent: "center" }}>
                <Box sx={{ width: "100%", maxWidth: 800 }}>
                    {renderContent()}
                </Box>
            </Box>
        </Box>
    );
}
