import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authApi } from '../api/auth.api';

interface AdminUser {
  _id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  avatar?: string;
  role: string;
}

interface AuthState {
  user: AdminUser | null;
  accessToken?: string | null;
  sessionId: string | null;
  isAuthenticated: boolean;
  isLoading?: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchProfile: () => Promise<void>;
}


export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      sessionId: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (username: string, password: string) => {
        set({ isLoading: true });
        try {
          const response: any = await authApi.login({ username, password } as any);
          
          const result = response?.data || response;
          const userData = result?.payload;
          const token = result?.access_token;
          const sId = result?.sessionId;

          if (userData?.role !== 'ADMIN') {
            throw new Error('Bạn không có quyền truy cập trang quản trị');
          }
          
          set({ 
            user: userData, 
            accessToken: token,
            sessionId: sId,
            isAuthenticated: true, 
            isLoading: false 
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          set({ user: null, accessToken: null, sessionId: null, isAuthenticated: false });
        }
      },

      fetchProfile: async () => {
        try {
          const response: any = await authApi.getProfile();
          const userData = response?.data || response;

          if (userData?.role !== 'ADMIN') {
            set({ user: null, accessToken: null, sessionId: null, isAuthenticated: false });
            return;
          }
          set({ user: userData, isAuthenticated: true });
        } catch {
          // Chỉ reset nếu thực sự hết hạn hoặc lỗi
          // set({ user: null, accessToken: null, isAuthenticated: false });
        }
      },
    }),
    {
      name: 'zalo-admin-auth',
      partialize: (state) => ({ 
        user: state.user, 
        accessToken: state.accessToken,
        sessionId: state.sessionId,
        isAuthenticated: state.isAuthenticated 
      }),
    }

  )
);
