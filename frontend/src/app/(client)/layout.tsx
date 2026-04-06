"use client";
import React, { useEffect } from "react";
import Header from "@/components/home/Header";
import Sidebar from "@/components/home/Sidebar";
import RightSidebar from "@/components/home/RightSidebar";
import { Box } from "@mui/material";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/useAuthStore";
import { CLIENT_PATH } from "@/constants/paths";

export default function ClientLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { user, isAuthenticated } = useAuthStore();
    const isChat = pathname?.startsWith('/chat');
    const isReels = pathname?.startsWith('/reels');
    const isFriends = pathname?.startsWith('/friends');
    const isProfile = pathname?.startsWith('/profile');
    const isGroups = pathname?.startsWith('/groups');
    const isSettins = pathname?.startsWith('/settings');

    // Guard: redirect to verify-email if not verified (unless skipped)
    useEffect(() => {
        const skipped = typeof window !== 'undefined' ? sessionStorage.getItem('skipEmailVerification') === 'true' : false;
        if (isAuthenticated && user && user.emailVerified === false && !skipped) {
            router.replace(CLIENT_PATH.VERIFY_EMAIL);
        }
    }, [isAuthenticated, user, router]);


    // If it's a standalone page like Chat or Reels (full screen), just render children
    if (isChat || isReels || isFriends || isProfile || isGroups || isSettins) {
        return <>{children}</>;
    }

    return (
        <Box sx={{ bgcolor: 'background.default', minHeight: '100vh' }}>
            <Header />
            <Box sx={{ display: 'flex', pt: '56px', justifyContent: 'space-between' }}>
                <Sidebar />
                <Box
                    sx={{
                        flex: 1,
                        ml: { xs: 0, md: '280px' },
                        mr: { xs: 0, lg: '280px' },
                        minWidth: 0,
                    }}
                >
                    {children}
                </Box>
                <RightSidebar />
            </Box>
        </Box>
    );
}
