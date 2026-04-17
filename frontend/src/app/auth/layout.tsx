"use client";
import React from 'react';
import { Box, Typography } from '@mui/material';

export default function AuthLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <Box sx={{
            minHeight: "100vh",
            display: "flex",
            bgcolor: "#e8eff5", // Very light Zalo blue gray
            alignItems: "center",
            justifyContent: "center",
            p: { xs: 0, md: 4 }
        }}>
            {/* Main Auth Card */}
            <Box sx={{
                width: "100%",
                maxWidth: 1000,
                height: { xs: "100vh", md: "80vh" },
                minHeight: { xs: "100vh", md: 600 },
                display: "flex",
                bgcolor: "#ffffff",
                borderRadius: { xs: 0, md: "24px" },
                boxShadow: { xs: "none", md: "0 20px 60px rgba(0,0,0,0.12)" },
                overflow: "hidden"
            }}>
                {/* Left Side Branding (Hidden on mobile) */}
                <Box sx={{
                    flex: 1,
                    display: { xs: "none", md: "flex" },
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    backgroundImage: "url('/auth-bg.png')",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    position: "relative",
                    p: 4
                }}>
                    <Box sx={{
                        position: "absolute",
                        inset: 0,
                        background: "linear-gradient(to top, rgba(0, 104, 255, 0.8), rgba(0, 82, 204, 0.3))",
                        zIndex: 1
                    }} />
                    <Box sx={{ position: "relative", zIndex: 2, textAlign: "center" }}>
                        <Typography sx={{ 
                            color: "white", 
                            fontSize: { xs: 28, md: 36 }, 
                            fontWeight: 700, 
                            fontFamily: 'var(--font-roboto), "Roboto", "Helvetica", "Arial", sans-serif',
                            mb: 2,
                            textShadow: "0 4px 20px rgba(0,0,0,0.3)",
                            lineHeight: 1.3
                        }}>
                            Kết nối trọn vẹn<br />Yêu thương đong đầy
                        </Typography>
                        <Typography sx={{ 
                            color: "rgba(255,255,255,0.9)", 
                            fontSize: 16,
                            fontWeight: 500,
                            maxWidth: 320,
                            mx: "auto",
                            textShadow: "0 2px 10px rgba(0,0,0,0.2)"
                        }}>
                            Nhắn tin, gọi video, chia sẻ khoảnh khắc cùng bạn bè
                        </Typography>
                    </Box>
                </Box>

                {/* Right Side Form content */}
                <Box sx={{
                    width: { xs: "100%", md: 450 },
                    display: "flex",
                    flexDirection: "column",
                    bgcolor: "white",
                    overflowY: "auto"
                }}>
                    {children}
                </Box>
            </Box>
        </Box>
    );
}
