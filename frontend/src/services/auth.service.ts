import axios from "@/config/axios";
import { LoginResponseData } from "@/types/auth";
import { APIResponse } from "@/types/common";

export interface QRStatusResponse {
    status: string;
    userId?: string;
    secureUuid?: string;
    originalUuid?: string;
}

class AuthService {
    async login(loginData: { phone: string; password: string }): Promise<APIResponse<LoginResponseData>> {
        const response = await axios.post<APIResponse<LoginResponseData>>("/auth/login", loginData);
        return response.data;
    }

    async signup(signupData: {
        firstName: string;
        lastName: string;
        phone: string;
        email: string;
        password: string;
        confirmPassword: string;
    }): Promise<APIResponse<LoginResponseData>> {
        const response = await axios.post<APIResponse<LoginResponseData>>("/auth/signup", signupData);
        return response.data;
    }

    async logout(sessionId?: string) {
        try {
           const response = await axios.post("/auth/logout", { sessionId });
           return response.data;
        } catch (error) {
            console.error("Logout error:", error);
        }
    }

    async refreshToken(sessionId: string) {
        const response = await axios.post("/auth/refresh-token", { sessionId });
        return response.data;
    }

    async getProfile() {
        const response = await axios.get("/auth/profile");
        return response.data;
    }

    // QR Login
    async generateQR(): Promise<APIResponse<{ uuid: string }>> {
        const response = await axios.get<APIResponse<{ uuid: string }>>("/auth/qr/generate");
        return response.data;
    }

    async getQRStatus(uuid: string): Promise<APIResponse<QRStatusResponse>> {
        const response = await axios.get<APIResponse<QRStatusResponse>>(`/auth/qr/status/${uuid}`);
        return response.data;
    }

    async loginByQR(uuid: string): Promise<APIResponse<LoginResponseData>> {
        const response = await axios.post<APIResponse<LoginResponseData>>("/auth/qr/login", { uuid });
        return response.data;
    }
}

export const authService = new AuthService();
