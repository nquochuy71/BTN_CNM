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
  async login(loginData: {
    phone: string;
    password: string;
  }): Promise<APIResponse<LoginResponseData>> {
    const response = await axios.post<APIResponse<LoginResponseData>>(
      "/auth/login",
      { ...loginData, platform: "web" },
    );
    return response.data;
  }

  async signup(signupData: {
    firstName: string;
    lastName: string;
    phone: string;
    password: string;
    confirmPassword: string;
  }): Promise<APIResponse<LoginResponseData>> {
    const response = await axios.post<APIResponse<LoginResponseData>>(
      "/auth/signup",
      { ...signupData, platform: "web" },
    );
    return response.data;
  }

  async checkPhone(phone: string): Promise<{ exists: boolean }> {
    const response = await axios.post<APIResponse<{ exists: boolean }>>(
      "/auth/check-phone",
      { phone },
    );
    const data = response.data;
    return (data as any).data || data;
  }

  async logout(sessionId?: string) {
    try {
      const response = await axios.post("/auth/logout", {
        sessionId,
        platform: "web",
      });
      return response.data;
    } catch (error) {
      console.error("Logout error:", error);
    }
  }

  async unlockAccount(loginData: {
    phone: string;
    password: string;
  }): Promise<APIResponse<LoginResponseData>> {
    const response = await axios.post<APIResponse<LoginResponseData>>(
      "/auth/unlock-account",
      { ...loginData, platform: "web" },
    );
    return response.data;
  }

  async unlockByToken(
    unlockToken: string,
  ): Promise<APIResponse<LoginResponseData>> {
    const response = await axios.post<APIResponse<LoginResponseData>>(
      "/auth/unlock-by-token",
      { unlockToken },
    );
    return response.data;
  }

  async refreshToken(sessionId: string) {
    const response = await axios.post("/auth/refresh-token", {
      sessionId,
      platform: "web",
    });
    return response.data;
  }

  async getProfile() {
    const response = await axios.get("/auth/profile");
    return response.data;
  }

  // QR Login
  async generateQR(): Promise<APIResponse<{ uuid: string }>> {
    const response =
      await axios.get<APIResponse<{ uuid: string }>>("/auth/qr/generate");
    return response.data;
  }

  async getQRStatus(uuid: string): Promise<APIResponse<QRStatusResponse>> {
    const response = await axios.get<APIResponse<QRStatusResponse>>(
      `/auth/qr/status/${uuid}`,
    );
    return response.data;
  }

  async loginByQR(uuid: string): Promise<APIResponse<LoginResponseData>> {
    const response = await axios.post<APIResponse<LoginResponseData>>(
      "/auth/qr/login",
      { uuid },
    );
    return response.data;
  }

  // ==================== VERIFY EMAIL ====================

  async sendVerifyEmailOtp(email: string) {
    const response = await axios.post("/auth/verify-email/send-otp", { email });
    return response.data;
  }

  async verifyEmailOtp(email: string, otp: string) {
    const response = await axios.post("/auth/verify-email/confirm", {
      email,
      otp,
    });
    return response.data;
  }

  // ==================== CHANGE PASSWORD (MFA) ====================

  async changePasswordVerifyOld(oldPassword: string) {
    const response = await axios.post("/auth/change-password/verify-old", {
      oldPassword,
    });
    return response.data;
  }

  async changePasswordVerifyOtp(otp: string) {
    const response = await axios.post("/auth/change-password/verify-otp", {
      otp,
    });
    return response.data;
  }

  async changePasswordReset(
    resetToken: string,
    newPassword: string,
    confirmPassword: string,
  ) {
    const response = await axios.post("/auth/change-password/reset", {
      resetToken,
      newPassword,
      confirmPassword,
    });
    return response.data;
  }

  // ==================== FORGOT PASSWORD ====================

  async forgotPasswordSendOtp(email: string) {
    const response = await axios.post("/auth/forgot-password/send-otp", {
      email,
    });
    return response.data;
  }

  async forgotPasswordVerifyOtp(email: string, otp: string) {
    const response = await axios.post("/auth/forgot-password/verify-otp", {
      email,
      otp,
    });
    return response.data;
  }

  async forgotPasswordReset(
    email: string,
    otp: string,
    newPassword: string,
    confirmPassword: string,
  ) {
    const response = await axios.post("/auth/forgot-password/reset", {
      email,
      otp,
      newPassword,
      confirmPassword,
    });
    return response.data;
  }

  // ==================== MFA VERIFICATION SETUP ====================

  async getMfaStatus() {
    const response = await axios.get("/auth/mfa/status");
    return response.data;
  }

  async skipMfaVerification() {
    const response = await axios.post("/auth/mfa/skip");
    return response.data;
  }

  async mfaEmailSendOtp(email: string) {
    const response = await axios.post("/auth/mfa/email/send-otp", { email });
    return response.data;
  }

  async mfaEmailVerify(otp: string) {
    const response = await axios.post("/auth/mfa/email/verify", { otp });
    return response.data;
  }

  async mfaTotpGenerate() {
    const response = await axios.post("/auth/mfa/totp/generate");
    return response.data;
  }

  async mfaTotpVerify(token: string) {
    const response = await axios.post("/auth/mfa/totp/verify", { token });
    return response.data;
  }

  async mfaRsaGenerate() {
    const response = await axios.post("/auth/mfa/rsa/generate");
    return response.data;
  }

  // ==================== MFA RESET ====================

  async mfaTotpReset(currentToken: string) {
    const response = await axios.post("/auth/mfa/totp/reset", { currentToken });
    return response.data;
  }

  async mfaEmailResetSendOtp() {
    const response = await axios.post("/auth/mfa/email/reset/send-otp");
    return response.data;
  }

  async mfaEmailResetVerify(otp: string) {
    const response = await axios.post("/auth/mfa/email/reset/verify", { otp });
    return response.data;
  }

  // ==================== MFA LOGIN CHALLENGE ====================

  async mfaChallengeEmailSend(tempToken: string) {
    const response = await axios.post("/auth/mfa/challenge/email/send", {
      tempToken,
    });
    return response.data;
  }

  async mfaChallengeEmailVerify(tempToken: string, otp: string) {
    const response = await axios.post("/auth/mfa/challenge/email/verify", {
      tempToken,
      otp,
    });
    return response.data;
  }

  async mfaChallengeTotp(tempToken: string, token: string) {
    const response = await axios.post("/auth/mfa/challenge/totp", {
      tempToken,
      token,
    });
    return response.data;
  }

  async mfaChallengeRsa(
    tempToken: string,
    signature: string,
    challenge: string,
  ) {
    const response = await axios.post("/auth/mfa/challenge/rsa", {
      tempToken,
      signature,
      challenge,
    });
    return response.data;
  }

  async mfaSupportRequest(
    tempToken: string,
    reason: string,
    contactEmail: string,
  ) {
    const response = await axios.post("/auth/mfa/support", {
      tempToken,
      reason,
      contactEmail,
    });
    return response.data;
  }
}

export const authService = new AuthService();
