import axiosClient from './axiosClient';
import { LoginResponse, SignupResponse } from '../types/auth';

export const authApi = {
    login: async (phone: string, password: string): Promise<LoginResponse> => {
        return axiosClient.post('/auth/login', { phone, password });
    },

    signup: async (data: { firstName: string; lastName: string; phone: string; email: string; password: string; confirmPassword: string }): Promise<SignupResponse> => {
        return axiosClient.post('/auth/signup', data);
    },

    logout: async (): Promise<void> => {
        await axiosClient.post('/auth/logout');
    },

    getProfile: async (): Promise<any> => {
        return axiosClient.get('/auth/profile');
    }
};
