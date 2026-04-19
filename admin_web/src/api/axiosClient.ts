import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080';

const axiosClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request interceptor: Gắn token vào header
axiosClient.interceptors.request.use(
  (config) => {
    try {
      // Lấy token trực tiếp từ localStorage (Zustand persist key)
      const authData = localStorage.getItem('zalo-admin-auth');
      if (authData) {
        const parsed = JSON.parse(authData);
        const token = parsed?.state?.accessToken;
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
      }
    } catch (error) {
      console.error('Error reading token from localStorage', error);
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);



// Biến để kiểm soát việc refresh token
let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

axiosClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;

    // Không redirect nếu đang ở trang login hoặc đang gọi API login
    const isLoginRequest = originalRequest.url?.includes('/auth/login');
    const isRefreshRequest = originalRequest.url?.includes('/auth/refresh-token');
    const isLoginPage = window.location.pathname === '/login';

    // Xử lý lỗi 401 và tự động refresh token
    if (error.response?.status === 401 && !isLoginRequest && !isRefreshRequest && !isLoginPage && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Lấy sessionId từ localStorage
        const authData = localStorage.getItem('zalo-admin-auth');
        if (!authData) throw new Error('No auth data');
        
        const parsed = JSON.parse(authData);
        const sessionId = parsed?.state?.sessionId;
        
        if (!sessionId) throw new Error('No sessionId found');

        // Gọi API refresh token
        // Lưu ý: Import động hoặc gọi trực tiếp axios để tránh circular dependency
        const response = await axios.post(`${BASE_URL}/auth/refresh-token`, {
          sessionId,
          platform: 'web'
        });

        const { access_token } = response.data?.data || response.data;
        
        if (access_token) {
          // Cập nhật token vào localStorage/Store
          const updatedAuthData = {
            ...parsed,
            state: {
              ...parsed.state,
              accessToken: access_token,
              isAuthenticated: true
            }
          };
          localStorage.setItem('zalo-admin-auth', JSON.stringify(updatedAuthData));

          // Thông báo cho hàng đợi và thực hiện lại request ban đầu
          processQueue(null, access_token);
          originalRequest.headers.Authorization = `Bearer ${access_token}`;
          return axiosClient(originalRequest);
        }
      } catch (refreshError) {
        processQueue(refreshError, null);
        // Nếu refresh thất bại hoàn toàn, buộc logout
        localStorage.removeItem('zalo-admin-auth');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'Có lỗi xảy ra';

    if (error.response?.status === 403 && !isLoginPage) {
      window.location.href = '/forbidden';
    }

    // Trả về Error object với message từ backend
    const customError = new Error(Array.isArray(message) ? message[0] : message);
    (customError as any).status = error.response?.status;
    return Promise.reject(customError);
  }
);


export default axiosClient;
