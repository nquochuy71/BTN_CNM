import { UserLoginType } from "@/types/account";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deleteCookie } from "cookies-next";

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

      setAccessToken: (token) => set({ accessToken: token }),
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
      version: 2,
      migrate: (persistedState) => {
        const state = persistedState as Partial<AuthState>;
        return {
          user: state.user ?? null,
          sessionId: state.sessionId ?? null,
          loginNonce: state.loginNonce ?? null,
          isAuthenticated: Boolean(state.isAuthenticated && state.user),
        };
      },
      partialize: (state) => ({
        user: state.user,
        sessionId: state.sessionId,
        loginNonce: state.loginNonce,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);

