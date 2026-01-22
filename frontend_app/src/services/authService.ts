import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';
import { LoginResponse, SignupResponse } from '../types/auth';

class AuthService extends BaseService<any> {
    constructor() {
        super('/auth');
    }

    async login(username: string, password: string): Promise<LoginResponse> {
        const response = await axiosClient.post(`${this.endpoint}/login`, { username, password });
        return response.data?.data || response.data;
    }

    async signup(data: { username: string; password: string; firstName: string; lastName: string }): Promise<SignupResponse> {
        const response = await axiosClient.post(`${this.endpoint}/signup`, data);
        return response.data?.data || response.data;
    }

    async logout(): Promise<void> {
        await axiosClient.post(`${this.endpoint}/logout`);
    }

    async getProfile(): Promise<any> {
        const response = await axiosClient.get(`${this.endpoint}/profile`);
        return response.data?.data || response.data;
    }
}

export const authService = new AuthService();
