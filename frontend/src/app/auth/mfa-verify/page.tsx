"use client";
import React, { useState, useEffect, Suspense } from "react";
import {
    Box,
    Typography,
    Button,
    Stack,
    TextField,
    CircularProgress,
    IconButton,
} from "@mui/material";
import {
    LockOutlined as LockIcon,
    ArrowBack as BackIcon,
    EmailOutlined as EmailIcon,
    VpnKeyOutlined as TotpIcon,
    SecurityOutlined as RsaIcon,
    ChevronRight as ChevronIcon,
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";
import forge from "node-forge";
type MfaMethod = "email" | "totp" | "rsa";

export default function MfaVerifyPage() {
    return (
        <Suspense fallback={
            <Box sx={{ width: "100%", flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CircularProgress />
            </Box>
        }>
            <MfaVerifyContent />
        </Suspense>
    );
}

function MfaVerifyContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setUser, setAccessToken, setSessionId, setLoginNonce } = useAuthStore();

    const [tempToken, setTempToken] = useState("");
    const [methods, setMethods] = useState<MfaMethod[]>([]);
    const [activeMethod, setActiveMethod] = useState<MfaMethod | null>(null);
    const [loading, setLoading] = useState(false);
    const [ready, setReady] = useState(false);

    // Email state
    const [emailSent, setEmailSent] = useState(false);
    const [maskedEmail, setMaskedEmail] = useState("");
    const [emailOtp, setEmailOtp] = useState("");

    // TOTP state
    const [totpToken, setTotpToken] = useState("");

    // RSA state
    const [rsaFile, setRsaFile] = useState<File | null>(null);
    const [challenge] = useState(() => `mfa-${Date.now()}-${Math.random().toString(36).slice(2)}`);

    // Support
    const [showSupport, setShowSupport] = useState(false);
    const [supportReason, setSupportReason] = useState("");
    const [supportEmail, setSupportEmail] = useState("");
    const [supportLoading, setSupportLoading] = useState(false);

    // Read search params via useEffect to avoid SSR/hydration timing issues
    useEffect(() => {
        const token = searchParams.get("token") || "";
        const m = (searchParams.get("methods") || "").split(",").filter(Boolean) as MfaMethod[];
        if (!token || m.length === 0) {
            router.replace(CLIENT_PATH.LOGIN);
            return;
        }
        setTempToken(token);
        setMethods(m);

        // Tự động gợi ý phương thức cũ nếu có
        const lastMethod = localStorage.getItem("lastMfaMethod") as MfaMethod;
        if (lastMethod && m.includes(lastMethod)) {
            setActiveMethod(lastMethod);
        } else if (m.length === 1) {
            setActiveMethod(m[0]);
        } else {
            setActiveMethod(null);
        }
        
        setReady(true);
    }, [searchParams, router]);

    const handleLoginSuccess = async (data: { sessionId: string; access_token: string; payload: { username: string; _id: string; fullname: string; role: string; gender: string; email: string; avatar: string } }) => {
        await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: data.sessionId, accessToken: data.access_token }),
        });
        setAccessToken(data.access_token);
        setSessionId(data.sessionId);
        setLoginNonce((data as any).loginNonce || null);
        setUser({
            id: data.payload?._id,
            username: data.payload?.username,
            fullName: data.payload?.fullname,
            role: data.payload?.role,
            gender: data.payload?.gender,
            email: data.payload?.email,
            avatar: data.payload?.avatar,
        });
        if (activeMethod) {
            localStorage.setItem("lastMfaMethod", activeMethod);
        }
        toast.success("Xác thực thành công!");
        router.push(CLIENT_PATH.HOME);
    };

    // Email
    const handleEmailSend = async () => {
        setLoading(true);
        try {
            const res = await authService.mfaChallengeEmailSend(tempToken);
            const data = res.data || res;
            setMaskedEmail(data.maskedEmail || "***");
            setEmailSent(true);
            toast.success("Đã gửi mã OTP");
        } catch { toast.error("Gửi OTP thất bại. Vui lòng thử lại."); }
        finally { setLoading(false); }
    };

    const handleEmailVerify = async () => {
        setLoading(true);
        try {
            const res = await authService.mfaChallengeEmailVerify(tempToken, emailOtp);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("OTP không hợp lệ hoặc đã hết hạn"); }
        finally { setLoading(false); }
    };

    // TOTP
    const handleTotpVerify = async () => {
        setLoading(true);
        try {
            const res = await authService.mfaChallengeTotp(tempToken, totpToken);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("Mã xác thực không hợp lệ"); }
        finally { setLoading(false); }
    };

    // RSA
    const handleRsaVerify = async () => {
        if (!rsaFile) { toast.error("Vui lòng chọn file .pem"); return; }
        setLoading(true);
        try {
            const pemContent = await rsaFile.text();
            const privateKey = forge.pki.privateKeyFromPem(pemContent);
            const md = forge.md.sha256.create();
            md.update(challenge, "utf8");
            const signature = forge.util.encode64(privateKey.sign(md));

            const res = await authService.mfaChallengeRsa(tempToken, signature, challenge);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("Xác thực RSA thất bại. Kiểm tra lại file .pem"); }
        finally { setLoading(false); }
    };

    // Support
    const handleSupportSubmit = async () => {
        if (!supportReason.trim() || !supportEmail.trim()) { toast.error("Vui lòng điền đầy đủ thông tin"); return; }
        setSupportLoading(true);
        try {
            await authService.mfaSupportRequest(tempToken, supportReason, supportEmail);
            toast.success("Yêu cầu hỗ trợ đã được gửi!");
            setShowSupport(false);
        } catch { toast.error("Gửi yêu cầu thất bại"); }
        finally { setSupportLoading(false); }
    };

    const otherMethods = methods.filter((m) => m !== activeMethod);

    const methodLabel: Record<MfaMethod, string> = {
        email: "Xác thực qua Email",
        totp: "Authenticator (2FA)",
        rsa: "Khóa bảo mật RSA",
    };

    const methodDesc: Record<MfaMethod, string> = {
        email: "Nhận mã OTP gửi qua email của bạn",
        totp: "Dùng Microsoft/Google Authenticator",
        rsa: "Sử dụng file .pem để xác nhận",
    };

    const methodIcon: Record<MfaMethod, React.ReactNode> = {
        email: <EmailIcon sx={{ fontSize: 22, color: "#6b7280" }} />,
        totp: <TotpIcon sx={{ fontSize: 22, color: "#6b7280" }} />,
        rsa: <RsaIcon sx={{ fontSize: 22, color: "#6b7280" }} />,
    };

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

    if (!ready) return null;

    return (
        <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
            <Box sx={{ width: "100%", maxWidth: 440, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>

                {/* Back button */}
                <Box sx={{ px: 3, pt: 3 }}>
                    <IconButton onClick={() => router.push(CLIENT_PATH.LOGIN)} sx={{ color: "#6b7280" }}>
                        <BackIcon />
                    </IconButton>
                </Box>

                {/* Header */}
                <Box sx={{ px: 4, pt: 2, pb: 3, textAlign: "center" }}>
                    <Box sx={{
                        width: 56, height: 56, borderRadius: "50%", mx: "auto", mb: 2.5,
                        bgcolor: "#f3f4f6", border: "2px solid #e5e7eb",
                        display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                        <LockIcon sx={{ color: "#6b7280", fontSize: 26 }} />
                    </Box>
                    <Typography sx={{ fontSize: 24, fontWeight: 700, color: "#111827", mb: 0.5 }}>
                        Xác thực đăng nhập
                    </Typography>
                    <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
                        Xác thực danh tính để tiếp tục
                    </Typography>
                </Box>

                {/* Content */}
                <Box sx={{ flex: 1, px: 4, py: 2 }}>
                    {showSupport ? (
                        /* Support Form */
                        <Stack spacing={2.5}>
                            <Typography sx={{ fontSize: 18, fontWeight: 600, color: "#111827" }}>
                                Yêu cầu hỗ trợ
                            </Typography>
                            <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
                                Mô tả vấn đề của bạn. Chúng tôi sẽ liên hệ trong 24h.
                            </Typography>
                            <TextField placeholder="Mô tả vấn đề (mất key, không truy cập được...)" value={supportReason}
                                onChange={(e) => setSupportReason(e.target.value)} fullWidth multiline rows={3} size="small" sx={inputSx} />
                            <TextField placeholder="Email liên hệ" value={supportEmail}
                                onChange={(e) => setSupportEmail(e.target.value)} fullWidth size="small" sx={inputSx} />
                            <Stack direction="row" spacing={1.5}>
                                <Button onClick={() => setShowSupport(false)} variant="outlined" fullWidth
                                    sx={{ textTransform: "none", borderRadius: "8px", py: 1.25, fontSize: 14, borderColor: "#d1d5db", color: "#374151" }}>
                                    Quay lại
                                </Button>
                                <Button onClick={handleSupportSubmit} disabled={supportLoading} variant="contained" fullWidth sx={btnSx}>
                                    {supportLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Gửi yêu cầu"}
                                </Button>
                            </Stack>
                        </Stack>
                    ) : !activeMethod ? (
                        /* Method Selection View */
                        <Stack spacing={2}>
                            <Typography sx={{ fontSize: 15, color: "#6b7280", mb: 1, textAlign: "center" }}>
                                Chọn một phương thức để xác nhận danh tính của bạn
                            </Typography>
                            {methods.map((m) => (
                                <Box
                                    key={m}
                                    onClick={() => setActiveMethod(m)}
                                    sx={{
                                        display: "flex", alignItems: "center", px: 2.5, py: 2,
                                        cursor: "pointer", borderRadius: "12px",
                                        border: "1px solid #e5e7eb",
                                        transition: "all 0.2s",
                                        "&:hover": { bgcolor: "#f9fafb", borderColor: "#d1d5db", transform: "translateY(-1px)", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" },
                                    }}
                                >
                                    <Box sx={{
                                        width: 40, height: 40, borderRadius: "50%", mr: 2,
                                        bgcolor: "#f3f4f6", border: "1px solid #e5e7eb",
                                        display: "flex", alignItems: "center", justifyContent: "center",
                                        flexShrink: 0,
                                    }}>
                                        {methodIcon[m]}
                                    </Box>
                                    <Box sx={{ flex: 1 }}>
                                        <Typography sx={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>
                                            {methodLabel[m]}
                                        </Typography>
                                        <Typography sx={{ fontSize: 12, color: "#6b7280" }}>
                                            {methodDesc[m]}
                                        </Typography>
                                    </Box>
                                    <ChevronIcon sx={{ fontSize: 20, color: "#9ca3af" }} />
                                </Box>
                            ))}
                        </Stack>
                    ) : (
                        /* Verification Forms */
                        <Stack spacing={3}>
                            {/* Active method label */}
                            <Box sx={{ textAlign: "center" }}>
                                <Typography sx={{ fontSize: 13, color: "#9ca3af", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                                    Phương thức: {methodLabel[activeMethod]}
                                </Typography>
                            </Box>

                            {/* === EMAIL === */}
                            {activeMethod === "email" && (
                                <>
                                    {!emailSent ? (
                                        <Stack spacing={2}>
                                            <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                                Gửi mã OTP đến email đã đăng ký của bạn
                                            </Typography>
                                            <Button onClick={handleEmailSend} disabled={loading} variant="contained" fullWidth sx={btnSx}>
                                                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Gửi mã OTP"}
                                            </Button>
                                        </Stack>
                                    ) : (
                                        <Stack spacing={2}>
                                            <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                                Mã OTP đã gửi đến <strong>{maskedEmail}</strong>
                                            </Typography>
                                            <TextField placeholder="Nhập mã 6 số" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} fullWidth size="small" sx={inputSx}
                                                inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "20px", fontWeight: 600 } }} />
                                            <Button onClick={handleEmailVerify} disabled={loading || emailOtp.length < 6} variant="contained" fullWidth sx={btnSx}>
                                                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xác nhận"}
                                            </Button>
                                        </Stack>
                                    )}
                                </>
                            )}

                            {/* === TOTP === */}
                            {activeMethod === "totp" && (
                                <Stack spacing={2}>
                                    <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                        Mở ứng dụng Authenticator và nhập mã 6 số
                                    </Typography>
                                    <TextField placeholder="Nhập mã 6 số" value={totpToken} onChange={(e) => setTotpToken(e.target.value)} fullWidth size="small" sx={inputSx}
                                        inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "20px", fontWeight: 600 } }} />
                                    <Button onClick={handleTotpVerify} disabled={loading || totpToken.length < 6} variant="contained" fullWidth sx={btnSx}>
                                        {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xác thực"}
                                    </Button>
                                </Stack>
                            )}

                             {/* === RSA === */}
                            {activeMethod === "rsa" && (
                                <Stack spacing={2}>
                                    <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                        Chọn file <strong>.pem</strong> (khóa riêng tư) của bạn
                                    </Typography>
                                    <Button variant="outlined" component="label" fullWidth
                                        sx={{ textTransform: "none", borderRadius: "8px", py: 1.5, fontSize: 14, fontWeight: 500, borderColor: "#d1d5db", color: "#374151" }}>
                                        {rsaFile ? rsaFile.name : "Chọn file .pem"}
                                        <input type="file" hidden accept=".pem" onChange={(e) => setRsaFile(e.target.files?.[0] || null)} />
                                    </Button>
                                    <Button onClick={handleRsaVerify} disabled={loading || !rsaFile} variant="contained" fullWidth sx={btnSx}>
                                        {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xác thực"}
                                    </Button>
                                </Stack>
                            )}

                            {/* Back to selection if multiple methods exist */}
                            {methods.length > 1 && (
                                <Box sx={{ textAlign: "center", pt: 1 }}>
                                    <Button 
                                        variant="text" 
                                        size="small"
                                        onClick={() => { setActiveMethod(null); setEmailSent(false); setEmailOtp(""); setTotpToken(""); setRsaFile(null); }}
                                        sx={{ textTransform: "none", fontSize: 13, color: "#6b7280", fontWeight: 500, "&:hover": { color: "#111827", bgcolor: "#f3f4f6" } }}
                                        startIcon={<BackIcon sx={{ fontSize: 16 }} />}
                                    >
                                        Sử dụng phương thức khác
                                    </Button>
                                </Box>
                            )}

                            {/* Support link */}
                            <Box sx={{ textAlign: "center", pt: 1 }}>
                                <Button variant="text" size="small" onClick={() => setShowSupport(true)}
                                    sx={{ textTransform: "none", fontSize: 13, color: "#9ca3af", "&:hover": { color: "#ef4444" } }}>
                                    Mất khóa hoặc không thể xác thực? Yêu cầu hỗ trợ
                                </Button>
                            </Box>
                        </Stack>
                    )}
                </Box>

                {/* Footer */}
                <Box sx={{ py: 3, textAlign: "center", borderTop: "1px solid #f3f4f6" }}>
                    <Link href={CLIENT_PATH.LOGIN} style={{ textDecoration: "none" }}>
                        <Typography sx={{ fontSize: 14, color: "#6b7280", "&:hover": { color: "#111827" } }}>
                            Quay lại đăng nhập
                        </Typography>
                    </Link>
                </Box>
            </Box>
        </Box>
    );
}
