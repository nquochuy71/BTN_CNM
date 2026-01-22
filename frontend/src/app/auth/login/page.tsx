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

export default function LoginPage() {
  const [username, setUsername] = useState("xuanho");
  const [password, setPassword] = useState("123");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { setUser, setAccessToken } = useAuthStore();

  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username || !password) {
      toast.error("Vui lòng nhập đầy đủ thông tin");
      return;
    }

    setLoading(true);

    try {
      const response = await authService.login({ username, password });

      if (response.data?.payload) {
        const userData = {
          id: response.data.payload._id,
          username: response.data.payload.username,
          fullName: response.data.payload.fullname,
          role: response.data.payload.role,
          gender: response.data.payload.gender,
          email: response.data.payload.email,
          avatar: response.data.payload.avatar,
        };

        setAccessToken(response.data.access_token);
        setUser(userData);

        toast.success(`Xin chào ${response.data.payload.fullname}! Đăng nhập thành công!`);
        router.push(CLIENT_PATH.HOME);
      }
    } catch {
      const errorMessage = "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.";
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: "#f0f2f5",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 2,
      }}
    >
      {/* Main Container */}
      <Box
        sx={{
          width: "100%",
          maxWidth: 420,
          background: "white",
          borderRadius: "8px",
          border: "1px solid #0068FF",
          boxShadow: "0 2px 8px rgba(0,104,255,0.08)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <Box
          sx={{
            background: "white",
            borderBottom: "1px solid #e5e7eb",
            py: 3,
            px: 4,
            textAlign: "center",
          }}
        >
          {/* Zalo Logo */}
          <Typography
            sx={{
              fontSize: "40px",
              fontWeight: 700,
              color: "#0068FF",
              fontFamily: "'Helvetica Neue', Arial, sans-serif",
              letterSpacing: "-1px",
              mb: 1,
            }}
          >
            Zalo
          </Typography>
          <Typography
            sx={{
              fontSize: "14px",
              color: "#333",
            }}
          >
            Đăng nhập tài khoản Zalo
          </Typography>
          <Typography
            sx={{
              fontSize: "13px",
              color: "#666",
              mt: 0.5,
            }}
          >
            để kết nối với ứng dụng Zalo Web
          </Typography>
        </Box>

        {/* Form */}
        <Box sx={{ p: 4 }}>
          <form onSubmit={handleLogin}>
            <Stack spacing={2.5}>
              {/* Username Input */}
              <TextField
                placeholder="Tên đăng nhập"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                fullWidth
                variant="outlined"
                size="small"
                disabled={loading}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    borderRadius: "6px",
                    background: "#fff",
                    "& fieldset": {
                      borderColor: "#ddd",
                    },
                    "&:hover fieldset": {
                      borderColor: "#0068FF",
                    },
                    "&.Mui-focused fieldset": {
                      borderColor: "#0068FF",
                      borderWidth: "1px",
                    },
                  },
                  "& .MuiInputBase-input": {
                    py: 1.5,
                    px: 1.5,
                    fontSize: "14px",
                    color: "#333",
                    "&::placeholder": {
                      color: "#999",
                      opacity: 1,
                    },
                  },
                }}
              />

              {/* Password Input */}
              <TextField
                type={showPassword ? "text" : "password"}
                placeholder="Mật khẩu"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
                variant="outlined"
                size="small"
                disabled={loading}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        disabled={loading}
                        size="small"
                        sx={{ color: "#666" }}
                      >
                        {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={{
                  "& .MuiOutlinedInput-root": {
                    borderRadius: "6px",
                    background: "#fff",
                    "& fieldset": {
                      borderColor: "#ddd",
                    },
                    "&:hover fieldset": {
                      borderColor: "#0068FF",
                    },
                    "&.Mui-focused fieldset": {
                      borderColor: "#0068FF",
                      borderWidth: "1px",
                    },
                  },
                  "& .MuiInputBase-input": {
                    py: 1.5,
                    px: 1.5,
                    fontSize: "14px",
                    color: "#333",
                    "&::placeholder": {
                      color: "#999",
                      opacity: 1,
                    },
                  },
                }}
              />

              {/* Login Button */}
              <Button
                type="submit"
                variant="contained"
                fullWidth
                disabled={loading || !username || !password}
                sx={{
                  py: 1.3,
                  fontSize: "14px",
                  fontWeight: 600,
                  textTransform: "none",
                  borderRadius: "6px",
                  background: "#0068FF",
                  color: "white",
                  boxShadow: "none",
                  "&:hover": {
                    background: "#0057d4",
                    boxShadow: "none",
                  },
                  "&:disabled": {
                    background: "#cce0ff",
                    color: "white",
                  },
                }}
              >
                {loading ? (
                  <CircularProgress size={20} sx={{ color: "white" }} />
                ) : (
                  "Đăng nhập"
                )}
              </Button>

              {/* Forgot Password Link */}
              <Box sx={{ textAlign: "center" }}>
                <Link
                  href={CLIENT_PATH.FORGOT_PASSWORD || "#"}
                  style={{
                    color: "#0068FF",
                    textDecoration: "none",
                    fontSize: "13px",
                  }}
                >
                  Quên mật khẩu?
                </Link>
              </Box>
            </Stack>
          </form>
        </Box>

        {/* Footer */}
        <Box
          sx={{
            borderTop: "1px solid #e5e7eb",
            py: 2.5,
            px: 4,
            textAlign: "center",
            background: "#fafafa",
          }}
        >
          <Typography
            sx={{
              fontSize: "13px",
              color: "#333",
            }}
          >
            Chưa có tài khoản?{" "}
            <Link
              href={CLIENT_PATH.REGISTER}
              style={{
                color: "#0068FF",
                textDecoration: "none",
                fontWeight: 600,
              }}
            >
              Đăng ký ngay
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
