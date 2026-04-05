"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Box, Typography, TextField, Button, Alert,
  CircularProgress, IconButton, Stack,
} from "@mui/material";
import {
  CheckCircle, Logout, MarkEmailRead,
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { CLIENT_PATH } from "@/constants/paths";
import { toast } from "sonner";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { user, updateUser, logout: storeLogout } = useAuthStore();

  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const hasSentRef = useRef(false);

  const email = user?.email || "";

  useEffect(() => {
    if (user?.emailVerified) router.replace(CLIENT_PATH.HOME);
  }, [user?.emailVerified, router]);

  useEffect(() => {
    if (!user) router.replace(CLIENT_PATH.LOGIN);
  }, [user, router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendOtp = useCallback(async () => {
    if (!email) { setError("Tài khoản chưa có email"); return; }
    setSendingOtp(true); setError("");
    try {
      const res: any = await authService.sendVerifyEmailOtp(email);
      setCountdown(res.data?.ttlSeconds || res.ttlSeconds || 600);
      setOtpSent(true);
      toast.success("Đã gửi mã OTP đến email của bạn");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể gửi OTP");
    } finally { setSendingOtp(false); }
  }, [email]);

  useEffect(() => {
    if (email && !hasSentRef.current) {
      hasSentRef.current = true;
      handleSendOtp();
    }
  }, [email, handleSendOtp]);

  const handleVerifyOtp = useCallback(async () => {
    if (!otp.trim()) { setError("Vui lòng nhập mã OTP"); return; }
    setLoading(true); setError("");
    try {
      await authService.verifyEmailOtp(email, otp.trim());
      setSuccess(true);
      updateUser({ emailVerified: true });
      toast.success("Xác thực email thành công!");
      setTimeout(() => router.push(CLIENT_PATH.HOME), 2000);
    } catch (err: any) {
      setError(err?.response?.data?.message || "OTP không hợp lệ");
    } finally { setLoading(false); }
  }, [email, otp, updateUser, router]);

  const handleLogout = useCallback(async () => {
    try { await authService.logout(); } catch { /* ignore */ }
    storeLogout();
    router.push(CLIENT_PATH.LOGIN);
  }, [storeLogout, router]);

  const maskedEmail = (() => {
    if (!email) return "";
    const [localPart, domain] = email.split("@");
    if (localPart.length > 2) return localPart[0] + "***@" + domain;
    return email;
  })();

  const inputSx = {
    "& .MuiOutlinedInput-root": {
      bgcolor: "#f9fafb",
      borderRadius: "10px",
      transition: "all 0.2s ease-in-out",
      "& fieldset": { borderColor: "#d1d5db" },
      "&:hover fieldset": { borderColor: "#9ca3af" },
      "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
      "&.Mui-focused": { bgcolor: "#ffffff", boxShadow: "0 0 0 4px rgba(0,104,255,0.08)" }
    },
    "& .MuiInputBase-input": {
      py: 1.5,
      fontSize: "15px",
      color: "#111827",
      fontWeight: 500,
      "&::placeholder": { color: "#6b7280", opacity: 1 }
    }
  };

  const btnSx = {
    py: 1.5, borderRadius: "10px", fontSize: 15, fontWeight: 600, textTransform: "none" as const,
    bgcolor: "#0068ff", boxShadow: "0 4px 12px rgba(0,104,255,0.2)", transition: "all 0.3s",
    "&:hover": { bgcolor: "#0052cc", boxShadow: "0 6px 16px rgba(0,104,255,0.3)" },
    "&:disabled": { bgcolor: "#e2e8f0", color: "#64748b" },
  };

  return (
    <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
      <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column", p: 4, pt: 6, position: "relative" }}>
        
        <IconButton
          onClick={handleLogout}
          sx={{
            position: "absolute", top: 16, right: 16,
            color: "#9ca3af", transition: "all 0.2s",
            "&:hover": { color: "#ef4444", bgcolor: "#fee2e2" },
          }}
          title="Đăng xuất"
        >
          <Logout fontSize="small" />
        </IconButton>

        {/* Header */}
        <Box sx={{ textAlign: "center", mb: 4 }}>
          <Box sx={{
            width: 64, height: 64, borderRadius: "50%", mx: "auto", mb: 2,
            bgcolor: "#e8eff5", color: "#0068ff",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <MarkEmailRead sx={{ fontSize: 32 }} />
          </Box>
          <Typography sx={{ fontSize: "24px", fontWeight: 700, color: "#111827", mb: 1 }}>
            Xác thực Email
          </Typography>
          <Typography sx={{ fontSize: "14px", color: "#6b7280" }}>
            Bạn cần xác định tài khoản qua email để bắt đầu
          </Typography>
        </Box>

        {/* Content */}
        <Box sx={{ flex: 1 }}>
          {!success ? (
            <Box>
              <Typography sx={{ mb: 3, textAlign: "center", color: "#4f46e5", fontSize: "14px", bgcolor: "#e0e7ff", p: 1.5, borderRadius: 2 }}>
                {otpSent ? (
                  <>Mã OTP đã được gửi đến <Box component="span" sx={{ fontWeight: 700 }}>{maskedEmail}</Box>. Vui lòng kiểm tra email.</>
                ) : (
                  <>Chúng tôi sẽ gửi mã xác thực đến <Box component="span" sx={{ fontWeight: 700 }}>{maskedEmail}</Box></>
                )}
              </Typography>

              {error && (
                <Alert severity="error" sx={{ mb: 3, borderRadius: "10px" }} onClose={() => setError("")}>{error}</Alert>
              )}

              {otpSent && (
                <Box>
                  <TextField fullWidth placeholder="Mã OTP (6 chữ số)" value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    inputProps={{ maxLength: 6, style: { letterSpacing: 12, textAlign: "center", fontSize: 28, fontWeight: 700 } }}
                    sx={{ ...inputSx, mb: 3 }} autoFocus />
                </Box>
              )}

              <Button
                fullWidth variant="contained"
                onClick={otpSent ? handleVerifyOtp : handleSendOtp}
                disabled={loading || sendingOtp || (otpSent && otp.length < 6)}
                sx={btnSx}
              >
                {loading || sendingOtp ? <CircularProgress size={24} sx={{ color: "white" }} /> : otpSent ? "Xác thực mã" : "Gửi mã OTP"}
              </Button>

              {otpSent && (
                <Box sx={{ mt: 3, textAlign: "center" }}>
                    {countdown > 0 ? (
                        <Typography sx={{ display: "block", textAlign: "center", color: "#6b7280", mb: 2, fontSize: "14px" }}>
                        Gửi lại mã sau <Box component="span" sx={{ fontWeight: 700, color: "#0068FF" }}>{Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}</Box>
                        </Typography>
                    ) : (
                        <Button sx={{ textTransform: "none", color: "#0068ff", fontWeight: 600 }}
                            disabled={sendingOtp}
                            onClick={() => { setOtp(""); handleSendOtp(); }}
                        >
                        Gửi lại mã OTP
                        </Button>
                    )}
                </Box>
              )}

              <Box sx={{ mt: 4, textAlign: "center" }}>
                <Button sx={{ textTransform: "none", color: "#6b7280", fontWeight: 500, "&:hover": { color: "#475569" } }}
                    onClick={() => {
                        sessionStorage.setItem("skipEmailVerification", "true");
                        router.push(CLIENT_PATH.HOME);
                    }}>
                    Tạm thời bỏ qua →
                </Button>
              </Box>

            </Box>
          ) : (
            <Stack alignItems="center" spacing={2} sx={{ py: 3 }}>
              <CheckCircle sx={{ fontSize: 72, color: "#22c55e" }} />
              <Typography sx={{ fontSize: "20px", fontWeight: 700, color: "#111827" }}>
                Xác thực thành công!
              </Typography>
              <Typography sx={{ color: "#6b7280", fontSize: "14px" }}>
                Đang chuyển hướng...
              </Typography>
            </Stack>
          )}
        </Box>
      </Box>
    </Box>
  );
}
