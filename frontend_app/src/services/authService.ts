import { BaseService } from "./baseService";
import axiosClient from "../api/axiosClient";
import {
  LoginResponse,
  MfaChallengeResponse,
  SignUpRequest,
} from "../types/auth";

class AuthService extends BaseService<any> {
  constructor() {
    super("/auth");
  }

  async login(phone: string, password: string): Promise<LoginResponse> {
    try {
      const response = await axiosClient.post(`${this.endpoint}/login`, {
        phone,
        password,
      });
      const data = response?.data || response;

      // MFA challenge required - return early with MFA data
      if (data.requireMfa) {
        return data;
      }

      // Self-blocked account flow returns lock metadata, not auth tokens
      if (data.selfBlocked) {
        return data;
      }

      if (!data.access_token || !data.sessionId) {
        console.log("Invalid login response:", data);
        throw new Error("Missing tokens in login response");
      }

      // Map payload thành user nếu chưa có
      if (data.payload && !data.user) {
        data.user = {
          _id: data.payload._id || data.sessionId,
          username: data.payload.username,
          fullname: data.payload.fullname,
          firstName: data.payload.firstName,
          lastName: data.payload.lastName,
          avatar: data.payload.avatar,
          email: data.payload.email,
          phone: data.payload.phone,
          role: data.payload.role,
          gender: data.payload.gender,
        };
      }

      return data;
    } catch (error) {
      console.log("Login service error:", error);
      throw error;
    }
  }

  async signup(data: SignUpRequest): Promise<LoginResponse> {
    try {
      const response = await axiosClient.post(`${this.endpoint}/signup`, {
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone,
        password: data.password,
        confirmPassword: data.confirmPassword,
      });
      const responseData = response?.data || response;

      if (!responseData.access_token || !responseData.sessionId) {
        console.log("Invalid signup response:", responseData);
        throw new Error("Missing tokens in signup response");
      }

      // Map payload thành user nếu chưa có
      if (responseData.payload && !responseData.user) {
        responseData.user = {
          _id: responseData.payload._id || responseData.sessionId,
          username: responseData.payload.username,
          fullname: responseData.payload.fullname,
          firstName: responseData.payload.firstName,
          lastName: responseData.payload.lastName,
          avatar: responseData.payload.avatar,
          email: responseData.payload.email,
          phone: responseData.payload.phone,
          role: responseData.payload.role,
          gender: responseData.payload.gender,
        };
      }

      return responseData;
    } catch (error) {
      console.log("Signup service error:", error);
      throw error;
    }
  }

  async logout(sessionId?: string): Promise<void> {
    try {
      await axiosClient.post(`${this.endpoint}/logout`, { sessionId });
    } catch (error) {
      console.log("Logout service error:", error);
    }
  }

  async unlockAccount(phone: string, password: string): Promise<LoginResponse> {
    try {
      const response = await axiosClient.post(
        `${this.endpoint}/unlock-account`,
        { phone, password },
      );
      const data = response?.data || response;
      if (data.payload && !data.user) {
        data.user = {
          _id: data.payload._id || data.sessionId,
          username: data.payload.username,
          fullname: data.payload.fullname,
          firstName: data.payload.firstName,
          lastName: data.payload.lastName,
          avatar: data.payload.avatar,
          email: data.payload.email,
          phone: data.payload.phone,
          role: data.payload.role,
          gender: data.payload.gender,
        };
      }
      return data;
    } catch (error) {
      console.log("Unlock account error:", error);
      throw error;
    }
  }

  async refreshToken(sessionId: string): Promise<{ access_token: string }> {
    try {
      const response = await axiosClient.post(
        `${this.endpoint}/refresh-token`,
        {
          sessionId,
        },
      );
      const data = response?.data || response;

      if (!data.access_token) {
        throw new Error("Missing access_token in refresh response");
      }

      return { access_token: data.access_token };
    } catch (error) {
      console.log("Refresh token service error:", error);
      throw error;
    }
  }

  async getProfile(): Promise<any> {
    const response = await axiosClient.get(`${this.endpoint}/profile`);
    return response?.data || response;
  }

  async sendVerifyEmailOtp(
    email: string,
  ): Promise<{ success: boolean; message: string; ttlSeconds?: number }> {
    const response = await axiosClient.post(
      `${this.endpoint}/verify-email/send-otp`,
      { email },
    );
    return response?.data || response;
  }

