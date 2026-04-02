"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Stack,
  IconButton,
  InputAdornment,
  CircularProgress,
  Tabs,
  Tab,
} from "@mui/material";
import {
  Visibility,
  VisibilityOff,
  PhoneAndroid,
  QrCode2,
} from "@mui/icons-material";
import { QRCodeSVG } from "qrcode.react";
import { authService } from "@/services/auth.service";
import { LoginResponseData } from "@/types/auth";
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState(0);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // QR state
  const [qrUuid, setQrUuid] = useState<string | null>(null);
  const [qrStatus, setQrStatus] = useState<string>("LOADING");
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { setUser, setAccessToken, setSessionId } = useAuthStore();
  const router = useRouter();

  const generateQR = useCallback(async () => {
    try {
      setQrStatus("LOADING");
      const res = await authService.generateQR();
      if (res.data?.uuid) {
        setQrUuid(res.data.uuid);
        setQrStatus("PENDING");
      } else {
        console.error("No UUID in response", res);
        setQrStatus("ERROR");
      }
    } catch (err) {
      console.error("Failed to generate QR", err);
      setQrStatus("ERROR");
    }
  }, []);

  const handleLoginSuccess = useCallback(async (data: LoginResponseData) => {
    // Save cookies via Next.js API route (sessionId is httpOnly)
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

    toast.success(`Xin chào ${data.payload?.fullname}! Đăng nhập thành công!`);
    router.push(CLIENT_PATH.HOME);
  }, [setAccessToken, setSessionId, setUser, router]);

  useEffect(() => {
    if (activeTab !== 0 || !qrUuid || (qrStatus !== "PENDING" && qrStatus !== "SCANNED")) return;

    pollingRef.current = setInterval(async () => {
      try {
        const res = await authService.getQRStatus(qrUuid);
        if (res.data?.status === "CONFIRMED") {
          clearInterval(pollingRef.current!);
          setQrStatus("CONFIRMED");
          const loginRes = await authService.loginByQR(qrUuid);
          if (loginRes.data) {
            handleLoginSuccess(loginRes.data);
          }
        } else if (res.data?.status === "SCANNED" && res.data?.secureUuid) {
          clearInterval(pollingRef.current!);
          setQrUuid(res.data.secureUuid);
          setQrStatus("SCANNED");
          toast.success("Đã quét thành công, vui lòng giữ nguyên camera");
        } else if (res.data?.status === "EXPIRED" || res.data?.status === undefined) {
          clearInterval(pollingRef.current!);
          setQrStatus("EXPIRED");
        }
      } catch {
        // ignore polling errors
      }
    }, 2000);

    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [activeTab, qrUuid, qrStatus, handleLoginSuccess]);

  useEffect(() => {
    if (activeTab === 0) {
      generateQR();
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [activeTab, generateQR]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!identifier || !password) {
      toast.error("Vui lòng nhập đầy đủ thông tin");
      return;
    }

    setLoading(true);
    try {
      const response = await authService.login({ phone: identifier, password });
      if (response.data) {
        handleLoginSuccess(response.data);
      }
    } catch {
      toast.error("Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
    }
  };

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
          maxWidth: 420,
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
            Đăng nhập tài khoản Zalo
          </Typography>
          <Typography sx={{ fontSize: "12px", color: "rgba(255,255,255,0.6)", mt: 0.3 }}>
            để kết nối với ứng dụng Zalo Web
          </Typography>
        </Box>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          variant="fullWidth"
          sx={{
            borderBottom: "1px solid #f0f0f0",
            "& .MuiTab-root": {
              textTransform: "none",
              fontSize: "13px",
              fontWeight: 600,
              color: "#9ca3af",
              py: 1.5,
              "&.Mui-selected": { color: "#0068FF" },
            },
            "& .MuiTabs-indicator": {
              backgroundColor: "#0068FF",
              height: 2.5,
              borderRadius: "2px 2px 0 0",
            },
          }}
        >
          <Tab icon={<QrCode2 sx={{ fontSize: 18 }} />} iconPosition="start" label="VỚI MÃ QR" />
          <Tab icon={<PhoneAndroid sx={{ fontSize: 18 }} />} iconPosition="start" label="VỚI TÀI KHOẢN" />
        </Tabs>

        {/* Tab Content */}
        <Box sx={{ p: 4, minHeight: 300 }}>
          {activeTab === 0 && (
            <Stack spacing={2.5} alignItems="center">
              <Box
                sx={{
                  width: 200,
                  height: 200,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "2px solid #e5e7eb",
                  borderRadius: "16px",
                  position: "relative",
                  overflow: "hidden",
                  bgcolor: "#fafbfc",
                }}
              >
                {qrStatus === "LOADING" && <CircularProgress size={30} sx={{ color: "#0068FF" }} />}
                {qrStatus === "PENDING" && qrUuid && (
                  <QRCodeSVG
                    value={`zalo-qr-login:${qrUuid}`}
                    size={180}
                    level="M"
                    includeMargin={false}
                  />
                )}
                {qrStatus === "SCANNED" && qrUuid && (
                  <QRCodeSVG
                    value={`zalo-qr-secure:${qrUuid}`}
                    size={180}
                    level="M"
                    includeMargin={false}
                  />
                )}
                {qrStatus === "EXPIRED" && (
                  <Stack alignItems="center" spacing={1}>
                    <Typography sx={{ fontSize: "13px", color: "#9ca3af" }}>Mã QR đã hết hạn</Typography>
                    <Button size="small" variant="outlined" onClick={generateQR} sx={{ borderRadius: 2, textTransform: "none", fontSize: 12 }}>
                      Tạo lại
                    </Button>
                  </Stack>
                )}
                {qrStatus === "CONFIRMED" && (
                  <Stack alignItems="center" spacing={1}>
                    <CircularProgress size={24} sx={{ color: "#0068FF" }} />
                    <Typography sx={{ fontSize: "13px", color: "#0068FF" }}>Đang đăng nhập...</Typography>
                  </Stack>
                )}
                {qrStatus === "ERROR" && (
                  <Stack alignItems="center" spacing={1}>
                    <Typography sx={{ fontSize: "13px", color: "#ef4444" }}>Lỗi kết nối</Typography>
                    <Button size="small" variant="outlined" color="error" onClick={generateQR} sx={{ borderRadius: 2, textTransform: "none", fontSize: 12 }}>
                      Thử lại
                    </Button>
                  </Stack>
                )}
              </Box>

              <Typography sx={{ fontSize: "14px", fontWeight: 600, color: "#1e293b", textAlign: "center" }}>
                Quét mã để đăng nhập
              </Typography>
              <Stack spacing={0.5} sx={{ textAlign: "center" }}>
                <Typography sx={{ fontSize: "13px", color: "#64748b" }}>
                  1. Mở ứng dụng <b>Zalo</b> trên điện thoại
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "#64748b" }}>
                  2. Chọn <b>Quét QR</b> và quét mã ở trên
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "#64748b" }}>
                  3. Xác nhận đăng nhập trên điện thoại
                </Typography>
              </Stack>
            </Stack>
          )}

          {activeTab === 1 && (
            <form onSubmit={handleLogin}>
              <Stack spacing={2.5}>
                <TextField
                  placeholder="Số điện thoại hoặc username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  fullWidth
                  variant="outlined"
                  size="small"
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
                  size="small"
                  disabled={loading}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => setShowPassword(!showPassword)}
                          edge="end"
                          size="small"
                          sx={{ color: "#9ca3af" }}
                        >
                          {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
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
                  disabled={loading || !identifier || !password}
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
                  {loading ? <CircularProgress size={20} sx={{ color: "white" }} /> : "Đăng nhập"}
                </Button>

                <Box sx={{ textAlign: "center" }}>
                  <Link href={CLIENT_PATH.FORGOT_PASSWORD || "#"} style={{ color: "#0068FF", textDecoration: "none", fontSize: "13px" }}>
                    Quên mật khẩu?
                  </Link>
                </Box>
              </Stack>
            </form>
          )}
        </Box>

        {/* Footer */}
        <Box
          sx={{
            borderTop: "1px solid #f0f0f0",
            py: 2.5,
            px: 4,
            textAlign: "center",
            background: "#fafbfc",
          }}
        >
          <Typography sx={{ fontSize: "13px", color: "#475569" }}>
            Chưa có tài khoản?{" "}
            <Link href={CLIENT_PATH.REGISTER} style={{ color: "#0068FF", textDecoration: "none", fontWeight: 600 }}>
              Đăng ký ngay
            </Link>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
