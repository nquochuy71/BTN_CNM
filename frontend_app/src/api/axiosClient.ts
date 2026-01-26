import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BASE_URL = Platform.OS === 'android'
    ? 'http://192.168.1.179:8080/api/v1'
    : 'http://localhost:8080/api/v1';

// const BASE_URL = 'http://localhost:8080/api/v1'

const axiosClient = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add Interceptor to attach Access Token
axiosClient.interceptors.request.use(
    async (config) => {
        const token = await SecureStore.getItemAsync('access_token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Add Interceptor to handle 401 & Refresh Token
axiosClient.interceptors.response.use(
    (response) => response,
    async (error) => {
        const originalRequest = error.config;

        if (error.response?.status === 401 && !originalRequest._retry) {
            originalRequest._retry = true;

            try {
                const refreshToken = await SecureStore.getItemAsync('refresh_token');
                if (!refreshToken) {
                    throw new Error("No refresh token");
                }

                // Call backend to refresh
                const res = await axios.post(`${BASE_URL}/auth/refresh-token`, { refreshToken });

                const { access_token } = res.data;

                if (access_token) {
                    await SecureStore.setItemAsync('access_token', access_token);
                    originalRequest.headers.Authorization = `Bearer ${access_token}`;
                    return axiosClient(originalRequest);
                }
            } catch (refreshError) {
                // If refresh fails, user must login again
                // You might want to trigger a logout action in the store here
                await SecureStore.deleteItemAsync('access_token');
                await SecureStore.deleteItemAsync('refresh_token');
                return Promise.reject(refreshError);
            }
        }
        return Promise.reject(error);
    }
);

export default axiosClient;
