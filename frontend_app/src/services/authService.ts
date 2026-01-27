import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';
import { LoginResponse, SignupResponse } from '../types/auth';

class AuthService extends BaseService<any> {
    constructor() {
        super('/auth');
    }

    async login(credentials: { username: string; password: string }): Promise<LoginResponse> {
        try {
            const response = await axiosClient.post(`${this.endpoint}/login`, credentials);
            // Response structure: response.data = { access_token, refresh_token, payload }
            const data = response.data?.data || response.data;
            
            // Validate that we have the required tokens
            if (!data.access_token || !data.refresh_token) {
                console.error('Invalid login response:', data);
                throw new Error('Missing tokens in login response');
            }
            
            return data;
        } catch (error) {
            console.error('Login service error:', error);
            throw error;
        }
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

export default new AuthService();