  async verifyEmailOtp(
    email: string,
    otp: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/verify-email/confirm`,
      {
        email,
        otp,
      },
    );
    return response?.data || response;
  }

  async sendForgotPasswordOtp(
    email: string,
  ): Promise<{ success: boolean; message: string; ttlSeconds?: number }> {
    const response = await axiosClient.post(
      `${this.endpoint}/forgot-password/send-otp`,
      {
        email,
      },
    );
    return response?.data || response;
  }

  async verifyForgotPasswordOtp(
    email: string,
    otp: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/forgot-password/verify-otp`,
      {
        email,
        otp,
      },
    );
    return response?.data || response;
  }

  async resetPasswordWithOtp(
    email: string,
    otp: string,
    newPassword: string,
    confirmPassword: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/forgot-password/reset`,
      {
        email,
        otp,
        newPassword,
        confirmPassword,
      },
    );
    return response?.data || response;
  }

  async changePasswordVerifyOld(oldPassword: string): Promise<{
    success: boolean;
    message: string;
    maskedEmail?: string;
    ttlSeconds?: number;
  }> {
    const response = await axiosClient.post(
      `${this.endpoint}/change-password/verify-old`,
      {
        oldPassword,
      },
    );
    return response?.data || response;
  }

  async changePasswordVerifyOtp(
    otp: string,
  ): Promise<{ success: boolean; message: string; resetToken: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/change-password/verify-otp`,
      {
        otp,
      },
    );
    return response?.data || response;
  }

  async changePasswordReset(
    resetToken: string,
    newPassword: string,
    confirmPassword: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/change-password/reset`,
      {
        resetToken,
        newPassword,
        confirmPassword,
      },
    );
    return response?.data || response;
  }

  // QR Login - Mobile quét lần 1 báo Server
  async scanQRLogin(
    uuid: string,
  ): Promise<{ success: boolean; secureUuid?: string }> {
    try {
      const response = await axiosClient.post(`${this.endpoint}/qr/scan`, {
        uuid,
      });
      return response?.data || response;
    } catch (error) {
      console.log("QR scan error:", error);
      throw error;
    }
  }

  // QR Login - Mobile xác nhận QR cho Web
  async confirmQRLogin(uuid: string): Promise<{ success: boolean }> {
    try {
      const response = await axiosClient.post(`${this.endpoint}/qr/confirm`, {
        uuid,
      });
      return response?.data || response;
    } catch (error) {
      console.log("QR confirm error:", error);
      throw error;
    }
  }

  // ==================== MFA VERIFICATION SETUP ====================

  async getMfaStatus(): Promise<{
    skipVerifyCount: number;
    mfaEmailVerified: boolean;
    mfaTotpEnabled: boolean;
    mfaRsaEnabled: boolean;
    mfaSetupCompleted: boolean;
    email: string | null;
    canSkip: boolean;
  }> {
    const response = await axiosClient.get(`${this.endpoint}/mfa/status`);
    return response?.data || response;
  }

  async skipMfaVerification(): Promise<{
    success: boolean;
    skipCount: number;
  }> {
    const response = await axiosClient.post(`${this.endpoint}/mfa/skip`);
    return response?.data || response;
  }

  async mfaEmailSendOtp(
    email: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/email/send-otp`,
      { email },
    );
    return response?.data || response;
  }

  async mfaEmailVerify(
    otp: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/email/verify`,
      { otp },
    );
    return response?.data || response;
  }

  async mfaTotpGenerate(): Promise<{
    success: boolean;
    secret: string;
    otpauthUrl: string;
  }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/totp/generate`,
    );
    return response?.data || response;
  }

  async mfaTotpVerify(
    token: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/totp/verify`,
      { token },
    );
    return response?.data || response;
  }

  async mfaRsaGenerate(): Promise<{
    success: boolean;
    privateKeyPem: string;
    username: string;
    message: string;
  }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/rsa/generate`,
    );
    return response?.data || response;
  }

  // ==================== MFA RESET ====================

  async mfaTotpReset(
    currentToken: string,
  ): Promise<{ success: boolean; secret: string; otpauthUrl: string }> {
    const response = await axiosClient.post(`${this.endpoint}/mfa/totp/reset`, {
      currentToken,
    });
    return response?.data || response;
  }

  async mfaEmailResetSendOtp(): Promise<{
    success: boolean;
    maskedEmail: string;
    message: string;
  }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/email/reset/send-otp`,
    );
    return response?.data || response;
  }

  async mfaEmailResetVerify(
    otp: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/email/reset/verify`,
      { otp },
    );
    return response?.data || response;
  }

  // ==================== MFA LOGIN CHALLENGE ====================

  async mfaChallengeEmailSend(
    tempToken: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/challenge/email/send`,
      { tempToken },
    );
    return response?.data || response;
  }

  async mfaChallengeEmailVerify(
    tempToken: string,
    otp: string,
  ): Promise<MfaChallengeResponse> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/challenge/email/verify`,
      { tempToken, otp },
    );
    return response?.data || response;
  }

  async mfaChallengeTotp(
    tempToken: string,
    token: string,
  ): Promise<MfaChallengeResponse> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/challenge/totp`,
      { tempToken, token },
    );
    return response?.data || response;
  }

  async mfaChallengeRsa(
    tempToken: string,
    signature: string,
    challenge: string,
  ): Promise<MfaChallengeResponse> {
    const response = await axiosClient.post(
      `${this.endpoint}/mfa/challenge/rsa`,
      { tempToken, signature, challenge },
    );
    return response?.data || response;
  }

  async mfaSupportRequest(
    tempToken: string,
    reason: string,
    contactEmail: string,
  ): Promise<{ success: boolean; message: string }> {
    const response = await axiosClient.post(`${this.endpoint}/mfa/support`, {
      tempToken,
      reason,
      contactEmail,
    });
    return response?.data || response;
  }
}

export default new AuthService();
