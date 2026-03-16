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
            await SecureStore.deleteItemAsync('access_token');
            await SecureStore.deleteItemAsync('refresh_token');
        } catch (error) {
            console.error('Error clearing tokens from SecureStore:', error);
        }
        set({ user: null, isAuthenticated: false, error: null, isLoading: false });
    },

    loadUser: async () => {
        set({ isLoading: true });
        try {
            // 1. Try to read access_token from SecureStore
            const accessToken = await SecureStore.getItemAsync('access_token');

            // 2. If no access_token, clear session and exit
            if (!accessToken) {
                console.log('No access token found in SecureStore');
                set({ user: null, isAuthenticated: false });
                return;
            }

            // 3. If access_token exists, try to fetch profile
            // axiosClient will automatically:
            // - Attach token to request
            // - If 401: automatically retry with refresh token
            // - If refresh succeeds: save new token and retry request
            // - If refresh fails: clear tokens and call logout
            try {
                const axiosClient = require('../api/axiosClient').default;
                const response = await axiosClient.get('/account/profile');
                const userData = response?.data || response;
                set({ user: userData, isAuthenticated: true });
                console.log('Profile loaded successfully:', userData);
            } catch (profileError: any) {
                console.error('Failed to fetch profile:', profileError?.message);
                // Interceptor will handle 401 - this catch is for other errors
                // Set as not authenticated - axiosClient interceptor should have cleared tokens already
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
