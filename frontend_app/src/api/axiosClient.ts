import axios from "axios";
import * as SecureStore from "expo-secure-store";

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || "http://192.168.2.39:8080/api/v1";

const axiosClient = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add Interceptor to attach Access Token
axiosClient.interceptors.request.use(
  async (config) => {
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
        const refreshToken = await SecureStore.getItemAsync("refresh_token");
        if (!refreshToken) {
          throw new Error("No refresh token");
        }

        // Call backend to refresh
        const res = await axios.post(`${BASE_URL}/auth/refresh-token`, {
          refreshToken,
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
        await SecureStore.deleteItemAsync("refresh_token");
        
        // Call logout in Zustand auth store
        try {
          const { useAuthStore } = await import("@/src/store/useAuthStore");
          useAuthStore.getState().logout();
        } catch (e) {
          console.error("Failed to call logout:", e);
        }
        
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  },
);

export default axiosClient;
