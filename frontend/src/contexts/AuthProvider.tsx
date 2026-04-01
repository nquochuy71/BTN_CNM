"use client";
import { useAuthStore } from "@/stores/useAuthStore";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import axiosInstance from "@/config/axios";
import { CLIENT_PATH } from "@/constants/paths";

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, setUser, logout, setLoading, setAccessToken, accessToken, sessionId } = useAuthStore();

    useEffect(() => {
        const fetchAccount = async () => {
            if (typeof window === "undefined") return;
            // Nếu đã có user trong store và có access token thì không fetch lại
            if (user !== null && accessToken !== null) {
                setLoading(false);
                return;
            }

            // Nếu có sessionId nhưng không có accessToken → thử refresh
            if (sessionId && !accessToken) {
                setLoading(true);
                try {
                    const res = await axiosInstance.post("/auth/refresh-token", { sessionId });

                    if (res.status === 200 || res.status === 201) {
                        const data = res.data?.data || res.data;

                        if (data?.access_token) {
                            setAccessToken(data.access_token);

                            if (data.payload) {
                                setUser({
                                    id: data.payload._id,
                                    username: data.payload.username,
                                    fullName: data.payload.fullname,
                                    email: data.payload.email,
                                    avatar: data.payload.avatar,
                                    role: data.payload.role,
                                    gender: data.payload.gender,
                                });
                            }

                            if (pathname === CLIENT_PATH.LOGIN) {
                                router.replace(CLIENT_PATH.HOME);
                            }
                        }
                    }
                } catch (error: any) {
                    if (error.response?.status !== 401) {
                        console.error("Failed to refresh token:", error);
                    }
                    logout();
                    if (pathname.startsWith("/") && !pathname.startsWith("/auth")) {
                        router.replace(CLIENT_PATH.LOGIN);
                    }
                } finally {
                    setLoading(false);
                }
                return;
            }

            // Không có sessionId → chưa đăng nhập
            if (!sessionId) {
                setLoading(false);
                if (pathname.startsWith("/") && !pathname.startsWith("/auth")) {
                    // Không redirect trang chủ "/" sang login 
                    if (pathname !== "/") {
                        router.replace(CLIENT_PATH.LOGIN);
                    }
                }
                return;
            }

            setLoading(false);
        };

        fetchAccount();
    }, [router, pathname, user, setUser, logout, setLoading, setAccessToken, accessToken, sessionId]);

    return <>{children}</>;
}
