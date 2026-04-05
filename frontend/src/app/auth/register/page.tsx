"use client";
import React, { useState } from "react";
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
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

export default function RegisterPage() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const { setUser, setAccessToken, setSessionId } = useAuthStore();

  const router = useRouter();

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName || !lastName || !username || !phone || !email || !password || !confirmPassword) {
      toast.error("Vui lòng nhập đầy đủ thông tin"); return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      toast.error("Username chỉ gồm chữ, số, dấu _ (3-30 ký tự)"); return;
    }
    if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(phone)) {
      toast.error("Số điện thoại không hợp lệ"); return;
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
        firstName, lastName, username, phone, email, password, confirmPassword,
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
        setUser({
          id: data.payload?._id,
          username: data.payload?.username,
          fullName: data.payload?.fullname,
          role: data.payload?.role,
          gender: data.payload?.gender,
          email: data.payload?.email,
          avatar: data.payload?.avatar,
          emailVerified: false,
        });
        toast.success("Đăng ký thành công! Vui lòng xác thực email.");
        router.push(CLIENT_PATH.VERIFY_EMAIL);
      }
    } catch {
      toast.error("Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = firstName && lastName && username && phone && email && password && confirmPassword;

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
                  placeholder="Username (a-z, 0-9, _)"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                  fullWidth variant="outlined" size="small" disabled={loading}
                  error={!!username && !/^[a-zA-Z0-9_]{3,30}$/.test(username)}
                  sx={inputSx}
                />
                <Stack direction="row" spacing={1.5}>
                    <TextField placeholder="Số điện thoại" value={phone} onChange={(e) => setPhone(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
                </Stack>
                <TextField placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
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
