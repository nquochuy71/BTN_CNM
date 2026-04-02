"use client";
import { useAuthStore } from "@/stores/useAuthStore";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { CLIENT_PATH } from "@/constants/paths";

function getCookie(name: string): string | null {
    if (typeof document === "undefined") return null;
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const { user, setUser, logout, setLoading, setAccessToken, accessToken, setSessionId } = useAuthStore();

    useEffect(() => {
        const init = async () => {
            if (typeof window === "undefined") return;

            // Read cookies
            const cookieSessionId = getCookie("sessionId");
            const cookieAccessToken = getCookie("accessToken");

            // Already hydrated
            if (user !== null && accessToken !== null) {
                setLoading(false);
                return;
            }

            // Have session cookie but no access token → refresh
            if (cookieSessionId && !cookieAccessToken) {
                setLoading(true);
                try {
                    const res = await fetch("/api/auth/refresh", { method: "POST" });

                    if (res.ok) {
                        const data = await res.json();
                        setAccessToken(data.access_token);
                        setSessionId(cookieSessionId);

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
                    } else {
                        logout();
                        if (!pathname.startsWith("/auth") && pathname !== "/") {
                            router.replace(CLIENT_PATH.LOGIN);
                        }
                    }
                } catch {
                    logout();
                    if (!pathname.startsWith("/auth") && pathname !== "/") {
                        router.replace(CLIENT_PATH.LOGIN);
                    }
                } finally {
                    setLoading(false);
                }
                return;
            }

            // Have both cookies → hydrate store
            if (cookieSessionId && cookieAccessToken) {
                setAccessToken(cookieAccessToken);
                setSessionId(cookieSessionId);
                // User data will be in Zustand persist; if missing, profile fetch will populate
                setLoading(false);
                return;
            }

            // No session at all
            setLoading(false);
            if (!pathname.startsWith("/auth") && pathname !== "/") {
                router.replace(CLIENT_PATH.LOGIN);
            }
        };

        init();
    }, [router, pathname, user, setUser, logout, setLoading, setAccessToken, setSessionId, accessToken]);

    return <>{children}</>;
}
