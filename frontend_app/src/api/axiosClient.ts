import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { API_CONFIG } from "../config/api.config";

const SESSION_EXPIRED_CODE = "SESSION_EXPIRED";

const createSessionExpiredError = (rawError: any) => {
  const error: any = new Error("SESSION_EXPIRED");
  error.code = SESSION_EXPIRED_CODE;
  error.userMessage = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  error.raw = rawError;
  return error;
};


const BASE_URL = API_CONFIG.API_BASE_URL;


const axiosClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
});

// Add Interceptor to attach Access Token
axiosClient.interceptors.request.use(
  async (config) => {
    const isFormDataPayload =
      typeof FormData !== "undefined" && config.data instanceof FormData;

    // Let React Native/Axios set multipart boundary automatically for FormData.
    if (isFormDataPayload && config.headers) {
      if (typeof (config.headers as any).delete === "function") {
        (config.headers as any).delete("Content-Type");
        (config.headers as any).delete("content-type");
      } else {
        delete (config.headers as any)["Content-Type"];
        delete (config.headers as any)["content-type"];
      }
    }

    const token = await SecureStore.getItemAsync("access_token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Add Interceptor to handle 401 & Refresh Token
axiosClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;

    // Skip refresh logic for auth endpoints (login, signup, refresh itself)
    const isAuthEndpoint =
      originalRequest.url?.includes("/auth/login") ||
      originalRequest.url?.includes("/auth/signup") ||
      originalRequest.url?.includes("/auth/refresh-token");

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;

      try {
        const sessionId = await SecureStore.getItemAsync("session_id");
        if (!sessionId) {
          throw new Error("No session_id");
        }

        // Call backend to refresh with sessionId
        const res = await axios.post(`${BASE_URL}/auth/refresh-token`, {
          sessionId,
        }, {
          timeout: 10000,
        });

        const { data } = res;
        const access_token = data?.access_token || data?.data?.access_token;

        if (access_token) {
          await SecureStore.setItemAsync("access_token", access_token);
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return axiosClient(originalRequest);
        }
      } catch (refreshError) {
        // If refresh fails, user must login again
        await SecureStore.deleteItemAsync("access_token");
        await SecureStore.deleteItemAsync("session_id");

        // Call logout in Zustand auth store
        try {
          const { useAuthStore } = await import("@/src/store/useAuthStore");
          await useAuthStore.getState().logout();
        } catch (e) {
          console.error("Failed to call logout:", e);
        }

        return Promise.reject(createSessionExpiredError(refreshError));
      }
    } else if (error.response?.status === 403) {
      const msg = error.response?.data?.message;
      if (msg && typeof msg === 'string' && msg.toLowerCase().includes('khóa')) {
        await SecureStore.deleteItemAsync("access_token");
        await SecureStore.deleteItemAsync("session_id");
        try {
          const { useAuthStore } = await import("@/src/store/useAuthStore");
          await useAuthStore.getState().logout();
        } catch (e) {
          console.error("Failed to call logout:", e);
        }
      }
    }
    return Promise.reject(error);
  },
);

export default axiosClient;
