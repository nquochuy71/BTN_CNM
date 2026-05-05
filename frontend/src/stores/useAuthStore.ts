import { UserLoginType } from "@/types/account";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { setCookie, deleteCookie } from "cookies-next";

interface AuthState {
  user: UserLoginType | null;
  isAuthenticated: boolean;
  accessToken?: string | null;
  sessionId?: string | null;
  loginNonce?: string | null;
  isLoading: boolean;
  setUser: (user: UserLoginType | null) => void;
  updateUser: (data: Partial<UserLoginType>) => void;
  setAccessToken: (token: string | null) => void;
  setSessionId: (sessionId: string | null) => void;
  setLoginNonce: (nonce: string | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      isLoading: true,
      accessToken: null,
      sessionId: null,
      loginNonce: null,

      setAccessToken: (token) => {
        set({ accessToken: token });
        if (token) {
          setCookie("accessToken", token, { maxAge: 60 * 60 });
          setCookie("access_token", token, { maxAge: 60 * 60 });
        } else {
          deleteCookie("accessToken");
          deleteCookie("access_token");
        }
      },
      setSessionId: (sessionId) => set({ sessionId }),
      setLoginNonce: (loginNonce) => set({ loginNonce }),

      setUser: (user) =>
        set({
          user,
          isAuthenticated: !!user,
          isLoading: false,
        }),

      updateUser: (data) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...data } : null,
        })),

      setLoading: (loading) => set({ isLoading: loading }),

      logout: () => {
        deleteCookie("accessToken");
        deleteCookie("access_token");
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          accessToken: null,
          sessionId: null,
          loginNonce: null,
        });
      },
    }),
    {
      name: "auth-storage",
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        sessionId: state.sessionId,
        loginNonce: state.loginNonce,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);

