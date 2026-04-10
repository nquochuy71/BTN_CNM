"use client";
import React, { useState, useEffect } from "react";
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
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

type MfaMethod = "email" | "totp" | "rsa";

export default function MfaVerifyPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setUser, setAccessToken, setSessionId } = useAuthStore();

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
        setActiveMethod(m[0]);
        setReady(true);
    }, [searchParams, router]);

    const handleLoginSuccess = async (data: any) => {
        await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: data.sessionId, accessToken: data.access_token }),
        });
        setAccessToken(data.access_token);
        setSessionId(data.sessionId);
        setUser({
            id: data.payload?._id,
            username: data.payload?.username,
            fullName: data.payload?.fullname,
            role: data.payload?.role,
            gender: data.payload?.gender,
            email: data.payload?.email,
            avatar: data.payload?.avatar,
        });
        toast.success("Xac thuc thanh cong!");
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
            toast.success("Da gui ma OTP");
        } catch { toast.error("Gui OTP that bai. Vui long thu lai."); }
        finally { setLoading(false); }
    };

    const handleEmailVerify = async () => {
        setLoading(true);
        try {
            const res = await authService.mfaChallengeEmailVerify(tempToken, emailOtp);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("OTP khong hop le hoac da het han"); }
        finally { setLoading(false); }
    };

    // TOTP
    const handleTotpVerify = async () => {
        setLoading(true);
        try {
            const res = await authService.mfaChallengeTotp(tempToken, totpToken);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("Ma xac thuc khong hop le"); }
        finally { setLoading(false); }
    };

    // RSA
    const handleRsaVerify = async () => {
        if (!rsaFile) { toast.error("Vui long chon file .pem"); return; }
        setLoading(true);
        try {
            const pemContent = await rsaFile.text();
            const forge = (await import("node-forge")).default;
            const privateKey = forge.pki.privateKeyFromPem(pemContent);
            const md = forge.md.sha256.create();
            md.update(challenge, "utf8");
            const signature = forge.util.encode64(privateKey.sign(md));

            const res = await authService.mfaChallengeRsa(tempToken, signature, challenge);
            const data = res.data || res;
            await handleLoginSuccess(data);
        } catch { toast.error("Xac thuc RSA that bai. Kiem tra lai file .pem"); }
        finally { setLoading(false); }
    };

    // Support
    const handleSupportSubmit = async () => {
        if (!supportReason.trim() || !supportEmail.trim()) { toast.error("Vui long dien day du thong tin"); return; }
        setSupportLoading(true);
        try {
            await authService.mfaSupportRequest(tempToken, supportReason, supportEmail);
            toast.success("Yeu cau ho tro da duoc gui!");
            setShowSupport(false);
        } catch { toast.error("Gui yeu cau that bai"); }
        finally { setSupportLoading(false); }
    };

    const otherMethods = methods.filter((m) => m !== activeMethod);

    const methodLabel: Record<MfaMethod, string> = {
        email: "Email OTP",
        totp: "Authenticator (2FA)",
        rsa: "Khoa RSA (.pem)",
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

    if (!ready || !activeMethod) return null;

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
                        Xac thuc dang nhap
                    </Typography>
                    <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
                        Xac thuc danh tinh de tiep tuc
                    </Typography>
                </Box>

                {/* Content */}
                <Box sx={{ flex: 1, px: 4, py: 2 }}>
                    {!showSupport ? (
                        <Stack spacing={3}>
                            {/* Active method label */}
                            <Box sx={{ textAlign: "center" }}>
                                <Typography sx={{ fontSize: 13, color: "#9ca3af", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                                    Phuong thuc: {methodLabel[activeMethod]}
                                </Typography>
                            </Box>

                            {/* === EMAIL === */}
                            {activeMethod === "email" && (
                                <>
                                    {!emailSent ? (
                                        <Stack spacing={2}>
                                            <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                                Gui ma OTP den email da dang ky cua ban
                                            </Typography>
                                            <Button onClick={handleEmailSend} disabled={loading} variant="contained" fullWidth sx={btnSx}>
                                                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Gui ma OTP"}
                                            </Button>
                                        </Stack>
                                    ) : (
                                        <Stack spacing={2}>
                                            <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                                Ma OTP da gui den <strong>{maskedEmail}</strong>
                                            </Typography>
                                            <TextField placeholder="Nhap ma 6 so" value={emailOtp} onChange={(e) => setEmailOtp(e.target.value)} fullWidth size="small" sx={inputSx}
                                                inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "20px", fontWeight: 600 } }} />
                                            <Button onClick={handleEmailVerify} disabled={loading || emailOtp.length < 6} variant="contained" fullWidth sx={btnSx}>
                                                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xac nhan"}
                                            </Button>
                                        </Stack>
                                    )}
                                </>
                            )}

                            {/* === TOTP === */}
                            {activeMethod === "totp" && (
                                <Stack spacing={2}>
                                    <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                        Mo ung dung Authenticator va nhap ma 6 so
                                    </Typography>
                                    <TextField placeholder="Nhap ma 6 so" value={totpToken} onChange={(e) => setTotpToken(e.target.value)} fullWidth size="small" sx={inputSx}
                                        inputProps={{ maxLength: 6, style: { letterSpacing: "0.3em", textAlign: "center", fontSize: "20px", fontWeight: 600 } }} />
                                    <Button onClick={handleTotpVerify} disabled={loading || totpToken.length < 6} variant="contained" fullWidth sx={btnSx}>
                                        {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xac thuc"}
                                    </Button>
                                </Stack>
                            )}

                            {/* === RSA === */}
                            {activeMethod === "rsa" && (
                                <Stack spacing={2}>
                                    <Typography sx={{ fontSize: 15, color: "#374151", textAlign: "center" }}>
                                        Chon file <strong>.pem</strong> (khoa rieng tu) cua ban
                                    </Typography>
                                    <Button variant="outlined" component="label" fullWidth
                                        sx={{ textTransform: "none", borderRadius: "8px", py: 1.5, fontSize: 14, fontWeight: 500, borderColor: "#d1d5db", color: "#374151" }}>
                                        {rsaFile ? rsaFile.name : "Chon file .pem"}
                                        <input type="file" hidden accept=".pem" onChange={(e) => setRsaFile(e.target.files?.[0] || null)} />
                                    </Button>
                                    <Button onClick={handleRsaVerify} disabled={loading || !rsaFile} variant="contained" fullWidth sx={btnSx}>
                                        {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Xac thuc"}
                                    </Button>
                                </Stack>
                            )}

                            {/* Other methods */}
                            {otherMethods.length > 0 && (
                                <Box sx={{ textAlign: "center", pt: 1 }}>
                                    <Typography sx={{ fontSize: 13, color: "#9ca3af", mb: 1 }}>
                                        Dung phuong thuc khac
                                    </Typography>
                                    <Stack direction="row" spacing={1} justifyContent="center">
                                        {otherMethods.map((m) => (
                                            <Button key={m} variant="text" size="small"
                                                onClick={() => { setActiveMethod(m); setEmailSent(false); setEmailOtp(""); setTotpToken(""); setRsaFile(null); }}
                                                sx={{ textTransform: "none", fontSize: 13, color: "#6b7280", fontWeight: 500, "&:hover": { color: "#111827", bgcolor: "#f3f4f6" } }}>
                                                {methodLabel[m]}
                                            </Button>
                                        ))}
                                    </Stack>
                                </Box>
                            )}

                            {/* Support link */}
                            <Box sx={{ textAlign: "center", pt: 1 }}>
                                <Button variant="text" size="small" onClick={() => setShowSupport(true)}
                                    sx={{ textTransform: "none", fontSize: 13, color: "#9ca3af", "&:hover": { color: "#ef4444" } }}>
                                    Mat khoa hoac khong the xac thuc? Yeu cau ho tro
                                </Button>
                            </Box>
                        </Stack>
                    ) : (
                        /* Support Form */
                        <Stack spacing={2.5}>
                            <Typography sx={{ fontSize: 18, fontWeight: 600, color: "#111827" }}>
                                Yeu cau ho tro
                            </Typography>
                            <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
                                Mo ta van de cua ban. Chung toi se lien he trong 24h.
                            </Typography>
                            <TextField placeholder="Mo ta van de (mat key, khong truy cap duoc...)" value={supportReason}
                                onChange={(e) => setSupportReason(e.target.value)} fullWidth multiline rows={3} size="small" sx={inputSx} />
                            <TextField placeholder="Email lien he" value={supportEmail}
                                onChange={(e) => setSupportEmail(e.target.value)} fullWidth size="small" sx={inputSx} />
                            <Stack direction="row" spacing={1.5}>
                                <Button onClick={() => setShowSupport(false)} variant="outlined" fullWidth
                                    sx={{ textTransform: "none", borderRadius: "8px", py: 1.25, fontSize: 14, borderColor: "#d1d5db", color: "#374151" }}>
                                    Quay lai
                                </Button>
                                <Button onClick={handleSupportSubmit} disabled={supportLoading} variant="contained" fullWidth sx={btnSx}>
                                    {supportLoading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Gui yeu cau"}
                                </Button>
                            </Stack>
                        </Stack>
                    )}
                </Box>

                {/* Footer */}
                <Box sx={{ py: 3, textAlign: "center", borderTop: "1px solid #f3f4f6" }}>
                    <Link href={CLIENT_PATH.LOGIN} style={{ textDecoration: "none" }}>
                        <Typography sx={{ fontSize: 14, color: "#6b7280", "&:hover": { color: "#111827" } }}>
                            Quay lai dang nhap
                        </Typography>
                    </Link>
                </Box>
            </Box>
        </Box>
    );
}
