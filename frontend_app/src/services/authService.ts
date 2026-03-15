import { BaseService } from './baseService';
import axiosClient from '../api/axiosClient';
import { LoginResponse, SignUpRequest } from '../types/auth';

class AuthService extends BaseService<any> {
    constructor() {
        super('/auth');
    }

    async login(usernameOrPayload: string | { username: string; password: string }, passwordArg?: string): Promise<LoginResponse> {
        try {
            const username = typeof usernameOrPayload === 'string' ? usernameOrPayload : usernameOrPayload.username;
            const password = typeof usernameOrPayload === 'string' ? (passwordArg || '') : usernameOrPayload.password;

            const response = await axiosClient.post(`${this.endpoint}/login`, {
                username,
                password,
            });
            // Response structure: axiosClient already unwraps to response.data
            // Backend returns: { access_token, refresh_token, user }
            const data = response?.data || response;
            
            // Validate that we have the required tokens
            if (!data.access_token || !data.refresh_token) {
                console.error('Invalid login response:', data);
                throw new Error('Missing tokens in login response');
            }
            
            return data;
        } catch (error) {
            console.log('Login service error:', error);
            throw error;
        }
    }

    async signup(data: SignUpRequest): Promise<LoginResponse> {
        try {
            const response = await axiosClient.post(`${this.endpoint}/signup`, data);
            // Response structure: axiosClient already unwraps to response.data
            // Backend returns: { access_token, refresh_token, user }
            const responseData = response?.data || response;
            
            // Validate that we have the required tokens
            if (!responseData.access_token || !responseData.refresh_token) {
                console.error('Invalid signup response:', responseData);
                throw new Error('Missing tokens in signup response');
            }
            
            return responseData;
        } catch (error) {
            console.error('Signup service error:', error);
            throw error;
        }
    }

    async logout(): Promise<void> {
        try {
            await axiosClient.post(`${this.endpoint}/logout`);
        } catch (error) {
            console.error('Logout service error:', error);
            // Don't throw - logout should always succeed even if API fails
        }
    }

    async refreshToken(refreshToken: string): Promise<{ access_token: string }> {
        try {
            const response = await axiosClient.post(`${this.endpoint}/refresh-token`, {
                refreshToken,
            });
            // Response already unwrapped by axiosClient interceptor
            const data = response?.data || response;
            
            if (!data.access_token) {
                throw new Error('Missing access_token in refresh response');
            }
            
            return { access_token: data.access_token };
        } catch (error) {
            console.error('Refresh token service error:', error);
            throw error;
        }
    }

    async getProfile(): Promise<any> {
        const response = await axiosClient.get(`${this.endpoint}/profile`);
        return response?.data || response;
    }
}

export default new AuthService();
