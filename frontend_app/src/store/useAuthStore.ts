import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { chatDB } from '../db/database';
import { chatSocket } from '../socket/chat.socket';
import { LoginResponse, User } from '../types/auth';

interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;

    setAuth: (data: LoginResponse) => Promise<void>;
    logout: () => Promise<void>;
    loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    isAuthenticated: false,
    isLoading: true,

    setAuth: async (data: LoginResponse) => {
        try {
            if (!data.access_token || !data.refresh_token) {
                throw new Error('Missing access_token or refresh_token in login response');
            }
            await SecureStore.setItemAsync('access_token', data.access_token);
            await SecureStore.setItemAsync('refresh_token', data.refresh_token);
            // You might want to save user info to Async Storage or SecureStore if needed for offline
            // For now, we keep it in memory
            set({ user: data.payload, isAuthenticated: true });
            
            // Initialize socket with user ID and token after successful login
            if (data.payload?._id) {
                chatSocket.connect(data.payload._id, data.access_token);
            }
        } catch (error) {
            console.error('Error setting auth:', error);
            throw error;
        }
    },

    logout: async () => {
        try {
            console.log('[AuthStore] Starting logout...');
            
            // Disconnect socket first
            chatSocket.disconnect();
            
            // ✅ Wait cho database queue xong trước khi logout
            // Đảm bảo tất cả pending writes hoàn thành
            const queueEmpty = await chatDB.waitQueueUntilEmpty(5000); // 5s timeout
            if (!queueEmpty) {
                console.warn('[AuthStore] Database queue did not empty within 5s, but continuing logout');
            }
            
            // Clear queue để release resources
            chatDB.clearQueue();
            
            // Xóa tokens
            await SecureStore.deleteItemAsync('access_token');
            await SecureStore.deleteItemAsync('refresh_token');
            
            set({ user: null, isAuthenticated: false });
            console.log('[AuthStore] Logout completed');
        } catch (error) {
            console.error('[AuthStore] Error during logout:', error);
            // Tiếp tục logout dù có lỗi
            set({ user: null, isAuthenticated: false });
        }
    },

    loadUser: async () => {
        set({ isLoading: true });
        try {
            const accessToken = await SecureStore.getItemAsync('access_token');

            if (accessToken) {
                try {
                    const axiosClient = require('../api/axiosClient').default;
                    const response = await axiosClient.get('/account/profile');
                    const userData = response.data?.data || response.data;
                    set({ user: userData, isAuthenticated: true });
                    
                    // Initialize socket with user ID and token after successful profile load
                    if (userData?._id) {
                        chatSocket.connect(userData._id, accessToken);
                    }
                } catch (profileError) {
                    console.error('Failed to fetch profile, token may be expired:', profileError);
                    set({ user: null, isAuthenticated: false });
                }
            }
        } catch (error) {
            console.error("Failed to load user", error);
        } finally {
            set({ isLoading: false });
        }
    },
}));
