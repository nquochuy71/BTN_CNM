import { Controller, Get, Post, UseGuards, Res, Req, Param, Body } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Request, Response } from 'express';
import { Public, UserInfo } from '../../decorators/customize';
import { LocalAuthGuard } from './passport/local-auth.guard';
import { Account } from '../account/entities/account.entity';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(LocalAuthGuard)
  @Post('/login')
  async login(
    @Req() req: Request,
    @Body() body: { platform?: string },
    @Res({ passthrough: true }) response: Response
  ) {
    const platform = body?.platform || 'web';
    return this.authService.login(req.user as Account, response, platform);
  }

  @Public()
  @Post('/signup')
  async signup(
    @Body()
    signupData: {
      firstName: string;
      lastName: string;
      phone: string;
      password: string;
      confirmPassword: string;
      platform?: string;
    },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.signup(signupData, response, signupData.platform);
  }

  @Public()
  @Post('/check-phone')
  async checkPhone(@Body() body: { phone: string }) {
    return this.authService.checkPhoneExists(body.phone);
  }

  // ==================== MFA VERIFICATION SETUP ====================

  @Get('/mfa/status')
  async getMfaStatus(@UserInfo() user: any) {
    return this.authService.getMfaStatus(user._id.toString());
  }

  @Post('/mfa/skip')
  async skipVerification(@UserInfo() user: any) {
    return this.authService.skipVerification(user._id.toString());
  }

  // MFA Method 1: Email
  @Post('/mfa/email/send-otp')
  async setupEmailSendOtp(@Body() body: { email: string }, @UserInfo() user: any) {
    return this.authService.setupEmailSendOtp(user._id.toString(), body.email);
  }

  @Post('/mfa/email/verify')
  async setupEmailVerify(@Body() body: { otp: string }, @UserInfo() user: any) {
    return this.authService.setupEmailVerifyOtp(user._id.toString(), body.otp);
  }

  // MFA Method 2: TOTP
  @Post('/mfa/totp/generate')
  async setupTotpGenerate(@UserInfo() user: any) {
    return this.authService.setupTotpGenerate(user._id.toString());
  }

  @Post('/mfa/totp/verify')
  async setupTotpVerify(@Body() body: { token: string }, @UserInfo() user: any) {
    return this.authService.setupTotpVerify(user._id.toString(), body.token);
  }

  // MFA Method 3: RSA
  @Post('/mfa/rsa/generate')
  async setupRsaGenerate(@UserInfo() user: any) {
    return this.authService.setupRsaGenerate(user._id.toString());
  }

  // MFA Reset: TOTP (verify current code → new secret)
  @Post('/mfa/totp/reset')
  async resetTotp(@Body() body: { currentToken: string }, @UserInfo() user: any) {
    return this.authService.resetTotpWithVerification(user._id.toString(), body.currentToken);
  }

  // MFA Reset: Email (send OTP to current email)
  @Post('/mfa/email/reset/send-otp')
  async resetMfaEmailSendOtp(@UserInfo() user: any) {
    return this.authService.resetMfaEmailSendOtp(user._id.toString());
  }

  // MFA Reset: Email (verify OTP → allow re-setup)
  @Post('/mfa/email/reset/verify')
  async resetMfaEmailVerify(@Body() body: { otp: string }, @UserInfo() user: any) {
    return this.authService.resetMfaEmailVerify(user._id.toString(), body.otp);
  }

  // ==================== MFA LOGIN CHALLENGE ====================

  @Public()
  @Post('/mfa/challenge/email/send')
  async mfaChallengeEmailSend(
    @Body() body: { tempToken: string },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.mfaChallengeEmail(body.tempToken, response);
  }

  @Public()
  @Post('/mfa/challenge/email/verify')
  async mfaChallengeEmailVerify(
    @Body() body: { tempToken: string; otp: string },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.mfaChallengeEmailVerify(body.tempToken, body.otp, response);
  }

  @Public()
  @Post('/mfa/challenge/totp')
  async mfaChallengeTotp(
    @Body() body: { tempToken: string; token: string },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.mfaChallengeTotp(body.tempToken, body.token, response);
  }

  @Public()
  @Post('/mfa/challenge/rsa')
  async mfaChallengeRsa(
    @Body() body: { tempToken: string; signature: string; challenge: string },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.mfaChallengeRsa(
      body.tempToken,
      body.signature,
      body.challenge,
      response
    );
  }

  @Public()
  @Post('/mfa/support')
  async mfaSupportRequest(
    @Body() body: { tempToken: string; reason: string; contactEmail: string; contactPhone?: string }
  ) {
    return this.authService.mfaSupportRequest(body.tempToken, body);
  }

  @Public()
  @Post('/verify-email/send-otp')
  async sendVerifyEmailOtp(@Body() body: { email: string }) {
    return this.authService.sendVerifyEmailOtp(body.email);
  }

  @Public()
  @Post('/verify-email/confirm')
  async verifyEmailOtp(@Body() body: { email: string; otp: string }) {
    return this.authService.verifyEmailOtp(body.email, body.otp);
  }

  @Public()
  @Post('/forgot-password/send-otp')
  async sendForgotPasswordOtp(@Body() body: { email: string }) {
    return this.authService.sendForgotPasswordOtp(body.email);
  }

  @Public()
  @Post('/forgot-password/verify-otp')
  async verifyForgotPasswordOtp(@Body() body: { email: string; otp: string }) {
    return this.authService.verifyForgotPasswordOtp(body.email, body.otp);
  }

  @Public()
  @Post('/forgot-password/reset')
  async resetPasswordWithOtp(
    @Body() body: { email: string; otp: string; newPassword: string; confirmPassword: string }
  ) {
    return this.authService.resetPasswordWithOtp(
      body.email,
      body.otp,
      body.newPassword,
      body.confirmPassword
    );
  }

  @Post('/logout')
  handleLogout(
    @Body() body: { sessionId?: string; platform?: string },
    @UserInfo() user: any,
    @Res({ passthrough: true }) response: Response
  ) {
    const sessionId = body?.sessionId || user?._id?.toString();
    return this.authService.logout(sessionId, response, body?.platform);
  }

  // Unlock self-blocked account (requires phone + password verification)
  @Public()
  @UseGuards(LocalAuthGuard)
  @Post('/unlock-account')
  async unlockSelfBlockedAccount(
    @Req() req: Request,
    @Body() body: { platform?: string },
    @Res({ passthrough: true }) response: Response
  ) {
    const platform = body?.platform || 'web';
    return this.authService.unlockAndLogin(req.user as Account, response, platform);
  }

  // Unlock self-blocked account by token (no re-login required)
  @Public()
  @Post('/unlock-by-token')
  async unlockByToken(
    @Body() body: { unlockToken: string },
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.unlockByToken(body.unlockToken, response);
  }

  @Public()
  @Post('/refresh-token')
  refreshToken(
    @Res({ passthrough: true }) response: Response,
    @Body() body: { sessionId: string; platform?: string }
  ) {
    return this.authService.processNewToken(body.sessionId, response, body.platform);
  }

  @Get('/profile')
  getProfile(@UserInfo() user: any) {
    return user;
  }

  @Public()
  @Get('/decode/:type')
  decodeToken(@Req() request: Request, @Param() { type }: { type: string }) {
    const token: string = request.cookies['token'] as string;
    return this.authService.decodeToken(token, type);
  }

  // ==================== CHANGE PASSWORD (MFA) ====================

  // Step 1: Xác thực mật khẩu cũ → gửi OTP qua email
  @Post('/change-password/verify-old')
  async changePasswordVerifyOld(@Body() body: { oldPassword: string }, @UserInfo() user: any) {
    return this.authService.changePasswordVerifyOld(user._id.toString(), body.oldPassword);
  }

  // Step 2: Xác thực OTP → trả về resetToken tạm thời
  @Post('/change-password/verify-otp')
  async changePasswordVerifyOtp(@Body() body: { otp: string }, @UserInfo() user: any) {
    return this.authService.changePasswordVerifyOtp(user._id.toString(), body.otp);
  }

  // Step 3: Đặt mật khẩu mới (cần resetToken)
  @Post('/change-password/reset')
  async changePasswordReset(
    @Body() body: { resetToken: string; newPassword: string; confirmPassword: string },
    @UserInfo() user: any
  ) {
    return this.authService.changePasswordExecute(
      user._id.toString(),
      body.resetToken,
      body.newPassword,
      body.confirmPassword
    );
  }

  @Public()
  @Get('/qr/generate')
  async generateQR() {
    const uuid = await this.authService.generateQRSession();
    return { uuid };
  }

  @Public()
  @Get('/qr/status/:uuid')
  async getQRStatus(@Param('uuid') uuid: string) {
    const status = await this.authService.getQRStatus(uuid);
    if (!status) {
      return { status: 'EXPIRED' };
    }
    return status;
  }

  // Mobile app gọi API này khi quét QR lần 1
  @Post('/qr/scan')
  async scanQR(@Body() body: { uuid: string }, @UserInfo() user: any) {
    return this.authService.scanQRSession(body.uuid, user._id.toString());
  }

  // Mobile app gọi API này sau khi quét QR lần 2 (secure QR)
  @Post('/qr/confirm')
  async confirmQR(
    @Body() body: { uuid: string },
    @UserInfo() user: any,
    @Res({ passthrough: true }) response: Response
  ) {
    return this.authService.confirmQRLogin(body.uuid, user._id.toString(), response);
  }

  // Web gọi API này khi QR status = CONFIRMED để lấy token
  @Public()
  @Post('/qr/login')
  async loginByQR(@Body() body: { uuid: string }, @Res({ passthrough: true }) response: Response) {
    return this.authService.loginByQR(body.uuid, response);
  }
}
