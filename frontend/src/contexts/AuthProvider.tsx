"use client";
import { useAuthStore } from "@/stores/useAuthStore";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CLIENT_PATH } from "@/constants/paths";

const AUTH_PATHS = [
    CLIENT_PATH.LOGIN,
    "/auth/register",
    "/auth/forgot-password",
    "/auth/reset-password",
    "/auth/mfa-verify",
    "/auth/account-locked",
];

function isAuthPath(pathname: string) {
    return AUTH_PATHS.some((path) => pathname.startsWith(path));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const { setUser, logout, setLoading, setAccessToken, setSessionId, setLoginNonce } = useAuthStore();
    const [hydrated, setHydrated] = useState(false);

    // Wait for Zustand persist to finish hydrating from localStorage
    useEffect(() => {
        if (useAuthStore.persist.hasHydrated()) {
            setHydrated(true);
        }
        const unsub = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!hydrated) return;

        const init = async () => {
            const storeUser = useAuthStore.getState().user;
            const storeToken = useAuthStore.getState().accessToken;
            const storeSessionId = useAuthStore.getState().sessionId;

            // Store already has auth data from localStorage → done
            if (storeUser && storeToken) {
                const sessionRes = await fetch("/api/auth/session", {
                    method: "GET",
                    credentials: "same-origin",
                    cache: "no-store",
                });
                const sessionData = sessionRes.ok ? await sessionRes.json() : { hasSession: false };

                if (!sessionData.hasSession && storeSessionId) {
                    await fetch("/api/auth/session", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "same-origin",
                        body: JSON.stringify({
                            sessionId: storeSessionId,
                            accessToken: storeToken,
                        }),
                    });
                }

                setLoading(false);
                // If on login page with valid session, redirect to home
                if (pathname === CLIENT_PATH.LOGIN || pathname === "/auth/register") {
                    router.replace(CLIENT_PATH.HOME);
                }
                return;
            }

            // No store data → try refresh via server (httpOnly sessionId cookie)
            setLoading(true);
            try {
                const sessionRes = await fetch("/api/auth/session", {
                    method: "GET",
                    credentials: "same-origin",
                    cache: "no-store",
                });
                const sessionData = sessionRes.ok ? await sessionRes.json() : { hasSession: false };

                if (!sessionData.hasSession) {
                    logout();
                    if (!isAuthPath(pathname) && pathname !== "/") {
                        router.replace(CLIENT_PATH.LOGIN);
                    }
                    return;
                }

                const res = await fetch("/api/auth/refresh", {
                    method: "POST",
                    credentials: "same-origin",
                });
                if (res.ok) {
                    const data = await res.json();
                    setAccessToken(data.access_token);
                    setLoginNonce(data.loginNonce || null);

                    if (data.payload) {
                        setSessionId(data.payload._id);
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
                    if (pathname === CLIENT_PATH.LOGIN || pathname === "/auth/register") {
                        router.replace(CLIENT_PATH.HOME);
                    }
                } else {
                    if (res.status === 401 || res.status === 403) {
                        logout();
                        if (!isAuthPath(pathname) && pathname !== "/") {
                            router.replace(CLIENT_PATH.LOGIN);
                        }
                    }
                }
            } catch {
                logout();
                if (!isAuthPath(pathname) && pathname !== "/") {
                    router.replace(CLIENT_PATH.LOGIN);
                }
            } finally {
                setLoading(false);
            }
        };

        init();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hydrated]);

    return <>{children}</>;
}
