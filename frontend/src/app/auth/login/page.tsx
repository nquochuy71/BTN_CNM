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

  const { setUser, setAccessToken, setSessionId, setLoginNonce } = useAuthStore();
  const router = useRouter();

  const generateQR = useCallback(async () => {
    try {
      setQrStatus("LOADING");
      const res = await authService.generateQR();
      if (res.data?.uuid) {
        setQrUuid(res.data.uuid);
        setQrStatus("PENDING");
      } else {
        setQrStatus("ERROR");
      }
    } catch {
      setQrStatus("ERROR");
    }
  }, []);

  const handleLoginSuccess = useCallback(async (data: LoginResponseData) => {
    // Check if account is self-blocked
    if ((data as any).selfBlocked) {
      const blockedData = data as any;
      const expireAt = blockedData.selfBlockExpireAt ? encodeURIComponent(blockedData.selfBlockExpireAt) : '';
      const unlockToken = blockedData.unlockToken ? encodeURIComponent(blockedData.unlockToken) : '';
      router.push(`${CLIENT_PATH.ACCOUNT_LOCKED}?expireAt=${expireAt}&unlockToken=${unlockToken}`);
      return;
    }

    // Check MFA challenge first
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
          if (loginRes.data) handleLoginSuccess(loginRes.data);
        } else if (res.data?.status === "SCANNED" && res.data?.secureUuid) {
          clearInterval(pollingRef.current!);
          setQrUuid(res.data.secureUuid);
          setQrStatus("SCANNED");
          toast.success("Đã quét thành công, vui lòng giữ nguyên camera");
        } else if (res.data?.status === "EXPIRED" || res.data?.status === undefined) {
          clearInterval(pollingRef.current!);
          setQrStatus("EXPIRED");
        }
      } catch { /* ignore */ }
    }, 2000);
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [activeTab, qrUuid, qrStatus, handleLoginSuccess]);

  useEffect(() => {
    if (activeTab === 0) generateQR();
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [activeTab, generateQR]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) { toast.error("Vui lòng nhập đầy đủ thông tin"); return; }
    setLoading(true);
    try {
      const response = await authService.login({ phone: identifier, password });
      if (response.data) handleLoginSuccess(response.data);
    } catch (error: any) { 
      if (!error.response) {
        toast.error("Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin."); 
      }
    }
    finally { setLoading(false); }
  };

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
      py: 1.5,
      fontSize: "15px",
      color: "#111827",
      fontWeight: 500,
      "&::placeholder": { color: "#6b7280", opacity: 1 }
    }
  };

  return (
    <Box sx={{ width: "100%", flex: 1, display: "flex", flexDirection: "column" }}>
      {/* Container to restrict max width and center horizontally properly inside flex container */}
      <Box sx={{ width: "100%", maxWidth: 450, mx: "auto", flex: 1, display: "flex", flexDirection: "column" }}>

        {/* Header Tab Layout */}
        <Box sx={{ px: 4, pt: 5, pb: 2, textAlign: "center" }}>
          <Typography sx={{ fontSize: 24, fontWeight: 700, mb: 1, color: "#111827" }}>
            Đăng nhập Zalo
          </Typography>
          <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
            Kết nối với bạn bè và người thân
          </Typography>
        </Box>

        <Tabs
          value={activeTab}
          onChange={(_, val) => setActiveTab(val)}
          variant="fullWidth"
          sx={{
            mx: 4,
            borderBottom: "1px solid #e5e7eb",
            "& .MuiTab-root": {
              textTransform: "none", fontSize: 14, fontWeight: 600,
              color: "#6b7280", transition: "all 0.2s"
            },
            "& .Mui-selected": { color: "#0068ff" },
            "& .MuiTabs-indicator": { backgroundColor: "#0068ff", height: 2, borderRadius: "2px 2px 0 0" }
          }}
        >
          <Tab icon={<QrCode2 sx={{ fontSize: 20 }} />} iconPosition="start" label="Với mã QR" />
          <Tab icon={<PhoneAndroid sx={{ fontSize: 20 }} />} iconPosition="start" label="Với mật khẩu" />
        </Tabs>

        {/* Tab content area */}
        <Box sx={{ flex: 1, px: 4, py: 4 }}>
          {activeTab === 0 && (
            <Stack spacing={3} alignItems="center">
              <Box sx={{
                width: 220, height: 220,
                display: "flex", alignItems: "center", justifyContent: "center",
                border: "1px solid #e5e7eb", borderRadius: "16px",
                position: "relative", bgcolor: "#fff",
                boxShadow: "0 4px 20px rgba(0,0,0,0.04)"
              }}>
                {qrStatus === "LOADING" && <CircularProgress size={30} sx={{ color: "#0068ff" }} />}
                {qrStatus === "PENDING" && qrUuid && (
                  <QRCodeSVG value={`zalo-qr-login:${qrUuid}`} size={190} level="M" />
                )}
                {qrStatus === "SCANNED" && qrUuid && (
                  <QRCodeSVG value={`zalo-qr-secure:${qrUuid}`} size={190} level="M" opacity={0.3} />
                )}
                {qrStatus === "EXPIRED" && (
                  <Stack alignItems="center" spacing={1.5}>
                    <Typography sx={{ fontSize: 13, color: "#6b7280" }}>Mã QR hết hạn</Typography>
                    <Button variant="outlined" size="small" onClick={generateQR} sx={{ textTransform: "none", borderRadius: 8 }}>
                      Tạo mã mới
                    </Button>
                  </Stack>
                )}
                {qrStatus === "CONFIRMED" && (
                  <Stack alignItems="center" spacing={1.5}>
                    <CircularProgress size={24} sx={{ color: "#0068ff" }} />
                    <Typography sx={{ fontSize: 13, color: "#0068ff", fontWeight: 500 }}>Đang đăng nhập...</Typography>
                  </Stack>
                )}
                {qrStatus === "ERROR" && (
                  <Stack alignItems="center" spacing={1.5}>
                    <Typography sx={{ fontSize: 13, color: "#ef4444" }}>Lỗi kết nối</Typography>
                    <Button variant="outlined" color="error" size="small" onClick={generateQR} sx={{ textTransform: "none", borderRadius: 8 }}>
                      Thử lại
                    </Button>
                  </Stack>
                )}
              </Box>

              <Stack alignItems="center" spacing={1}>
                <Typography sx={{ fontSize: 15, fontWeight: 600, color: "#111827" }}>
                  Sử dụng ứng dụng Zalo để quét mã QR
                </Typography>
                <Typography sx={{ fontSize: 13, color: "#6b7280", textAlign: "center" }}>
                  Mở ứng dụng Zalo trên điện thoại của bạn<br />Chọn biểu tượng Quét QR
                </Typography>
              </Stack>
            </Stack>
          )}

          {activeTab === 1 && (
            <form onSubmit={handleLogin} style={{ width: "100%" }}>
              <Stack spacing={2.5}>
                <TextField
                  placeholder="Số điện thoại"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  fullWidth variant="outlined" disabled={loading}
                  sx={inputSx}
                />
                <TextField
                  type={showPassword ? "text" : "password"}
                  placeholder="Mật khẩu"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  fullWidth variant="outlined" disabled={loading}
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

                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                  <Link href={CLIENT_PATH.FORGOT_PASSWORD} style={{ textDecoration: "none" }}>
                    <Typography sx={{ fontSize: 14, color: "#0068ff", fontWeight: 500 }}>
                      Quên mật khẩu?
                    </Typography>
                  </Link>
                </Box>

                <Button
                  type="submit" variant="contained" fullWidth
                  disabled={loading || !identifier || !password}
                  sx={{
                    py: 1.5, fontSize: 15, fontWeight: 600, textTransform: "none", borderRadius: "10px",
                    bgcolor: "#0068ff",
                    boxShadow: "0 4px 12px rgba(0,104,255,0.2)",
                    "&:hover": { bgcolor: "#0052cc", boxShadow: "0 6px 16px rgba(0,104,255,0.3)" },
                    "&:disabled": { bgcolor: "#e2e8f0", color: "#64748b" }
                  }}
                >
                  {loading ? <CircularProgress size={24} sx={{ color: "white" }} /> : "Đăng nhập với Mật khẩu"}
                </Button>
              </Stack>
            </form>
          )}
        </Box>

        {/* Footer Area - Always at the bottom of the form container */}
        <Box sx={{ mt: "auto", py: 3, borderTop: "1px solid #f3f4f6", textAlign: "center", bgcolor: "#f9fafb" }}>
          <Typography sx={{ fontSize: 14, color: "#6b7280" }}>
            Chưa có tài khoản?{" "}
            <Link href={CLIENT_PATH.REGISTER} style={{ color: "#0068ff", textDecoration: "none", fontWeight: 600 }}>
              Đăng ký ngay
            </Link>
          </Typography>
        </Box>

      </Box>
    </Box>
  );
}
