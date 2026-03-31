import * as SecureStore from 'expo-secure-store';

import { create } from 'zustand';
import { chatDB } from '../db/database';
import authService from '../services/authService';
import { chatSocket } from '../socket/chat.socket';
import { LoginResponse, SignUpRequest, User } from '../types/auth';


interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;

    login: (username: string, password: string) => Promise<void>;
    signup: (data: SignUpRequest) => Promise<void>;
    setAuth: (data: LoginResponse) => Promise<void>;
    setTokens: (access_token: string, refresh_token: string) => Promise<void>;
    logout: () => Promise<void>;
    loadUser: () => Promise<void>;
    clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
    user: null,
    isAuthenticated: false,
    isLoading: true,
    error: null,

    login: async (username: string, password: string) => {
        set({ error: null, isLoading: true });
        try {
            const response = await authService.login(username, password);
            await set({ user: response.user, isAuthenticated: true });

            // Save tokens
            await SecureStore.setItemAsync('access_token', response.access_token);
            await SecureStore.setItemAsync('refresh_token', response.refresh_token);
        } catch (error: any) {
            const errorMsg = error.response?.data?.message || error.message || 'Đăng nhập thất bại';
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

            // Save tokens
            await SecureStore.setItemAsync('access_token', response.access_token);
            await SecureStore.setItemAsync('refresh_token', response.refresh_token);

            set({
                isAuthenticated: true,
                user: response.user,
                error: null,
            });
        } catch (error: any) {
            const message = error?.response?.data?.message || error?.message || 'Đăng ký thất bại';
            // Handle validation errors from class-validator (could be array)
            const errorMsg = typeof message === 'string' ? message : Array.isArray(message) ? message[0] : 'Đăng ký thất bại';
            set({ error: errorMsg, isAuthenticated: false });
            throw error;
        } finally {
            set({ isLoading: false });
        }
    },

    setAuth: async (data: LoginResponse) => {
        try {
            if (!data.access_token || !data.refresh_token) {
                throw new Error('Missing access_token or refresh_token in login response');
            }
            await SecureStore.setItemAsync('access_token', data.access_token);
            await SecureStore.setItemAsync('refresh_token', data.refresh_token);
            set({ user: data.user, isAuthenticated: true });

            // Init socket
            const userId = data.user?._id;

            if (userId) {
                chatSocket.connect(userId, data.access_token);
            }
        } catch (error) {
            console.error('Error setting auth:', error);
            throw error;
        }
    },

    setTokens: async (access_token: string, refresh_token: string) => {
        try {
            if (!access_token || !refresh_token) {
                throw new Error('Missing access_token or refresh_token');
            }
            await SecureStore.setItemAsync('access_token', access_token);
            await SecureStore.setItemAsync('refresh_token', refresh_token);
        } catch (error) {
            console.error('Error setting tokens:', error);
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
        }
        set({ user: null, isAuthenticated: false, error: null, isLoading: false });
    },

    loadUser: async () => {
        set({ isLoading: true });
        try {
            // 1. Try to read access_token from SecureStore
            const accessToken = await SecureStore.getItemAsync('access_token');

            // 1. Nếu không có token → logout
            if (!accessToken) {
                console.log('No access token found in SecureStore');
                set({ user: null, isAuthenticated: false });
                return;
            }

            // 2. Có token → gọi profile
            try {
                const axiosClient = require('../api/axiosClient').default;
                const response = await axiosClient.get('/account/profile');

                const userData = response.data?.data || response.data || response;

                set({ user: userData, isAuthenticated: true });
                console.log('Profile loaded successfully:', userData);

                // 🔥 QUAN TRỌNG: connect socket cho chat
                if (userData?._id) {
                    chatSocket.connect(userData._id, accessToken);
                }

            } catch (profileError: any) {
                console.error('Failed to fetch profile:', profileError?.message);
                set({ user: null, isAuthenticated: false });
            }
        } catch (error) {
            console.error('Error in loadUser:', error);
            set({ user: null, isAuthenticated: false });
        } finally {
            set({ isLoading: false });
        }
    },

    clearError: () => {
        set({ error: null });
    },
}));
