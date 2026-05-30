import { CLIENT_PATH } from "@/constants/paths";
import { useAuthStore } from "@/stores/useAuthStore";
import axios, {
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { toast } from "sonner";

declare module "axios" {
  export interface AxiosRequestConfig {
    isSecure?: boolean;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

const baseURL = process.env.NEXT_PUBLIC_BACKEND_API_URL;

const instance = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

// Request interceptor: Add Bearer token from cookie or store
instance.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token =
      typeof window !== "undefined"
        ? getCookie("accessToken") || getCookie("access_token") || useAuthStore.getState().accessToken || ""
        : "";
    if (token && config.url !== "/auth/login" && config.url !== "/accounts/register") {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.isSecure && config.url) {
      config.url = `/secure${config.url}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let failedQueue: { resolve: (value?: unknown) => void; reject: (error: unknown) => void }[] = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) prom.reject(error);
    else prom.resolve(token);
  });
  failedQueue = [];
};

instance.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    if (error.response) {
      const status = error.response.status;
      const data = error.response.data as { message: string; code: number; data?: unknown };

      const isAuthEndpoint =
        originalRequest.url?.includes("/auth/login") ||
        originalRequest.url?.includes("/auth/signup") ||
        originalRequest.url?.includes("/auth/refresh-token") ||
        originalRequest.url?.includes("/api/auth/");

      if (status === 401 && !originalRequest._retry && !isAuthEndpoint) {
        originalRequest._retry = true;

        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((token) => {
              if (originalRequest.headers) {
                originalRequest.headers["Authorization"] = `Bearer ${token}`;
              }
              return instance(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        isRefreshing = true;

        try {
          // Use Next.js API route which reads httpOnly sessionId cookie
          const res = await fetch("/api/auth/refresh", {
            method: "POST",
            credentials: "same-origin",
          });

          if (!res.ok) {
            const refreshError = new Error("Refresh failed") as Error & { status?: number };
            refreshError.status = res.status;
            throw refreshError;
          }

          const refreshData = await res.json();
          const newAccessToken = refreshData.access_token as string;
          const userData = refreshData.payload as {
            _id: string; username: string; fullname: string;
            email?: string; avatar?: string; role?: string; gender?: string;
          } | undefined;

          // Update store
          useAuthStore.setState({
            accessToken: newAccessToken,
            loginNonce: refreshData.loginNonce ?? useAuthStore.getState().loginNonce,
            user: userData
              ? {
                id: userData._id,
                username: userData.username,
                fullName: userData.fullname,
                email: userData.email,
                avatar: userData.avatar,
                role: userData.role,
                gender: userData.gender,
              }
              : useAuthStore.getState().user,
          });

          processQueue(null, newAccessToken);

          if (originalRequest.headers) {
            originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
          }
          return instance(originalRequest);
        } catch (err) {
          processQueue(err, null);
          const refreshStatus = (err as { status?: number })?.status;
          const shouldClearSession = refreshStatus === 401 || refreshStatus === 403;

          if (shouldClearSession) {
            useAuthStore.setState({ accessToken: null, user: null, sessionId: null });
            fetch("/api/auth/session", { method: "DELETE" }).catch(() => { });

            toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
            if (typeof window !== "undefined") {
              window.location.href = CLIENT_PATH.LOGIN;
            }
          } else {
            toast.error("Không thể làm mới phiên đăng nhập. Vui lòng thử lại.");
          }
          return Promise.reject(err);
        } finally {
          isRefreshing = false;
        }
      }

      switch (status) {
        case 400:
          toast.error(
            Array.isArray(data.message) && data.message.length > 0
              ? data.message[0]
              : data.message || "Yêu cầu không hợp lệ (400)"
          );
          break;
        case 403:
          if (data.message && data.message.toLowerCase().includes('khóa')) {
            toast.error(data.message);
            useAuthStore.setState({ accessToken: null, user: null, sessionId: null });
            fetch("/api/auth/session", { method: "DELETE" }).catch(() => { });
            if (typeof window !== "undefined") {
              window.location.href = CLIENT_PATH.LOGIN;
            }
          } else {
            toast.error(data.message || "Không có quyền truy cập (403)");
          }
          break;
        case 404:
          toast.info("Không tìm thấy tài nguyên (404)");
          break;
        case 500:
          break;
        default:
          toast.error(data.message || "Đã xảy ra lỗi không xác định");
      }
    } else if (error.request) {
      toast.error("Không thể kết nối đến máy chủ.");
    } else {
      toast.error("Lỗi khi gửi yêu cầu: " + error.message);
    }

    return Promise.reject(error);
  }
);

export default instance;
export { instance as adminAxios, instance as publicAxios };
