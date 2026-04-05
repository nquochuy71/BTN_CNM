"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Box, Typography, TextField, Button, Stepper, Step, StepLabel,
  InputAdornment, IconButton, Alert, CircularProgress, LinearProgress, Stack,
} from "@mui/material";
import {
  Visibility, VisibilityOff, Lock, CheckCircle, Security,
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";

const steps = ["Mật khẩu cũ", "Xác thực OTP", "Mật khẩu mới"];

function PasswordStrengthBar({ password }: { password: string }) {
  const getStrength = (pw: string) => {
    let score = 0;
    if (pw.length >= 6) score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw)) score++;
    if (/[0-9]/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return score;
  };
  const strength = getStrength(password);
  const labels = ["", "Yếu", "Trung bình", "Khá", "Mạnh", "Rất mạnh"];
  const colors = ["#e0e0e0", "#ef4444", "#f59e0b", "#eab308", "#22c55e", "#16a34a"];

  if (!password) return null;
  return (
    <Box sx={{ mt: 1 }}>
      <LinearProgress variant="determinate" value={(strength / 5) * 100}
        sx={{
          height: 6, borderRadius: 3, bgcolor: "#f0f2f5",
          "& .MuiLinearProgress-bar": { bgcolor: colors[strength], borderRadius: 3, transition: "all 0.4s" },
        }} />
      <Typography sx={{ fontSize: "12px", color: colors[strength], mt: 0.5, fontWeight: 600 }}>
        {labels[strength]}
      </Typography>
    </Box>
  );
}

