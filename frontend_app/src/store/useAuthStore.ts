import * as SecureStore from "expo-secure-store";

import { create } from "zustand";
import { chatDB } from "../db/database";
import authService from "../services/authService";
import { chatSocket } from "../socket/chat.socket";
import { LoginResponse, SignUpRequest, User } from "../types/auth";

const SESSION_EXPIRED_CODE = "SESSION_EXPIRED";

const isSessionExpiredError = (error: any) => {
  if (!error) return false;
  if (error.code === SESSION_EXPIRED_CODE) return true;

  const status = error?.response?.status;
  if (status === 401) return true;

  if (status === 400) {
    const rawMessage = error?.response?.data?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(" ")
      : String(rawMessage || "");

    if (message.toLowerCase().includes("session")) {
      return true;
    }
  }

  return false;
};

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  login: (phone: string, password: string) => Promise<void>;
  signup: (data: SignUpRequest) => Promise<void>;
  setAuth: (data: LoginResponse) => Promise<void>;
  setTokens: (access_token: string, sessionId: string) => Promise<void>;
  logout: () => Promise<void>;
  loadUser: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  login: async (phone: string, password: string) => {
    set({ error: null, isLoading: true });
    try {
      const response = await authService.login(phone, password);

      // MFA challenge required - don't set auth, throw special error with data
      if (response.requireMfa) {
        set({ isLoading: false });
        const err: any = new Error("MFA_REQUIRED");
        err.mfaData = response;
        throw err;
      }

      // Self-blocked account - throw special error with data
      if ((response as any).selfBlocked) {
        set({ isLoading: false });
        const err: any = new Error("ACCOUNT_LOCKED");
        err.lockData = response;
        throw err;
      }

      await set({ user: response.user, isAuthenticated: true });

      // Save access_token + sessionId
      await SecureStore.setItemAsync("access_token", response.access_token);
      await SecureStore.setItemAsync("session_id", response.sessionId);
    } catch (error: any) {
      if (error.message === "MFA_REQUIRED") {
        throw error; // re-throw MFA signal
      }
      const message =
        error?.response?.data?.message || error?.message || "Đăng nhập thất bại";
      const errorMsg =
        typeof message === "string"
          ? message
          : Array.isArray(message)
            ? message[0]
            : "Đăng nhập thất bại";
      set({ error: errorMsg, isAuthenticated: false });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  signup: async (data: SignUpRequest) => {
    set({ error: null, isLoading: true });
    try {
      const response = await authService.signup(data);

      // Save access_token + sessionId
      await SecureStore.setItemAsync("access_token", response.access_token);
      await SecureStore.setItemAsync("session_id", response.sessionId);

      set({
        isAuthenticated: true,
        user: response.user,
        error: null,
      });
    } catch (error: any) {
      const message =
        error?.response?.data?.message || error?.message || "Đăng ký thất bại";
      const errorMsg =
        typeof message === "string"
          ? message
          : Array.isArray(message)
            ? message[0]
            : "Đăng ký thất bại";
      set({ error: errorMsg, isAuthenticated: false });
      throw error;
    } finally {
      set({ isLoading: false });
    }
  },

  setAuth: async (data: LoginResponse) => {
    try {
      if (!data.access_token || !data.sessionId) {
        throw new Error("Missing access_token or sessionId in login response");
      }
      await SecureStore.setItemAsync("access_token", data.access_token);
      await SecureStore.setItemAsync("session_id", data.sessionId);
      set({ user: data.user, isAuthenticated: true });

      const userId = data.user?._id;
      if (userId) {
        chatSocket.connect(userId, data.access_token);
      }
    } catch (error) {
      console.error("Error setting auth:", error);
      throw error;
    }
  },

  setTokens: async (access_token: string, sessionId: string) => {
    try {
      if (!access_token || !sessionId) {
        throw new Error("Missing access_token or sessionId");
      }
      await SecureStore.setItemAsync("access_token", access_token);
      await SecureStore.setItemAsync("session_id", sessionId);
    } catch (error) {
      console.error("Error setting tokens:", error);
      throw error;
    }
  },

  logout: async () => {
    try {
      console.log("[AuthStore] Starting logout...");

      // Disconnect socket first
      chatSocket.disconnect();

      // ✅ Wait cho database queue xong trước khi logout
      const queueEmpty = await chatDB.waitQueueUntilEmpty(5000);
      if (!queueEmpty) {
        console.warn(
          "[AuthStore] Database queue did not empty within 5s, but continuing logout",
        );
      }

      // Clear queue để release resources
      chatDB.clearQueue();

      // ✅ Gọi backend xóa Redis session
      const sessionId = await SecureStore.getItemAsync("session_id");
      if (sessionId) {
        try {
          await authService.logout(sessionId);
        } catch (e) {
          console.warn("[AuthStore] Backend logout failed:", e);
        }
      }

      // Xóa tokens
      await SecureStore.deleteItemAsync("access_token");
      await SecureStore.deleteItemAsync("session_id");

      set({ user: null, isAuthenticated: false });
      console.log("[AuthStore] Logout completed");
    } catch (error) {
      console.error("[AuthStore] Error during logout:", error);
    }
    set({ user: null, isAuthenticated: false, error: null, isLoading: false });
  },

  loadUser: async () => {
    set({ isLoading: true });
    try {
      // 1. Try to read access_token from SecureStore
      const accessToken = await SecureStore.getItemAsync("access_token");

      // 1. Nếu không có token → logout
      if (!accessToken) {
        console.log("No access token found in SecureStore");
        set({ user: null, isAuthenticated: false });
        return;
      }

      // 2. Có token → gọi profile
      try {
        const axiosClient = require("../api/axiosClient").default;
        const response = await axiosClient.get("/account/profile");

        const userData = response.data?.data || response.data || response;

        set({ user: userData, isAuthenticated: true });
        console.log("Profile loaded successfully:", userData);

        // 🔥 QUAN TRỌNG: connect socket cho chat
        if (userData?._id) {
          chatSocket.connect(userData._id, accessToken);
        }
      } catch (profileError: any) {
        if (isSessionExpiredError(profileError)) {
          console.log("[AuthStore] Session expired, redirecting to login");
          set({
            user: null,
            isAuthenticated: false,
            error:
              profileError?.userMessage ||
              "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
          });
        } else {
          console.error("Failed to fetch profile:", profileError?.message);
          set({ user: null, isAuthenticated: false });
        }
      }
    } catch (error) {
      if (isSessionExpiredError(error)) {
        console.log("[AuthStore] Session expired during bootstrap");
        set({
          user: null,
          isAuthenticated: false,
          error:
            (error as any)?.userMessage ||
            "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        });
      } else {
        console.error("Error in loadUser:", error);
        set({ user: null, isAuthenticated: false });
      }
    } finally {
      set({ isLoading: false });
    }
  },

  clearError: () => {
    set({ error: null });
  },
}));
