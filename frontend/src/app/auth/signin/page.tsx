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

export default function SigninPage() {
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
      toast.error("Vui lòng nhập đầy đủ thông tin");
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
      toast.error("Username chỉ gồm chữ, số, dấu _ (3-30 ký tự)");
      return;
    }
    if (!/^(0[3|5|7|8|9])+([0-9]{8})$/.test(phone)) {
      toast.error("Số điện thoại không hợp lệ");
      return;
    }
    if (password.length < 6) {
      toast.error("Mật khẩu tối thiểu 6 ký tự");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Mật khẩu nhập lại không khớp");
      return;
    }

    setLoading(true);
    try {
      const response = await authService.signup({
        firstName, lastName, username, phone, email, password, confirmPassword,
      });

      if (response.data) {
        const data = response.data;

        // Save cookies via Next.js API route (sessionId is httpOnly)
        await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId: data.sessionId,
            accessToken: data.access_token,
          }),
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
        toast.success(`Xin chào ${data.payload?.fullname}! Đăng ký thành công!`);
        router.push(CLIENT_PATH.HOME);
      }
    } catch {
      toast.error("Đăng ký thất bại. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = firstName && lastName && username && phone && email && password && confirmPassword;

  const inputSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: "10px",
      bgcolor: "#f5f7fa",
      "& fieldset": { borderColor: "transparent" },
      "&:hover fieldset": { borderColor: "#c8d6e5" },
      "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
      "&.Mui-focused": { bgcolor: "#fff" },
    },
    "& .MuiInputBase-input": {
      py: 1.5, px: 1.75, fontSize: "14px",
      "&::placeholder": { color: "#9ca3af", opacity: 1 },
    },
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: "linear-gradient(160deg, #e8f0fe 0%, #f0f4f8 40%, #e2e8f0 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 2,
      }}
    >
      <Box
        sx={{
          width: "100%",
          maxWidth: 450,
          background: "white",
          borderRadius: "16px",
          boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            background: "linear-gradient(135deg, #0068FF 0%, #0052cc 100%)",
            py: 3.5,
            px: 4,
            textAlign: "center",
          }}
        >
          <Typography
            sx={{
              fontSize: "38px",
              fontWeight: 800,
              color: "white",
              fontFamily: "'Helvetica Neue', Arial, sans-serif",
              letterSpacing: "-1px",
            }}
          >
            Zalo
          </Typography>
          <Typography sx={{ fontSize: "14px", color: "rgba(255,255,255,0.9)", mt: 0.5, fontWeight: 500 }}>
            Đăng ký tài khoản Zalo
          </Typography>
          <Typography sx={{ fontSize: "12px", color: "rgba(255,255,255,0.6)", mt: 0.3 }}>
            để kết nối với bạn bè và gia đình
          </Typography>
        </Box>

        {/* Form */}
        <Box sx={{ p: 3.5 }}>
          <form onSubmit={handleSign}>
            <Stack spacing={1.75}>
              {/* Họ + Tên */}
              <Stack direction="row" spacing={1.5}>
                <TextField placeholder="Họ" value={firstName} onChange={(e) => setFirstName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
                <TextField placeholder="Tên" value={lastName} onChange={(e) => setLastName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
              </Stack>

              {/* Username */}
              <TextField
                placeholder="Username (duy nhất, 3-30 ký tự)"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                fullWidth
                variant="outlined"
                size="small"
                disabled={loading}
                helperText={username && !/^[a-zA-Z0-9_]{3,30}$/.test(username) ? "Chỉ gồm chữ, số, dấu _ (3-30 ký tự)" : ""}
                error={!!username && !/^[a-zA-Z0-9_]{3,30}$/.test(username)}
                sx={inputSx}
              />

              {/* Số điện thoại */}
              <TextField
                placeholder="Số điện thoại"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                fullWidth
                variant="outlined"
                size="small"
                disabled={loading}
                sx={inputSx}
              />

              {/* Email */}
              <TextField placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />

              {/* Mật khẩu */}
              <TextField
                type={showPassword ? "text" : "password"}
                placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth variant="outlined" size="small" disabled={loading}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small" sx={{ color: "#9ca3af" }}>
                        {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={inputSx}
              />

              {/* Nhập lại mật khẩu */}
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
                      <IconButton onClick={() => setShowConfirm(!showConfirm)} edge="end" size="small" sx={{ color: "#9ca3af" }}>
                        {showConfirm ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={inputSx}
              />

              {/* Terms */}
              <Typography sx={{ fontSize: "11px", color: "#64748b", textAlign: "center", lineHeight: 1.5 }}>
                Bằng việc đăng ký, bạn đã đồng ý với{" "}
                <Link href="#" style={{ color: "#0068FF", textDecoration: "none" }}>Điều khoản sử dụng</Link> của Zalo
              </Typography>

              {/* Button */}
              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={loading || !isFormValid}
                sx={{
                  py: 1.4,
                  fontSize: "14px",
                  fontWeight: 600,
                  textTransform: "none",
                  borderRadius: "10px",
                  bgcolor: "#0068FF",
                  boxShadow: "none",
                  "&:hover": { bgcolor: "#0052cc", boxShadow: "0 2px 8px rgba(0,104,255,0.3)" },
                  "&:disabled": { bgcolor: "#e2e8f0", color: "#94a3b8" },
                }}
              >
                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Đăng ký"}
              </Button>
            </Stack>
          </form>
        </Box>

        {/* Footer */}
        <Box sx={{ borderTop: "1px solid #f0f0f0", py: 2.5, px: 4, textAlign: "center", background: "#fafbfc" }}>
          <Typography sx={{ fontSize: "13px", color: "#475569" }}>
            Đã có tài khoản?{" "}
            <Link href={CLIENT_PATH.LOGIN} style={{ color: "#0068FF", textDecoration: "none", fontWeight: 600 }}>
              Đăng nhập ngay
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
