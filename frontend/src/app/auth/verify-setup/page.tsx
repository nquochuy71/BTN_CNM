"use client";
import React, { useState, useEffect, useCallback } from "react";
import {
    Box,
    Typography,
    Button,
    Stack,
    TextField,
    CircularProgress,
    IconButton,
    Collapse,
} from "@mui/material";
import {
    ContentCopy as CopyIcon,
    Download as DownloadIcon,
    Check as CheckIcon,
    ChevronRight as ChevronIcon,
    LockOutlined as LockIcon,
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

    const [emailExpanded, setEmailExpanded] = useState(false);
    const [email, setEmail] = useState("");
    const [emailOtp, setEmailOtp] = useState("");
    const [emailOtpSent, setEmailOtpSent] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);

    const [totpExpanded, setTotpExpanded] = useState(false);
    const [totpSecret, setTotpSecret] = useState("");
    const [totpToken, setTotpToken] = useState("");
    const [totpGenerated, setTotpGenerated] = useState(false);
    const [totpLoading, setTotpLoading] = useState(false);

    const [rsaExpanded, setRsaExpanded] = useState(false);
    const [rsaLoading, setRsaLoading] = useState(false);

    const fetchStatus = useCallback(async () => {
        try {
            const res = await authService.getMfaStatus();
            const data = res.data || res;
            setStatus(data);
        } catch {
            toast.error("Khong the tai trang thai xac thuc");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchStatus(); }, [fetchStatus]);

    const hasInProgressMethod = () => {
        if (emailExpanded && !status?.mfaEmailVerified) return "email";
        if (totpExpanded && !status?.mfaTotpEnabled) return "totp";
        if (rsaExpanded && !status?.mfaRsaEnabled) return "rsa";
        return null;
    };

    const canExpandMethod = (method: string) => {
        const inProgress = hasInProgressMethod();
        return !inProgress || inProgress === method;
    };

    const handleToggle = (method: string) => {
        if (!canExpandMethod(method)) {
            toast.warning("Vui long hoan thanh phuong thuc dang thiet lap truoc");
            return;
        }
        if (method === "email") setEmailExpanded(!emailExpanded);
        if (method === "totp") setTotpExpanded(!totpExpanded);
        if (method === "rsa") setRsaExpanded(!rsaExpanded);
    };

    const handleSkip = async () => {
        try {
            await authService.skipMfaVerification();
            toast.info("Da bo qua. Ban co the thiet lap sau trong Cai dat.");
            router.push(CLIENT_PATH.CHAT);
        } catch { toast.error("Khong the bo qua"); }
    };

    const handleContinue = () => { router.push(CLIENT_PATH.CHAT); };

    const handleEmailSendOtp = async () => {
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast.error("Email khong hop le"); return; }
        setEmailLoading(true);
        try {
            await authService.mfaEmailSendOtp(email);
            setEmailOtpSent(true);
            toast.success("Da gui ma OTP");
        } catch { toast.error("Gui OTP that bai"); }
        finally { setEmailLoading(false); }
    };

    const handleEmailVerify = async () => {
        setEmailLoading(true);
        try {
            await authService.mfaEmailVerify(emailOtp);
            toast.success("Xac thuc email thanh cong!");
            await fetchStatus();
            setEmailExpanded(false);
        } catch { toast.error("OTP khong hop le"); }
        finally { setEmailLoading(false); }
    };

    const handleTotpGenerate = async () => {
        setTotpLoading(true);
        try {
            const res = await authService.mfaTotpGenerate();
            const data = res.data || res;
            setTotpSecret(data.secret);
            setTotpGenerated(true);
        } catch { toast.error("Tao TOTP that bai"); }
        finally { setTotpLoading(false); }
    };

    const handleTotpVerify = async () => {
        setTotpLoading(true);
        try {
            await authService.mfaTotpVerify(totpToken);
            toast.success("Xac thuc TOTP thanh cong!");
            await fetchStatus();
            setTotpExpanded(false);
        } catch { toast.error("Ma xac thuc khong hop le"); }
        finally { setTotpLoading(false); }
    };

    const handleRsaGenerate = async () => {
        setRsaLoading(true);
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
            toast.success("Da tai file khoa bao mat!");
            await fetchStatus();
            setRsaExpanded(false);
        } catch { toast.error("Tao RSA that bai"); }
        finally { setRsaLoading(false); }
    };

    const completedCount = [status?.mfaEmailVerified, status?.mfaTotpEnabled, status?.mfaRsaEnabled].filter(Boolean).length;

    if (loading) {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100%", py: 10 }}>
                <CircularProgress sx={{ color: "#6b7280" }} />
            </Box>
        );
    }

    const methodCard = (
        method: string,
        title: string,
        desc: string,
        completed: boolean,
        expanded: boolean,
        content: React.ReactNode,
    ) => (
        <Box sx={{
            border: "1px solid",
            borderColor: completed ? "#d1d5db" : expanded ? "#9ca3af" : "#e5e7eb",
            borderRadius: "12px",
            bgcolor: completed ? "#fafafa" : "white",
            transition: "all 0.2s",
            overflow: "hidden",
        }}>
            <Box
                onClick={() => !completed && handleToggle(method)}
                sx={{
                    display: "flex", alignItems: "center", px: 3, py: 2.5,
                    cursor: completed ? "default" : "pointer",
                    "&:hover": { bgcolor: completed ? "transparent" : "#fafafa" },
                }}
            >
                <Box sx={{
                    width: 44, height: 44, borderRadius: "50%", mr: 2.5,
                    bgcolor: completed ? "#e5e7eb" : "#f3f4f6",
                    border: completed ? "2px solid #9ca3af" : "2px solid #d1d5db",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0,
                }}>
                    {completed ? (
                        <CheckIcon sx={{ fontSize: 22, color: "#6b7280" }} />
                    ) : (
                        <Typography sx={{ fontSize: 18, fontWeight: 700, color: "#6b7280" }}>
                            {method === "email" ? "1" : method === "totp" ? "2" : "3"}
                        </Typography>
                    )}
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 16, fontWeight: 600, color: completed ? "#9ca3af" : "#111827", mb: 0.25 }}>
                        {title}
                    </Typography>
                    <Typography sx={{ fontSize: 13, color: completed ? "#b0b7c3" : "#6b7280" }}>
                        {completed ? "Da thiet lap" : desc}
                    </Typography>
                </Box>
                {!completed && (
                    <ChevronIcon sx={{
                        fontSize: 22, color: "#9ca3af", flexShrink: 0,
                        transform: expanded ? "rotate(90deg)" : "none",
                        transition: "0.2s",
                    }} />
                )}
            </Box>
            <Collapse in={expanded && !completed}>
                <Box sx={{ px: 3, pb: 3, borderTop: "1px solid #f3f4f6", pt: 2 }}>
                    {content}
                </Box>
            </Collapse>
        </Box>
    );

    const inputSx = {
        "& .MuiOutlinedInput-root": {
            bgcolor: "#f9fafb", borderRadius: "8px",
            "& fieldset": { borderColor: "#d1d5db" },
            "&.Mui-focused fieldset": { borderColor: "#374151", borderWidth: "1.5px" },
        },
        "& .MuiInputBase-input": { py: 1.5, fontSize: "15px" },
    };

    const btnSx = {
        textTransform: "none" as const, borderRadius: "8px", py: 1.25,
        fontSize: 14, fontWeight: 600,
        bgcolor: "#111827", color: "white",
        "&:hover": { bgcolor: "#374151" },
    };

    return (
        <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
            <Box sx={{ width: "100%", maxWidth: 480, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>

                <Box sx={{ px: 4, pt: 5, pb: 3, textAlign: "center" }}>
                    <Box sx={{
                        width: 64, height: 64, borderRadius: "50%", mx: "auto", mb: 3,
                        bgcolor: "#f3f4f6", border: "2px solid #e5e7eb",
                        display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                        <LockIcon sx={{ color: "#6b7280", fontSize: 30 }} />
                    </Box>
                    <Typography sx={{ fontSize: 28, fontWeight: 700, color: "#111827", mb: 1, letterSpacing: "-0.02em" }}>
                        Thiet lap bao mat
                    </Typography>
                    <Typography sx={{ fontSize: 15, color: "#6b7280", lineHeight: 1.5 }}>
                        Bao ve tai khoan cua ban voi xac thuc da yeu to
                    </Typography>
                    <Box sx={{ display: "flex", justifyContent: "center", gap: 1, mt: 2.5 }}>
                        {[0, 1, 2].map((i) => (
                            <Box key={i} sx={{
                                width: 48, height: 4, borderRadius: 2,
                                bgcolor: i < completedCount ? "#6b7280" : "#e5e7eb",
                                transition: "all 0.3s",
                            }} />
                        ))}
                    </Box>
                    <Typography sx={{ fontSize: 13, color: "#9ca3af", mt: 1 }}>
                        {completedCount}/3 phuong thuc da thiet lap
                    </Typography>
                </Box>

                <Box sx={{ flex: 1, px: 3, py: 1 }}>
                    <Stack spacing={1.5}>
                        {methodCard("email", "Xac thuc qua Email", "Nhan ma OTP gui qua email cua ban", !!status?.mfaEmailVerified, emailExpanded, (
                            <>
                                {!emailOtpSent ? (
                                    <Stack spacing={2}>
                                        <Typography sx={{ fontSize: 14, color: "#374151" }}>
                                            Nhap email ban muon su dung de nhan ma xac thuc
                                        </Typography>
                                        <TextField placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth size="small" sx={inputSx} />
                                        <Button onClick={handleEmailSendOtp} disabled={emailLoading} variant="contained" fullWidth sx={btnSx}>
                                            {emailLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Gui ma xac thuc"}
                                        </Button>
                                    </Stack>
                                ) : (
                                    <Stack spacing={2}>
                                        <Typography sx={{ fontSize: 14, color: "#374151" }}>
                                            Ma OTP da gui den <strong>{email}</strong>
                                        </Typography>
                                        <TextField placeholder="Nhap ma 6 so" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} fullWidth size="small" sx={inputSx}
                                            inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "18px", fontWeight: 600 } }} />
                                        <Button onClick={handleEmailVerify} disabled={emailLoading || emailOtp.length < 6} variant="contained" fullWidth sx={btnSx}>
                                            {emailLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xac nhan"}
                                        </Button>
                                    </Stack>
                                )}
                            </>
                        ))}

                        {methodCard("totp", "Authenticator (2FA)", "Dung Microsoft/Google Authenticator", !!status?.mfaTotpEnabled, totpExpanded, (
                            <>
                                {!totpGenerated ? (
                                    <Stack spacing={2}>
                                        <Typography sx={{ fontSize: 14, color: "#374151" }}>
                                            Tao khoa bi mat de them vao ung dung Authenticator
                                        </Typography>
                                        <Button onClick={handleTotpGenerate} disabled={totpLoading} variant="contained" fullWidth sx={btnSx}>
                                            {totpLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Tao khoa bi mat"}
                                        </Button>
                                    </Stack>
                                ) : (
                                    <Stack spacing={2}>
                                        <Box sx={{ bgcolor: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "8px", p: 2 }}>
                                            <Typography sx={{ fontSize: 12, color: "#6b7280", fontWeight: 600, mb: 1, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                                                Secret Key
                                            </Typography>
                                            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                                <Typography sx={{ fontSize: 14, fontFamily: "monospace", fontWeight: 600, color: "#111827", wordBreak: "break-all", flex: 1 }}>
                                                    {totpSecret}
                                                </Typography>
                                                <IconButton size="small" onClick={() => { navigator.clipboard.writeText(totpSecret); toast.success("Da sao chep"); }}
                                                    sx={{ bgcolor: "#e5e7eb", "&:hover": { bgcolor: "#d1d5db" } }}>
                                                    <CopyIcon sx={{ fontSize: 16, color: "#374151" }} />
                                                </IconButton>
                                            </Box>
                                        </Box>
                                        <Typography sx={{ fontSize: 13, color: "#6b7280", lineHeight: 1.5 }}>
                                            {"Mo ung dung Authenticator -> Them tai khoan -> Nhap key -> Nhap ma 6 so ben duoi"}
                                        </Typography>
                                        <TextField placeholder="Nhap ma 6 so" value={totpToken} onChange={(e) => setTotpToken(e.target.value)} fullWidth size="small" sx={inputSx}
                                            inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "18px", fontWeight: 600 } }} />
                                        <Button onClick={handleTotpVerify} disabled={totpLoading || totpToken.length < 6} variant="contained" fullWidth sx={btnSx}>
                                            {totpLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xac nhan ma"}
                                        </Button>
                                    </Stack>
                                )}
                            </>
                        ))}

                        {methodCard("rsa", "Khoa bao mat RSA", "Tai file .pem de xac thuc khi dang nhap", !!status?.mfaRsaEnabled, rsaExpanded, (
                            <Stack spacing={2}>
                                <Box sx={{ bgcolor: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: "8px", p: 2 }}>
                                    <Typography sx={{ fontSize: 14, color: "#374151", lineHeight: 1.6 }}>
                                        {"He thong se tao cap khoa RSA 2048-bit. File "}<strong>.pem</strong>{" (khoa rieng tu) se duoc tai ve may ban."}
                                    </Typography>
                                    <Typography sx={{ fontSize: 13, color: "#ef4444", fontWeight: 500, mt: 1 }}>
                                        Luu y: File nay chi duoc tao mot lan. Hay giu no o noi an toan.
                                    </Typography>
                                </Box>
                                <Button onClick={handleRsaGenerate} disabled={rsaLoading} variant="contained" fullWidth
                                    startIcon={rsaLoading ? <CircularProgress size={18} sx={{ color: "white" }} /> : <DownloadIcon sx={{ fontSize: 18 }} />}
                                    sx={btnSx}>
                                    {rsaLoading ? "Dang tao khoa..." : "Tao & Tai khoa bao mat"}
                                </Button>
                            </Stack>
                        ))}
                    </Stack>
                </Box>

                <Box sx={{ px: 3, py: 3, borderTop: "1px solid #f3f4f6" }}>
                    <Stack spacing={1.5}>
                        {completedCount > 0 && (
                            <Button onClick={handleContinue} variant="contained" fullWidth
                                sx={{
                                    py: 1.5, fontSize: 15, fontWeight: 600, textTransform: "none", borderRadius: "10px",
                                    bgcolor: completedCount === 3 ? "#111827" : "#374151",
                                    "&:hover": { bgcolor: completedCount === 3 ? "#000" : "#1f2937" },
                                }}>
                                {completedCount === 3 ? "Hoan tat" : "Tiep tuc su dung"}
                            </Button>
                        )}
                        {status?.canSkip && (
                            <Button onClick={handleSkip} variant="text" fullWidth
                                sx={{
                                    py: 1, fontSize: 14, fontWeight: 500, textTransform: "none",
                                    color: "#9ca3af", "&:hover": { bgcolor: "#f9fafb", color: "#6b7280" },
                                }}>
                                Bo qua ({5 - (status?.skipVerifyCount || 0)} luot con lai)
                            </Button>
                        )}
                        {!status?.canSkip && completedCount === 0 && (
                            <Typography sx={{ textAlign: "center", fontSize: 13, color: "#ef4444", fontWeight: 500 }}>
                                Ban da het luot bo qua. Vui long thiet lap it nhat 1 phuong thuc.
                            </Typography>
                        )}
                    </Stack>
                </Box>
            </Box>
        </Box>
    );
}
