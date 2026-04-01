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

    if (!firstName || !lastName || !phone || !email || !password || !confirmPassword) {
      toast.error("Vui lòng nhập đầy đủ thông tin");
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
        firstName, lastName, phone, email, password, confirmPassword,
      });

      if (response.data) {
        const data = response.data;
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

  const isFormValid = firstName && lastName && phone && email && password && confirmPassword;

  const inputSx = {
    "& .MuiOutlinedInput-root": {
      borderRadius: "8px",
      "& fieldset": { borderColor: "#ddd" },
      "&:hover fieldset": { borderColor: "#0068FF" },
      "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
    },
    "& .MuiInputBase-input": {
      py: 1.5, px: 1.5, fontSize: "14px",
      "&::placeholder": { color: "#999", opacity: 1 },
    },
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #0068FF 0%, #0093E9 50%, #80D0C7 100%)",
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
          borderRadius: "12px",
          boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            background: "linear-gradient(135deg, #0068FF, #0050cc)",
            py: 3,
            px: 4,
            textAlign: "center",
          }}
        >
          <Typography
            sx={{
              fontSize: "42px",
              fontWeight: 800,
              color: "white",
              fontFamily: "'Helvetica Neue', Arial, sans-serif",
              letterSpacing: "-1px",
            }}
          >
            Zalo
          </Typography>
          <Typography sx={{ fontSize: "14px", color: "rgba(255,255,255,0.85)", mt: 0.5 }}>
            Đăng ký tài khoản Zalo
          </Typography>
          <Typography sx={{ fontSize: "13px", color: "rgba(255,255,255,0.65)", mt: 0.3 }}>
            để kết nối với bạn bè và gia đình
          </Typography>
        </Box>

        {/* Form */}
        <Box sx={{ p: 4 }}>
          <form onSubmit={handleSign}>
            <Stack spacing={2}>
              {/* Họ + Tên */}
              <Stack direction="row" spacing={2}>
                <TextField placeholder="Họ" value={firstName} onChange={(e) => setFirstName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
                <TextField placeholder="Tên" value={lastName} onChange={(e) => setLastName(e.target.value)} fullWidth variant="outlined" size="small" disabled={loading} sx={inputSx} />
              </Stack>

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
                      <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small" sx={{ color: "#666" }}>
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
                      <IconButton onClick={() => setShowConfirm(!showConfirm)} edge="end" size="small" sx={{ color: "#666" }}>
                        {showConfirm ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={inputSx}
              />

              {/* Terms */}
              <Typography sx={{ fontSize: "12px", color: "#666", textAlign: "center", lineHeight: 1.5 }}>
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
                  py: 1.3,
                  fontSize: "14px",
                  fontWeight: 600,
                  textTransform: "none",
                  borderRadius: "8px",
                  background: "linear-gradient(135deg, #0068FF, #0050cc)",
                  "&:hover": { background: "linear-gradient(135deg, #0050cc, #003da5)" },
                  "&:disabled": { background: "#cce0ff", color: "white" },
                }}
              >
                {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Đăng ký"}
              </Button>
            </Stack>
          </form>
        </Box>

        {/* Footer */}
        <Box sx={{ borderTop: "1px solid #e5e7eb", py: 2.5, px: 4, textAlign: "center", background: "#fafafa" }}>
          <Typography sx={{ fontSize: "13px", color: "#333" }}>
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
