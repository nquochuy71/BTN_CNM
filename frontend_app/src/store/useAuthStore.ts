import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { User, LoginResponse } from '../types/auth';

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
        } catch (error) {
            console.error('Error setting auth:', error);
            throw error;
        }
    },

    logout: async () => {
        await SecureStore.deleteItemAsync('access_token');
        await SecureStore.deleteItemAsync('refresh_token');
        set({ user: null, isAuthenticated: false });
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