export default function ChangePasswordPage() {
  const router = useRouter();
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [oldPassword, setOldPassword] = useState("");
  const [showOld, setShowOld] = useState(false);

  const [otp, setOtp] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [resetToken, setResetToken] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleVerifyOld = useCallback(async () => {
    if (!oldPassword) { setError("Vui lòng nhập mật khẩu hiện tại"); return; }
    setLoading(true); setError("");
    try {
      const res: any = await authService.changePasswordVerifyOld(oldPassword);
      setMaskedEmail(res.data?.maskedEmail || res.maskedEmail || "");
      setCountdown(res.data?.ttlSeconds || res.ttlSeconds || 600);
      setActiveStep(1);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Mật khẩu không đúng");
    } finally { setLoading(false); }
  }, [oldPassword]);

  const handleVerifyOtp = useCallback(async () => {
    if (!otp.trim()) { setError("Vui lòng nhập mã OTP"); return; }
    setLoading(true); setError("");
    try {
      const res: any = await authService.changePasswordVerifyOtp(otp.trim());
      setResetToken(res.data?.resetToken || res.resetToken);
      setActiveStep(2);
    } catch (err: any) {
      setError(err?.response?.data?.message || "OTP không hợp lệ");
    } finally { setLoading(false); }
  }, [otp]);

  const handleChangePassword = useCallback(async () => {
    if (!newPassword || newPassword.length < 6) { setError("Mật khẩu mới phải có ít nhất 6 ký tự"); return; }
    if (newPassword !== confirmPassword) { setError("Mật khẩu nhập lại không khớp"); return; }
    setLoading(true); setError("");
    try {
      await authService.changePasswordReset(resetToken, newPassword, confirmPassword);
      setActiveStep(3);
      setTimeout(() => {
        localStorage.removeItem("access_token");
        localStorage.removeItem("sessionId");
        router.push("/auth/login");
      }, 3000);
    } catch (err: any) {
      setError(err?.response?.data?.message || "Có lỗi xảy ra");
    } finally { setLoading(false); }
  }, [resetToken, newPassword, confirmPassword, router]);

  const handleResendOtp = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await authService.changePasswordVerifyOld(oldPassword);
      setCountdown(res.ttlSeconds || 600);
      setOtp("");
    } catch (err: any) {
      setError(err?.response?.data?.message || "Không thể gửi lại OTP");
    } finally { setLoading(false); }
  }, [oldPassword]);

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
      <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column", p: 4, pt: 6 }}>
        
        {/* Header */}
        <Box sx={{ textAlign: "center", mb: 4 }}>
          <Box sx={{
            width: 64, height: 64, borderRadius: "50%", mx: "auto", mb: 2,
            bgcolor: "#e8eff5", color: "#0068ff",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Security sx={{ fontSize: 32 }} />
          </Box>
          <Typography sx={{ fontSize: "24px", fontWeight: 700, color: "#111827", mb: 1 }}>
            Đổi mật khẩu
          </Typography>
          <Typography sx={{ fontSize: "14px", color: "#6b7280" }}>
            Xác thực 2 yếu tố (MFA) để đổi mật khẩu
          </Typography>
        </Box>

        {/* Stepper */}
        <Stepper activeStep={activeStep} alternativeLabel sx={{
          mb: 4,
          "& .MuiStepLabel-label": { fontSize: "12px", fontWeight: 600 },
          "& .MuiStepIcon-root.Mui-active": { color: "#0068ff" },
          "& .MuiStepIcon-root.Mui-completed": { color: "#22c55e" },
        }}>
          {steps.map((label) => (
            <Step key={label}><StepLabel>{label}</StepLabel></Step>
          ))}
        </Stepper>

        {error && <Alert severity="error" sx={{ mb: 3, borderRadius: "10px" }} onClose={() => setError("")}>{error}</Alert>}

        {/* Form Content */}
        <Box sx={{ flex: 1 }}>
          {activeStep === 0 && (
            <Box>
              <TextField fullWidth placeholder="Mật khẩu hiện tại" type={showOld ? "text" : "password"}
                value={oldPassword} onChange={(e) => setOldPassword(e.target.value)}
                InputProps={{
                  startAdornment: (<InputAdornment position="start"><Lock sx={{ color: "#9ca3af" }} /></InputAdornment>),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShowOld(!showOld)} sx={{ color: "#9ca3af" }}>
                        {showOld ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }} sx={{ ...inputSx, mb: 3 }} autoFocus />
              <Button fullWidth variant="contained" onClick={handleVerifyOld}
                disabled={loading} sx={btnSx}>
                {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Tiếp tục"}
              </Button>
            </Box>
          )}

          {activeStep === 1 && (
            <Box>
              <Typography sx={{ mb: 3, textAlign: "center", color: "#4f46e5", fontSize: "14px", bgcolor: "#e0e7ff", p: 1.5, borderRadius: 2 }}>
                Mã OTP đã được gửi đến <Box component="span" sx={{ fontWeight: 700 }}>{maskedEmail}</Box>
              </Typography>
              <TextField fullWidth placeholder="Mã OTP (6 chữ số)" value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputProps={{ maxLength: 6, style: { letterSpacing: 12, textAlign: "center", fontSize: 28, fontWeight: 700 } }}
                sx={{ ...inputSx, mb: 3 }} autoFocus />
              
              <Button fullWidth variant="contained" onClick={handleVerifyOtp}
                disabled={loading || otp.length < 6} sx={btnSx}>
                {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Xác thực mã"}
              </Button>
              
              <Box sx={{ mt: 3, textAlign: "center" }}>
                {countdown > 0 ? (
                    <Typography sx={{ color: "#6b7280", fontSize: "14px" }}>
                        Bạn có thể gửi lại mã sau <Box component="span" sx={{ fontWeight: 700, color: "#0068ff" }}>{Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, "0")}</Box>
                    </Typography>
                ) : (
                    <Button sx={{ textTransform: "none", color: "#0068ff", fontWeight: 600 }}
                        disabled={loading} onClick={handleResendOtp}>
                        Gửi lại mã OTP
                    </Button>
                )}
              </Box>
            </Box>
          )}

          {activeStep === 2 && (
            <Box>
              <TextField fullWidth placeholder="Mật khẩu mới" type={showNew ? "text" : "password"}
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                InputProps={{ endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowNew(!showNew)} sx={{ color: "#9ca3af" }}>
                      {showNew ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ) }} sx={{ ...inputSx, mb: 1 }} autoFocus />
              <PasswordStrengthBar password={newPassword} />

              <TextField fullWidth placeholder="Xác nhận mật khẩu mới" type={showConfirm ? "text" : "password"}
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                InputProps={{ endAdornment: (
                  <InputAdornment position="end">
                    <IconButton onClick={() => setShowConfirm(!showConfirm)} sx={{ color: "#9ca3af" }}>
                      {showConfirm ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ) }} sx={{ ...inputSx, mt: 3, mb: 4 }} />

              <Button fullWidth variant="contained" onClick={handleChangePassword}
                disabled={loading} sx={btnSx}>
                {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Đổi mật khẩu"}
              </Button>
            </Box>
          )}

          {activeStep === 3 && (
            <Stack alignItems="center" spacing={2} sx={{ py: 3 }}>
              <CheckCircle sx={{ fontSize: 72, color: "#22c55e" }} />
              <Typography sx={{ fontSize: "20px", fontWeight: 700, color: "#111827" }}>
                Thành công!
              </Typography>
              <Typography sx={{ color: "#6b7280", fontSize: "14px", textAlign: "center" }}>
                Đổi mật khẩu thành công! Tất cả phiên đã bị đăng xuất.
              </Typography>
              <Typography sx={{ color: "#9ca3af", fontSize: "13px" }}>
                Đang chuyển hướng...
              </Typography>
            </Stack>
          )}

          {/* Helper link for steps 0-2 */}
          {activeStep < 3 && (
            <Box sx={{ mt: 4, textAlign: "center" }}>
                <Button sx={{ textTransform: "none", color: "#6b7280", fontWeight: 500, "&:hover": { color: "#0068ff" } }}
                    onClick={() => router.back()}>
                    ← Quay lại hệ thống
                </Button>
            </Box>
          )}

        </Box>
      </Box>
    </Box>
  );
}
