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
import { useAuthStore } from "@/stores/useAuthStore";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { CLIENT_PATH } from "@/constants/paths";
import Link from "next/link";

export default function LoginPage() {
  const [activeTab, setActiveTab] = useState(0); // 0 = QR, 1 = Tài khoản
  const [phone, setPhone] = useState("");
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

  // Polling QR status
  useEffect(() => {
    if (activeTab !== 0 || !qrUuid || (qrStatus !== "PENDING" && qrStatus !== "SCANNED")) return;

    pollingRef.current = setInterval(async () => {
      try {
        const res = await authService.getQRStatus(qrUuid);
        if (res.data?.status === "CONFIRMED") {
          // QR đã được xác nhận từ mobile → login
          clearInterval(pollingRef.current!);
          setQrStatus("CONFIRMED");
          const loginRes = await authService.loginByQR(qrUuid);
          if (loginRes.data) {
            handleLoginSuccess(loginRes.data);
          }
        } else if ((res.data as any)?.status === "SCANNED" && (res.data as any)?.secureUuid) {
          // Mobile đã quét lần 1, chuyển qua mã QR bảo vệ (sống vài giây)
          clearInterval(pollingRef.current!);
          setQrUuid((res.data as any).secureUuid);
          setQrStatus("SCANNED"); // Chuyển sang trạng thái SCANNED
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
  }, [activeTab, qrUuid, qrStatus]);

  // Sinh QR khi chuyển sang tab QR
  useEffect(() => {
    if (activeTab === 0) {
      generateQR();
    }
    return () => {
      if (pollingRef.current) clearInterval(pollingRef.current);
    };
  }, [activeTab, generateQR]);

  const handleLoginSuccess = (data: any) => {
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
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!phone || !password) {
      toast.error("Vui lòng nhập đầy đủ thông tin");
      return;
    }

    setLoading(true);
    try {
      const response = await authService.login({ phone, password });
      if (response.data) {
        handleLoginSuccess(response.data);
      }
    } catch {
      toast.error("Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.");
    } finally {
      setLoading(false);
    }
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
          maxWidth: 420,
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
            Đăng nhập tài khoản Zalo
          </Typography>
          <Typography sx={{ fontSize: "13px", color: "rgba(255,255,255,0.65)", mt: 0.3 }}>
            để kết nối với ứng dụng Zalo Web
          </Typography>
        </Box>

        {/* Tabs */}
        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          variant="fullWidth"
          sx={{
            borderBottom: "1px solid #e5e7eb",
            "& .MuiTab-root": {
              textTransform: "none",
              fontSize: "13px",
              fontWeight: 600,
              color: "#666",
              py: 1.5,
              "&.Mui-selected": { color: "#0068FF" },
            },
            "& .MuiTabs-indicator": {
              backgroundColor: "#0068FF",
              height: 2,
            },
          }}
        >
          <Tab icon={<QrCode2 sx={{ fontSize: 18 }} />} iconPosition="start" label="VỚI MÃ QR" />
          <Tab icon={<PhoneAndroid sx={{ fontSize: 18 }} />} iconPosition="start" label="VỚI SỐ ĐIỆN THOẠI" />
        </Tabs>

        {/* Tab Content */}
        <Box sx={{ p: 4, minHeight: 300 }}>
          {/* ============ TAB QR ============ */}
          {activeTab === 0 && (
            <Stack spacing={2} alignItems="center">
              <Box
                sx={{
                  width: 200,
                  height: 200,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "2px solid #e5e7eb",
                  borderRadius: "12px",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {qrStatus === "LOADING" && <CircularProgress size={30} />}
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
                    <Typography sx={{ fontSize: "13px", color: "#999" }}>Mã QR đã hết hạn</Typography>
                    <Button size="small" variant="outlined" onClick={generateQR}>
                      Tạo lại
                    </Button>
                  </Stack>
                )}
                {qrStatus === "CONFIRMED" && (
                  <Stack alignItems="center" spacing={1}>
                    <CircularProgress size={24} />
                    <Typography sx={{ fontSize: "13px", color: "#0068FF" }}>Đang đăng nhập...</Typography>
                  </Stack>
                )}
                {qrStatus === "ERROR" && (
                  <Stack alignItems="center" spacing={1}>
                    <Typography sx={{ fontSize: "13px", color: "#f44" }}>Lỗi kết nối</Typography>
                    <Button size="small" variant="outlined" onClick={generateQR}>
                      Thử lại
                    </Button>
                  </Stack>
                )}
              </Box>

              <Typography sx={{ fontSize: "14px", fontWeight: 600, color: "#333", textAlign: "center" }}>
                Quét mã để đăng nhập
              </Typography>
              <Stack spacing={0.5} sx={{ textAlign: "center" }}>
                <Typography sx={{ fontSize: "13px", color: "#666" }}>
                  1. Mở ứng dụng <b>Zalo</b> trên điện thoại
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "#666" }}>
                  2. Chọn <b>Quét QR</b> và quét mã ở trên
                </Typography>
                <Typography sx={{ fontSize: "13px", color: "#666" }}>
                  3. Xác nhận đăng nhập trên điện thoại
                </Typography>
              </Stack>
            </Stack>
          )}

          {/* ============ TAB ĐĂNG NHẬP ============ */}
          {activeTab === 1 && (
            <form onSubmit={handleLogin}>
              <Stack spacing={2.5}>
                <TextField
                  placeholder="Số điện thoại"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  fullWidth
                  variant="outlined"
                  size="small"
                  disabled={loading}
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: "8px",
                      "& fieldset": { borderColor: "#ddd" },
                      "&:hover fieldset": { borderColor: "#0068FF" },
                      "&.Mui-focused fieldset": { borderColor: "#0068FF", borderWidth: "1.5px" },
                    },
                    "& .MuiInputBase-input": {
                      py: 1.5, px: 0.5, fontSize: "14px",
                      "&::placeholder": { color: "#999", opacity: 1 },
                    },
                  }}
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
                          sx={{ color: "#666" }}
                        >
                          {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }}
                  sx={{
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
                  }}
                />

                <Button
                  type="submit"
                  variant="contained"
                  fullWidth
                  disabled={loading || !phone || !password}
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
            borderTop: "1px solid #e5e7eb",
            py: 2.5,
            px: 4,
            textAlign: "center",
            background: "#fafafa",
          }}
        >
          <Typography sx={{ fontSize: "13px", color: "#333" }}>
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
