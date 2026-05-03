"use client";
import React, { useState, useEffect, useRef } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Stack,
  IconButton,
  InputAdornment,
  CircularProgress,
} from "@mui/material";
import {
  Visibility,
  VisibilityOff,
} from "@mui/icons-material";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";
import { useRouter } from "next/navigation";

const PHONE_REGEX = /^(0[3|5|7|8|9])+([0-9]{8})$/;

export default function RegisterPage() {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [phoneChecking, setPhoneChecking] = useState(false);
  const phoneDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { setUser, setAccessToken, setSessionId, setLoginNonce } = useAuthStore();


  // Real-time phone validation — only check when exactly 10 digits
  useEffect(() => {
    if (phoneDebounceRef.current) clearTimeout(phoneDebounceRef.current);
    setPhoneChecking(false);

    if (!phone) { setPhoneError(""); return; }

    // Only validate format once user types 10+ chars
    if (phone.length < 10) { setPhoneError(""); return; }
    if (!PHONE_REGEX.test(phone)) {
      setPhoneError("Số điện thoại không hợp lệ");
      return;
    }

    // Phone is valid format (10 digits) — check existence with debounce
    setPhoneChecking(true);
    phoneDebounceRef.current = setTimeout(async () => {
      try {
        const result = await authService.checkPhone(phone);
        setPhoneError(result.exists ? "Số điện thoại này đã tồn tại trong hệ thống" : "");
      } catch {
        setPhoneError("");
      } finally {
        setPhoneChecking(false);
      }
    }, 600);
    return () => { if (phoneDebounceRef.current) clearTimeout(phoneDebounceRef.current); };
  }, [phone]);

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName || !phone || !password || !confirmPassword) {
      toast.error("Vui lòng nhập đầy đủ thông tin"); return;
    }
    if (!PHONE_REGEX.test(phone)) {
      toast.error("Số điện thoại không hợp lệ"); return;
    }
    if (phoneError) {
      toast.error(phoneError); return;
    }
    if (password.length < 6) {
      toast.error("Mật khẩu tối thiểu 6 ký tự"); return;
    }
    if (password !== confirmPassword) {
      toast.error("Mật khẩu nhập lại không khớp"); return;
    }

    setLoading(true);
    try {
      const response = await authService.signup({
        firstName, lastName, phone, password, confirmPassword,
      });
      if (response.data) {
        const data = response.data;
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
        toast.success("Đăng ký thành công!");
        router.push(CLIENT_PATH.VERIFY_SETUP);
      }
    } catch (error: any) {
      if (!error.response) {
        toast.error("Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.");
      }
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = firstName && lastName && phone && password && confirmPassword && !phoneError && !phoneChecking;

  /* ─── clean inputs ─── */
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
      py: 1.3,
      fontSize: "14px",
    }
  };

  return (
    <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
      <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>

        {/* Header Layout */}
        <Box sx={{ px: 4, pt: 4, pb: 2, textAlign: "center" }}>
          <Typography sx={{ fontSize: 24, fontWeight: 700, mb: 1, color: "#111827" }}>
            Đăng ký tài khoản
          </Typography>
          <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
            Điền thông tin bên dưới để bắt đầu
          </Typography>
        </Box>

        {/* Form content area */}
        <Box sx={{ flex: 1, px: 4, py: 2 }}>
          <form onSubmit={handleSign} style={{ width: "100%" }}>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1.5}>
                <TextField placeholder="Họ" value={firstName} onChange={(e) => setFirstName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
                <TextField placeholder="Tên" value={lastName} onChange={(e) => setLastName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
              </Stack>
              <TextField
                placeholder="Số điện thoại"
                value={phone}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setPhone(val);
                }}
                fullWidth variant="outlined" size="small" disabled={loading}
                error={!!phoneError}
                helperText={phoneChecking ? "Đang kiểm tra..." : phoneError || ""}
                inputProps={{ maxLength: 10, inputMode: 'numeric' }}
                InputProps={{
                  endAdornment: phoneChecking ? (
                    <InputAdornment position="end">
                      <CircularProgress size={16} />
                    </InputAdornment>
                  ) : undefined,
                }}
                sx={inputSx}
              />
              <TextField
                type={showPassword ? "text" : "password"}
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth variant="outlined" size="small" disabled={loading}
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
              <TextField
                type={showConfirm ? "text" : "password"}
                placeholder="Nhập lại mật khẩu"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                fullWidth variant="outlined" size="small" disabled={loading}
                error={!!confirmPassword && password !== confirmPassword}
                helperText={confirmPassword && password !== confirmPassword ? "Mật khẩu không khớp" : ""}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShowConfirm(!showConfirm)} edge="end" size="small">
                        {showConfirm ? <VisibilityOff sx={{ fontSize: 20 }} /> : <Visibility sx={{ fontSize: 20 }} />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={inputSx}
              />
              <Typography sx={{ fontSize: "12px", color: "#6b7280", textAlign: "center", mt: 1 }}>
                Bằng việc đăng ký, bạn đã đồng ý với{" "}
                <Link href="#" style={{ color: "#0068ff", textDecoration: "none", fontWeight: 500 }}>Điều khoản sử dụng</Link> của Zalo
              </Typography>

              <Button
                type="submit" variant="contained" fullWidth
                disabled={loading || !isFormValid}
                sx={{
                  py: 1.25, fontSize: 15, fontWeight: 600, textTransform: "none", borderRadius: "10px",
                  bgcolor: "#0068ff",
                  boxShadow: "0 4px 12px rgba(0,104,255,0.2)",
                  "&:hover": { bgcolor: "#0052cc", boxShadow: "0 6px 16px rgba(0,104,255,0.3)" },
                  "&:disabled": { bgcolor: "#e2e8f0", color: "#64748b" }
                }}
              >
                {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Đăng ký tài khoản"}
              </Button>
            </Stack>
          </form>
        </Box>

        {/* Footer Area - Always at the bottom of the form container */}
        <Box sx={{ mt: "auto", py: 3, borderTop: "1px solid #f3f4f6", textAlign: "center", bgcolor: "#f9fafb" }}>
          <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
            Đã có tài khoản?{" "}
            <Link href={CLIENT_PATH.LOGIN} style={{ color: "#0068ff", textDecoration: "none", fontWeight: 600 }}>
              Đăng nhập ngay
            </Link>
          </Typography>
        </Box>

      </Box>
    </Box>
  );
}
