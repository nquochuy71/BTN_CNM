import axiosClient from './axiosClient';
import { LoginResponse, SignupResponse } from '../types/auth';

export const authApi = {
    login: async (username: string, password: string): Promise<LoginResponse> => {
        const response = await axiosClient.post('/auth/login', { username, password });
        return response.data.data;
    },

    signup: async (data: { username: string; password: string; firstName: string; lastName: string }): Promise<SignupResponse> => {
        const response = await axiosClient.post('/auth/signup', data);
        return response.data.data;
    },

    logout: async (): Promise<void> => {
        await axiosClient.post('/auth/logout');
    },

    getProfile: async (): Promise<any> => {
        const response = await axiosClient.get('/auth/profile');
        return response.data;
    }
};
