import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { User, LoginResponse, SignUpRequest } from '../types/auth';
import authService from '../services/authService';

interface AuthState {
    user: User | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;

    login: (username: string, password: string) => Promise<void>;
    signup: (data: SignUpRequest) => Promise<void>;
    setAuth: (data: LoginResponse) => Promise<void>;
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
        } catch (error) {
            console.error('Error setting auth:', error);
            throw error;
        }
    },

    logout: async () => {
        await SecureStore.deleteItemAsync('access_token');
        await SecureStore.deleteItemAsync('refresh_token');
        set({ user: null, isAuthenticated: false, error: null });
    },

    loadUser: async () => {
        set({ isLoading: true });
        try {
            const accessToken = await SecureStore.getItemAsync('access_token');

            if (accessToken) {
                try {
                    const axiosClient = require('../api/axiosClient').default;
                    const response = await axiosClient.get('/account/profile');
                    const userData = response?.data || response;
                    set({ user: userData, isAuthenticated: true });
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

    clearError: () => {
        set({ error: null });
    },
}));
