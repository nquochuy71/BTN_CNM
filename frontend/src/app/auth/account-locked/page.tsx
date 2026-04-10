"use client";
import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
    Box,
    Typography,
    Button,
    TextField,
    Stack,
    CircularProgress,
    IconButton,
    InputAdornment,
} from "@mui/material";
import { Visibility, VisibilityOff, LockClock } from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

function AccountLockedContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const expireAt = searchParams.get("expireAt");
    const { setUser, setAccessToken, setSessionId } = useAuthStore();

    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const expireDate = expireAt ? new Date(decodeURIComponent(expireAt)) : null;
    const daysRemaining = expireDate
        ? Math.max(0, Math.ceil((expireDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : null;

    const handleUnlock = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!phone || !password) {
            toast.error("Vui lòng nhập số điện thoại và mật khẩu");
            return;
        }

        setLoading(true);
        try {
            const response = await authService.unlockAccount({ phone, password });
            const data = response.data;

            if (data) {
                await fetch("/api/auth/session", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        sessionId: data.sessionId,
                        accessToken: data.access_token,
                    }),
                });

                const userData = {
                    id: data.payload?._id || data.sessionId,
                    username: data.payload?.username,
                    fullName: data.payload?.fullname,
                    role: data.payload?.role,
                    gender: data.payload?.gender,
                    email: data.payload?.email,
                    avatar: data.payload?.avatar,
                };

                setAccessToken(data.access_token);
                setSessionId(data.sessionId);
                setUser(userData);

                toast.success("Tài khoản đã được mở khóa thành công!");
                router.push(CLIENT_PATH.HOME);
            }
        } catch {
            toast.error("Mở khóa thất bại. Vui lòng kiểm tra lại thông tin đăng nhập.");
        } finally {
            setLoading(false);
        }
    };

    const inputSx = {
        "& .MuiOutlinedInput-root": {
            bgcolor: "#f9fafb",
            borderRadius: "10px",
            transition: "all 0.2s ease-in-out",
            "& fieldset": { borderColor: "#d1d5db" },
            "&:hover fieldset": { borderColor: "#9ca3af" },
            "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
            "&.Mui-focused": { bgcolor: "#ffffff", boxShadow: "0 0 0 4px rgba(0,104,255,0.08)" },
        },
        "& .MuiInputBase-input": {
            py: 1.5,
            fontSize: "15px",
            color: "#111827",
            fontWeight: 500,
            "&::placeholder": { color: "#6b7280", opacity: 1 },
        },
    };

    return (
        <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
            <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>
                {/* Header */}
                <Box sx={{ px: 4, pt: 5, pb: 2, textAlign: "center" }}>
                    <Box sx={{
                        width: 72,
                        height: 72,
                        borderRadius: "50%",
                        bgcolor: "#fef2f2",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        mx: "auto",
                        mb: 2,
                    }}>
                        <LockClock sx={{ fontSize: 36, color: "#ef4444" }} />
                    </Box>
                    <Typography sx={{ fontSize: 22, fontWeight: 700, mb: 1, color: "#111827" }}>
                        Tài khoản đang bị tạm khóa
                    </Typography>
                    <Typography sx={{ fontSize: 14, color: "#6b7280", lineHeight: 1.6 }}>
                        Tài khoản của bạn đã được tạm khóa theo yêu cầu.
                        {daysRemaining !== null && (
                            <>
                                <br />
                                Tự động mở khóa sau <strong style={{ color: "#ef4444" }}>{daysRemaining} ngày</strong>
                                {expireDate && (
                                    <> (ngày {expireDate.toLocaleDateString("vi-VN")})</>
                                )}
                            </>
                        )}
                    </Typography>
                </Box>

                {/* Unlock Form */}
                <Box sx={{ flex: 1, px: 4, py: 3 }}>
                    <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#374151", mb: 2, textAlign: "center" }}>
                        Nhập thông tin đăng nhập để mở khóa ngay
                    </Typography>
                    <form onSubmit={handleUnlock} style={{ width: "100%" }}>
                        <Stack spacing={2.5}>
                            <TextField
                                placeholder="Số điện thoại"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                fullWidth
                                variant="outlined"
                                disabled={loading}
                                sx={inputSx}
                            />
                            <TextField
                                type={showPassword ? "text" : "password"}
                                placeholder="Mật khẩu"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                fullWidth
                                variant="outlined"
                                disabled={loading}
                                InputProps={{
                                    endAdornment: (
                                        <InputAdornment position="end">
                                            <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small">
                                                {showPassword ? <VisibilityOff sx={{ fontSize: 20 }} /> : <Visibility sx={{ fontSize: 20 }} />}
                                            </IconButton>
                                        </InputAdornment>
                                    ),
                                }}
                                sx={inputSx}
                            />

                            <Button
                                type="submit"
                                variant="contained"
                                fullWidth
                                disabled={loading || !phone || !password}
                                sx={{
                                    py: 1.5,
                                    fontSize: 15,
                                    fontWeight: 600,
                                    textTransform: "none",
                                    borderRadius: "10px",
                                    bgcolor: "#0068ff",
                                    boxShadow: "0 4px 12px rgba(0,104,255,0.2)",
                                    "&:hover": { bgcolor: "#0052cc", boxShadow: "0 6px 16px rgba(0,104,255,0.3)" },
                                    "&:disabled": { bgcolor: "#e2e8f0", color: "#64748b" },
                                }}
                            >
                                {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Mở khóa tài khoản"}
                            </Button>
                        </Stack>
                    </form>
                </Box>

                {/* Footer */}
                <Box sx={{ mt: "auto", py: 3, borderTop: "1px solid #f3f4f6", textAlign: "center", bgcolor: "#f9fafb" }}>
                    <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
                        <Link href={CLIENT_PATH.LOGIN} style={{ color: "#0068ff", textDecoration: "none", fontWeight: 600 }}>
                            Quay lại đăng nhập
                        </Link>
                    </Typography>
                </Box>
            </Box>
        </Box>
    );
}

export default function AccountLockedPage() {
    return (
        <Suspense fallback={<Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "50vh" }}><CircularProgress /></Box>}>
            <AccountLockedContent />
        </Suspense>
    );
}
