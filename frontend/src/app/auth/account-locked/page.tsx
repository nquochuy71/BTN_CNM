"use client";
import React, { useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
    Box,
    Typography,
    Button,
    Stack,
    CircularProgress,
} from "@mui/material";
import { LockClock, LockOpen } from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

function AccountLockedContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const expireAt = searchParams.get("expireAt");
    const unlockToken = searchParams.get("unlockToken");
    const { setUser, setAccessToken, setSessionId, setLoginNonce } = useAuthStore();

    const [loading, setLoading] = useState(false);

    const expireDate = expireAt ? new Date(decodeURIComponent(expireAt)) : null;
    const daysRemaining = expireDate
        ? Math.max(0, Math.ceil((expireDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : null;

    const handleUnlock = async () => {
        if (!unlockToken) {
            toast.error("Phiên mở khóa không hợp lệ. Vui lòng đăng nhập lại.");
            router.push(CLIENT_PATH.LOGIN);
            return;
        }

        setLoading(true);
        try {
            const response = await authService.unlockByToken(decodeURIComponent(unlockToken));
            const data = response.data;

            if (data) {
                // Check MFA challenge
                if ((data as any).requireMfa) {
                    const mfaData = data as any;
                    const methods = (mfaData.mfaMethods || []).join(",");
                    router.push(`${CLIENT_PATH.MFA_VERIFY}?token=${encodeURIComponent(mfaData.tempToken)}&methods=${methods}`);
                    return;
                }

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
                setLoginNonce((data as any).loginNonce || null);
                setUser(userData);

                toast.success("Tài khoản đã được mở khóa thành công!");
                router.push(CLIENT_PATH.HOME);
            }
        } catch {
            toast.error("Mở khóa thất bại. Phiên đã hết hạn, vui lòng đăng nhập lại.");
            router.push(CLIENT_PATH.LOGIN);
        } finally {
            setLoading(false);
        }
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

                {/* Unlock Button */}
                <Box sx={{ flex: 1, px: 4, py: 3, display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <Typography sx={{ fontSize: 14, color: "#6b7280", mb: 3, textAlign: "center" }}>
                        Bạn đã xác thực thành công. Bấm nút bên dưới để mở khóa tài khoản ngay.
                    </Typography>
                    <Stack spacing={2} sx={{ width: "100%" }}>
                        <Button
                            variant="contained"
                            fullWidth
                            disabled={loading || !unlockToken}
                            onClick={handleUnlock}
                            startIcon={loading ? undefined : <LockOpen />}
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
