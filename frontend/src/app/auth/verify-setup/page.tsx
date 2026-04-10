"use client";
import React, { useState, useEffect, useCallback } from "react";
import {
    Box,
    Typography,
    Button,
    Stack,
    TextField,
    CircularProgress,
    Chip,
    IconButton,
    InputAdornment,
    Collapse,
} from "@mui/material";
import {
    Email as EmailIcon,
    PhoneAndroid as PhoneIcon,
    VpnKey as KeyIcon,
    CheckCircle as CheckIcon,
    SkipNext as SkipIcon,
    ContentCopy as CopyIcon,
    Download as DownloadIcon,
    Shield as ShieldIcon,
    ArrowForward as ArrowIcon,
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";

interface MfaStatus {
    skipVerifyCount: number;
    mfaEmailVerified: boolean;
    mfaTotpEnabled: boolean;
    mfaRsaEnabled: boolean;
    mfaSetupCompleted: boolean;
    email: string | null;
    canSkip: boolean;
}

export default function VerifySetupPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [status, setStatus] = useState<MfaStatus | null>(null);

    // Email state
    const [emailExpanded, setEmailExpanded] = useState(false);
    const [email, setEmail] = useState("");
    const [emailOtp, setEmailOtp] = useState("");
    const [emailOtpSent, setEmailOtpSent] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);

    // TOTP state
    const [totpExpanded, setTotpExpanded] = useState(false);
    const [totpSecret, setTotpSecret] = useState("");
    const [totpUri, setTotpUri] = useState("");
    const [totpToken, setTotpToken] = useState("");
    const [totpGenerated, setTotpGenerated] = useState(false);
    const [totpLoading, setTotpLoading] = useState(false);

    // RSA state
    const [rsaExpanded, setRsaExpanded] = useState(false);
    const [rsaLoading, setRsaLoading] = useState(false);

    const fetchStatus = useCallback(async () => {
        try {
            const res = await authService.getMfaStatus();
            const data = res.data || res;
            setStatus(data);
        } catch {
            toast.error("Không thể tải trạng thái xác thực");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStatus();
    }, [fetchStatus]);

    const handleSkip = async () => {
        try {
            await authService.skipMfaVerification();
            toast.info("Đã bỏ qua. Bạn có thể thiết lập sau.");
            router.push(CLIENT_PATH.CHAT);
        } catch {
            toast.error("Không thể bỏ qua");
        }
    };

    const handleContinue = () => {
        router.push(CLIENT_PATH.CHAT);
    };

    // ─── Email Methods ───
    const handleEmailSendOtp = async () => {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            toast.error("Email không hợp lệ");
            return;
        }
        setEmailLoading(true);
        try {
            await authService.mfaEmailSendOtp(email);
            setEmailOtpSent(true);
            toast.success("Đã gửi mã OTP đến email");
        } catch {
            toast.error("Gửi OTP thất bại");
        } finally {
            setEmailLoading(false);
        }
    };

    const handleEmailVerify = async () => {
        setEmailLoading(true);
        try {
            await authService.mfaEmailVerify(emailOtp);
            toast.success("Xác thực email thành công!");
            await fetchStatus();
            setEmailExpanded(false);
        } catch {
            toast.error("OTP không hợp lệ");
        } finally {
            setEmailLoading(false);
        }
    };

    // ─── TOTP Methods ───
    const handleTotpGenerate = async () => {
        setTotpLoading(true);
        try {
            const res = await authService.mfaTotpGenerate();
            const data = res.data || res;
            setTotpSecret(data.secret);
            setTotpUri(data.otpauthUrl);
            setTotpGenerated(true);
        } catch {
            toast.error("Tạo TOTP thất bại");
        } finally {
            setTotpLoading(false);
        }
    };

    const handleTotpVerify = async () => {
        setTotpLoading(true);
        try {
            await authService.mfaTotpVerify(totpToken);
            toast.success("Xác thực TOTP thành công!");
            await fetchStatus();
            setTotpExpanded(false);
        } catch {
            toast.error("Mã xác thực không hợp lệ");
        } finally {
            setTotpLoading(false);
        }
    };

    // ─── RSA Methods ───
    const handleRsaGenerate = async () => {
        setRsaLoading(true);
        try {
            const res = await authService.mfaRsaGenerate();
            const data = res.data || res;
            // Download the private key as .pem file
            const blob = new Blob([data.privateKeyPem], { type: "application/x-pem-file" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "socialchat_private_key.pem";
            a.click();
            URL.revokeObjectURL(url);
            toast.success("Đã tải file khóa bảo mật. Hãy giữ an toàn!");
            await fetchStatus();
            setRsaExpanded(false);
        } catch {
            toast.error("Tạo RSA thất bại");
        } finally {
            setRsaLoading(false);
        }
    };

    const allCompleted = status?.mfaEmailVerified && status?.mfaTotpEnabled && status?.mfaRsaEnabled;
    const completedCount = [status?.mfaEmailVerified, status?.mfaTotpEnabled, status?.mfaRsaEnabled].filter(Boolean).length;

    const inputSx = {
        "& .MuiOutlinedInput-root": {
            bgcolor: "#f9fafb",
            borderRadius: "10px",
            "& fieldset": { borderColor: "#d1d5db" },
            "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
        },
        "& .MuiInputBase-input": { py: 1.3, fontSize: "14px" },
    };

    if (loading) {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%", py: 8 }}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
            <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>
                {/* Header */}
                <Box sx={{ px: 4, pt: 3, pb: 1, textAlign: "center" }}>
                    <Box sx={{
                        width: 56, height: 56, borderRadius: "16px", mx: "auto", mb: 2,
                        background: "linear-gradient(135deg, #0068FF 0%, #00A3FF 100%)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                        <ShieldIcon sx={{ color: "white", fontSize: 28 }} />
                    </Box>
                    <Typography sx={{ fontSize: 22, fontWeight: 700, color: "#111827", mb: 0.5 }}>
                        Thiết lập bảo mật
                    </Typography>
                    <Typography sx={{ fontSize: 13, color: "#6b7280", mb: 1 }}>
                        Bảo vệ tài khoản với {3 - completedCount} phương thức còn lại
                    </Typography>
                    <Box sx={{ display: "flex", justifyContent: "center", gap: 0.5, mb: 1 }}>
                        {[0, 1, 2].map((i) => (
                            <Box key={i} sx={{
                                width: 40, height: 4, borderRadius: 2,
                                bgcolor: i < completedCount ? "#10b981" : "#e5e7eb",
                                transition: "all 0.3s",
                            }} />
                        ))}
                    </Box>
                </Box>

                {/* Methods */}
                <Box sx={{ flex: 1, px: 3, py: 1, overflowY: "auto" }}>
                    <Stack spacing={1.5}>
                        {/* ═══ Method 1: Email ═══ */}
                        <Box sx={{
                            border: "1px solid", borderColor: status?.mfaEmailVerified ? "#10b981" : emailExpanded ? "#0068FF" : "#e5e7eb",
                            borderRadius: "14px", overflow: "hidden", transition: "all 0.2s",
                            bgcolor: status?.mfaEmailVerified ? "#f0fdf4" : "white",
                        }}>
                            <Box
                                onClick={() => !status?.mfaEmailVerified && setEmailExpanded(!emailExpanded)}
                                sx={{
                                    display: "flex", alignItems: "center", px: 2.5, py: 2,
                                    cursor: status?.mfaEmailVerified ? "default" : "pointer",
                                    "&:hover": { bgcolor: status?.mfaEmailVerified ? "transparent" : "#f9fafb" },
                                }}
                            >
                                <Box sx={{
                                    width: 40, height: 40, borderRadius: "10px", mr: 2,
                                    bgcolor: status?.mfaEmailVerified ? "#dcfce7" : "#eff6ff",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                }}>
                                    <EmailIcon sx={{ fontSize: 20, color: status?.mfaEmailVerified ? "#10b981" : "#0068FF" }} />
                                </Box>
                                <Box sx={{ flex: 1 }}>
                                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                                        Xác thực Email
                                    </Typography>
                                    <Typography sx={{ fontSize: 12, color: "#6b7280" }}>
                                        Nhận mã OTP qua email
                                    </Typography>
                                </Box>
                                {status?.mfaEmailVerified ? (
                                    <Chip label="Hoàn thành" size="small" sx={{ bgcolor: "#dcfce7", color: "#10b981", fontWeight: 600, fontSize: 11 }} icon={<CheckIcon sx={{ fontSize: 14, color: "#10b981 !important" }} />} />
                                ) : (
                                    <ArrowIcon sx={{ fontSize: 18, color: "#9ca3af", transform: emailExpanded ? "rotate(90deg)" : "none", transition: "0.2s" }} />
                                )}
                            </Box>
                            <Collapse in={emailExpanded && !status?.mfaEmailVerified}>
                                <Box sx={{ px: 2.5, pb: 2.5 }}>
                                    {!emailOtpSent ? (
                                        <Stack spacing={1.5}>
                                            <TextField placeholder="Nhập email của bạn" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth size="small" sx={inputSx} />
                                            <Button onClick={handleEmailSendOtp} disabled={emailLoading} variant="contained" size="small"
                                                sx={{ textTransform: "none", borderRadius: "8px", bgcolor: "#0068FF", fontSize: 13, py: 1 }}>
                                                {emailLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Gửi mã OTP"}
                                            </Button>
                                        </Stack>
                                    ) : (
                                        <Stack spacing={1.5}>
                                            <Typography sx={{ fontSize: 12, color: "#6b7280" }}>Mã OTP đã gửi đến {email}</Typography>
                                            <TextField placeholder="Nhập mã OTP 6 số" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} fullWidth size="small" sx={inputSx} />
                                            <Button onClick={handleEmailVerify} disabled={emailLoading || !emailOtp} variant="contained" size="small"
                                                sx={{ textTransform: "none", borderRadius: "8px", bgcolor: "#0068FF", fontSize: 13, py: 1 }}>
                                                {emailLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Xác nhận"}
                                            </Button>
                                        </Stack>
                                    )}
                                </Box>
                            </Collapse>
                        </Box>

                        {/* ═══ Method 2: TOTP ═══ */}
                        <Box sx={{
                            border: "1px solid", borderColor: status?.mfaTotpEnabled ? "#10b981" : totpExpanded ? "#0068FF" : "#e5e7eb",
                            borderRadius: "14px", overflow: "hidden", transition: "all 0.2s",
                            bgcolor: status?.mfaTotpEnabled ? "#f0fdf4" : "white",
                        }}>
                            <Box
                                onClick={() => !status?.mfaTotpEnabled && setTotpExpanded(!totpExpanded)}
                                sx={{
                                    display: "flex", alignItems: "center", px: 2.5, py: 2,
                                    cursor: status?.mfaTotpEnabled ? "default" : "pointer",
                                    "&:hover": { bgcolor: status?.mfaTotpEnabled ? "transparent" : "#f9fafb" },
                                }}
                            >
                                <Box sx={{
                                    width: 40, height: 40, borderRadius: "10px", mr: 2,
                                    bgcolor: status?.mfaTotpEnabled ? "#dcfce7" : "#fef3c7",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                }}>
                                    <PhoneIcon sx={{ fontSize: 20, color: status?.mfaTotpEnabled ? "#10b981" : "#f59e0b" }} />
                                </Box>
                                <Box sx={{ flex: 1 }}>
                                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                                        Authenticator (2FA)
                                    </Typography>
                                    <Typography sx={{ fontSize: 12, color: "#6b7280" }}>
                                        Microsoft/Google Authenticator
                                    </Typography>
                                </Box>
                                {status?.mfaTotpEnabled ? (
                                    <Chip label="Hoàn thành" size="small" sx={{ bgcolor: "#dcfce7", color: "#10b981", fontWeight: 600, fontSize: 11 }} icon={<CheckIcon sx={{ fontSize: 14, color: "#10b981 !important" }} />} />
                                ) : (
                                    <ArrowIcon sx={{ fontSize: 18, color: "#9ca3af", transform: totpExpanded ? "rotate(90deg)" : "none", transition: "0.2s" }} />
                                )}
                            </Box>
                            <Collapse in={totpExpanded && !status?.mfaTotpEnabled}>
                                <Box sx={{ px: 2.5, pb: 2.5 }}>
                                    {!totpGenerated ? (
                                        <Button onClick={handleTotpGenerate} disabled={totpLoading} variant="contained" size="small" fullWidth
                                            sx={{ textTransform: "none", borderRadius: "8px", bgcolor: "#f59e0b", "&:hover": { bgcolor: "#d97706" }, fontSize: 13, py: 1 }}>
                                            {totpLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Tạo mã Authenticator"}
                                        </Button>
                                    ) : (
                                        <Stack spacing={1.5}>
                                            <Box sx={{ bgcolor: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px", p: 2 }}>
                                                <Typography sx={{ fontSize: 11, color: "#92400e", fontWeight: 600, mb: 1 }}>Secret Key (nhập thủ công):</Typography>
                                                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                                    <Typography sx={{ fontSize: 13, fontFamily: "monospace", fontWeight: 600, color: "#111827", wordBreak: "break-all" }}>
                                                        {totpSecret}
                                                    </Typography>
                                                    <IconButton size="small" onClick={() => { navigator.clipboard.writeText(totpSecret); toast.success("Đã sao chép"); }}>
                                                        <CopyIcon sx={{ fontSize: 16 }} />
                                                    </IconButton>
                                                </Box>
                                            </Box>
                                            <Typography sx={{ fontSize: 12, color: "#6b7280" }}>
                                                Mở Microsoft Authenticator → Thêm tài khoản → Nhập secret key ở trên → Nhập mã 6 số
                                            </Typography>
                                            <TextField placeholder="Nhập mã 6 số từ Authenticator" value={totpToken} onChange={(e) => setTotpToken(e.target.value)} fullWidth size="small" sx={inputSx} />
                                            <Button onClick={handleTotpVerify} disabled={totpLoading || !totpToken} variant="contained" size="small"
                                                sx={{ textTransform: "none", borderRadius: "8px", bgcolor: "#f59e0b", "&:hover": { bgcolor: "#d97706" }, fontSize: 13, py: 1 }}>
                                                {totpLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : "Xác nhận mã"}
                                            </Button>
                                        </Stack>
                                    )}
                                </Box>
                            </Collapse>
                        </Box>

                        {/* ═══ Method 3: RSA ═══ */}
                        <Box sx={{
                            border: "1px solid", borderColor: status?.mfaRsaEnabled ? "#10b981" : rsaExpanded ? "#0068FF" : "#e5e7eb",
                            borderRadius: "14px", overflow: "hidden", transition: "all 0.2s",
                            bgcolor: status?.mfaRsaEnabled ? "#f0fdf4" : "white",
                        }}>
                            <Box
                                onClick={() => !status?.mfaRsaEnabled && setRsaExpanded(!rsaExpanded)}
                                sx={{
                                    display: "flex", alignItems: "center", px: 2.5, py: 2,
                                    cursor: status?.mfaRsaEnabled ? "default" : "pointer",
                                    "&:hover": { bgcolor: status?.mfaRsaEnabled ? "transparent" : "#f9fafb" },
                                }}
                            >
                                <Box sx={{
                                    width: 40, height: 40, borderRadius: "10px", mr: 2,
                                    bgcolor: status?.mfaRsaEnabled ? "#dcfce7" : "#fce7f3",
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                }}>
                                    <KeyIcon sx={{ fontSize: 20, color: status?.mfaRsaEnabled ? "#10b981" : "#ec4899" }} />
                                </Box>
                                <Box sx={{ flex: 1 }}>
                                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>
                                        Khóa bảo mật RSA
                                    </Typography>
                                    <Typography sx={{ fontSize: 12, color: "#6b7280" }}>
                                        Tải file .pem để đăng nhập
                                    </Typography>
                                </Box>
                                {status?.mfaRsaEnabled ? (
                                    <Chip label="Hoàn thành" size="small" sx={{ bgcolor: "#dcfce7", color: "#10b981", fontWeight: 600, fontSize: 11 }} icon={<CheckIcon sx={{ fontSize: 14, color: "#10b981 !important" }} />} />
                                ) : (
                                    <ArrowIcon sx={{ fontSize: 18, color: "#9ca3af", transform: rsaExpanded ? "rotate(90deg)" : "none", transition: "0.2s" }} />
                                )}
                            </Box>
                            <Collapse in={rsaExpanded && !status?.mfaRsaEnabled}>
                                <Box sx={{ px: 2.5, pb: 2.5 }}>
                                    <Box sx={{ bgcolor: "#fdf2f8", border: "1px solid #fbcfe8", borderRadius: "10px", p: 2, mb: 1.5 }}>
                                        <Typography sx={{ fontSize: 12, color: "#9d174d", lineHeight: 1.6 }}>
                                            Hệ thống sẽ tạo cặp khóa RSA. File <strong>.pem</strong> sẽ được tải về máy.
                                            <br />Giữ file này an toàn — bạn cần nó khi đăng nhập.
                                        </Typography>
                                    </Box>
                                    <Button onClick={handleRsaGenerate} disabled={rsaLoading} variant="contained" size="small" fullWidth
                                        startIcon={rsaLoading ? <CircularProgress size={16} sx={{ color: "white" }} /> : <DownloadIcon sx={{ fontSize: 16 }} />}
                                        sx={{ textTransform: "none", borderRadius: "8px", bgcolor: "#ec4899", "&:hover": { bgcolor: "#db2777" }, fontSize: 13, py: 1 }}>
                                        {rsaLoading ? "Đang tạo..." : "Tạo & Tải khóa bảo mật"}
                                    </Button>
                                </Box>
                            </Collapse>
                        </Box>
                    </Stack>
                </Box>

                {/* Footer Action */}
                <Box sx={{ px: 3, py: 2, borderTop: "1px solid #f3f4f6" }}>
                    {allCompleted ? (
                        <Button onClick={handleContinue} variant="contained" fullWidth
                            sx={{
                                py: 1.25, fontSize: 14, fontWeight: 600, textTransform: "none", borderRadius: "10px",
                                bgcolor: "#10b981", "&:hover": { bgcolor: "#059669" },
                            }}>
                            Hoàn tất — Bắt đầu sử dụng
                        </Button>
                    ) : (
                        <Stack spacing={1}>
                            {completedCount > 0 && (
                                <Button onClick={handleContinue} variant="contained" fullWidth
                                    sx={{
                                        py: 1.25, fontSize: 14, fontWeight: 600, textTransform: "none", borderRadius: "10px",
                                        bgcolor: "#0068ff", "&:hover": { bgcolor: "#0052cc" },
                                    }}>
                                    Tiếp tục sử dụng
                                </Button>
                            )}
                            {status?.canSkip && (
                                <Button onClick={handleSkip} variant="text" fullWidth
                                    startIcon={<SkipIcon sx={{ fontSize: 16 }} />}
                                    sx={{
                                        py: 1, fontSize: 13, fontWeight: 500, textTransform: "none", color: "#9ca3af",
                                        "&:hover": { bgcolor: "#f9fafb", color: "#6b7280" },
                                    }}>
                                    Bỏ qua ({5 - (status?.skipVerifyCount || 0)} lượt còn lại)
                                </Button>
                            )}
                            {!status?.canSkip && completedCount === 0 && (
                                <Typography sx={{ textAlign: "center", fontSize: 12, color: "#ef4444", fontWeight: 500 }}>
                                    Bạn đã hết lượt bỏ qua. Vui lòng thiết lập ít nhất 1 phương thức.
                                </Typography>
                            )}
                        </Stack>
                    )}
                </Box>
            </Box>
        </Box>
    );
}
