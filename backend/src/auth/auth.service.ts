import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';

import { v4 as uuidv4 } from 'uuid';
import { AccountService } from '../account/account.service';
import { QRSessionData, RedisService } from '../redis/redis.service';
import { Account } from '../account/entities/account.entity';
import { MailService } from '../mail/mail.service';
import { generateSecret, generateSync, verifySync, generateURI } from 'otplib';
import * as forge from 'node-forge';

const bcrypt = require('bcrypt');
const ms = require('ms');
const EMAIL_OTP_TTL_SECONDS = 10 * 60;
const RATE_LIMIT_MAX_SEND = 5; // Max OTP gửi / window
const RATE_LIMIT_MAX_VERIFY = 5; // Max lần thử OTP sai / window
const RATE_LIMIT_WINDOW = 15 * 60; // 15 phút
const SESSION_INACTIVITY_TIMEOUT = 24 * 60 * 60 * 1000; // 1 ngày (ms)

@Injectable()
export class AuthService {
  private readonly logger = new (require('@nestjs/common').Logger)('AuthService');
  constructor(
    private accountService: AccountService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private redisService: RedisService,
    private mailService: MailService
  ) {}

  private normalizeEmail(email: string): string {
    return (email || '').trim().toLowerCase();
  }

  private generateOtp(length = 6): string {
    const min = 10 ** (length - 1);
    const max = 10 ** length - 1;
    return String(Math.floor(Math.random() * (max - min + 1)) + min);
  }

  private getVerifyEmailOtpKey(email: string): string {
    return `verify-email:${this.normalizeEmail(email)}`;
  }

  private getForgotPasswordOtpKey(email: string): string {
    return `forgot-password:${this.normalizeEmail(email)}`;
  }

  private getChangePasswordOtpKey(userId: string): string {
    return `change-password:${userId}`;
  }

  // Verify account bằng phone hoặc username
  async verifyAccount(phoneOrUsername: string, passPlainText: string): Promise<any | null> {
    // Thử tìm bằng phone trước, nếu không có thì tìm bằng username
    let account = await this.accountService.findByPhone(phoneOrUsername);
    if (!account) {
      account = await this.accountService.findByUsername(phoneOrUsername);
    }
    if (!account) return null;

    const isCorrect = bcrypt.compareSync(passPlainText, account?.password || '');
    if (account && isCorrect) {
      return account;
    }
    return null;
  }

  async login(account: Account, response: Response, platform: string = 'web') {
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    if (account.isBlocked || account.isDeleted) {
      throw new BadRequestException('Tài khoản của bạn đã bị khóa do vi phạm tiêu chuẩn cộng đồng.');
    }

    const sessionId = account._id.toString();

    // Check if account is self-blocked (locked for 30 days)
    const settings = await this.accountService.getSettings(sessionId);
    if (settings.isSelfBlocked) {
      // Generate unlock token so user doesn't need to re-enter credentials
      const unlockToken = this.jwtService.sign(
        { _id: sessionId, purpose: 'unlock-account', platform },
        {
          secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
          expiresIn: 600, // 10 minutes
        }
      );
      await this.redisService.setOtp(`unlock:${sessionId}`, unlockToken, 600);

      return {
        selfBlocked: true,
        selfBlockExpireAt: settings.selfBlockExpireAt,
        unlockToken,
        userId: sessionId,
        message: 'Tài khoản đang bị tạm khóa',
      };
    }

    // Check if user has any MFA method enabled
    const mfaStatus = await this.accountService.getMfaStatus(sessionId);
    const enabledMethods: string[] = [];
    if (mfaStatus?.mfaEmailVerified) enabledMethods.push('email');
    if (mfaStatus?.mfaTotpEnabled) enabledMethods.push('totp');
    if (mfaStatus?.mfaRsaEnabled) enabledMethods.push('rsa');

    if (enabledMethods.length > 0) {
      // Return MFA challenge instead of full login
      const tempToken = this.jwtService.sign(
        { _id: sessionId, purpose: 'mfa-challenge', platform },
        {
          secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
          expiresIn: 300, // 5 minutes
        }
      );
      await this.redisService.setOtp(`mfa-challenge:${sessionId}`, tempToken, 300);

      return {
        requireMfa: true,
        mfaMethods: enabledMethods,
        tempToken,
        userId: sessionId,
      };
    }

    return this.issueTokens(account, response, platform);
  }

  async issueTokens(account: Account, response: Response, platform: string = 'web') {
    const sessionId = account._id.toString();
    const loginNonce = uuidv4();

    const payload = {
      fullname: account.firstName + ' ' + account.lastName,
      gender: account.gender,
      role: account.role,
      username: account.username,
      avatar: account.avatar,
      email: account.email,
      phone: account.phone,
      mfaSetupCompleted: account.mfaSetupCompleted || false,
      _id: sessionId,
      platform,
    };

    const accessExpire = this.configService.get<string>('JWT_ACCESS_EXPIRE');
    const refreshExpire = this.configService.get<string>('JWT_REFRESH_EXPIRE');

    const access_token = this.createAccessToken(payload);

    const refresh_token = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_TOKEN_SECRET'),
      expiresIn: Math.floor(ms(refreshExpire) / 1000),
    });

    const refreshTTL = Math.floor(ms(refreshExpire) / 1000);

    // Store session per platform in Redis (kicks previous session on same platform)
    await this.redisService.setPlatformSession(
      sessionId,
      platform,
      {
        refreshToken: refresh_token,
        platform,
        lastActivity: Date.now(),
        loginNonce,
      },
      refreshTTL
    );

    this.logger.log(
      `🔑 [LOGIN] user=${payload.username} sessionId=${sessionId} platform=${platform} nonce=${loginNonce}`
    );
    this.logger.log(
      `🔑 [LOGIN] access_token TTL=${accessExpire}, refresh TTL=${refreshExpire} (${refreshTTL}s)`
    );

    return {
      access_token,
      sessionId,
      platform,
      loginNonce,
      payload,
    };
  }

  async unlockAndLogin(account: Account, response: Response, platform: string = 'web') {
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }
    // Unblock the account first
    await this.accountService.unblockSelfAccount(account._id.toString());
    // Then proceed with normal login
    return this.login(account, response, platform);
  }

  async unlockByToken(unlockToken: string, response: Response) {
    try {
      const decoded = this.jwtService.verify(unlockToken, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      });
      if (decoded.purpose !== 'unlock-account') {
        throw new BadRequestException('Token không hợp lệ');
      }
      const cached = await this.redisService.getOtp(`unlock:${decoded._id}`);
      if (!cached || cached !== unlockToken) {
        throw new BadRequestException('Phiên mở khóa đã hết hạn. Vui lòng đăng nhập lại.');
      }
      await this.redisService.deleteOtp(`unlock:${decoded._id}`);

      const account = (await this.accountService.findOne(decoded._id)) as unknown as Account;
      if (!account) {
        throw new BadRequestException('Tài khoản không tồn tại');
      }
      await this.accountService.unblockSelfAccount(decoded._id);
      const platform = decoded.platform || 'web';
      return this.login(account, response, platform);
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException('Phiên mở khóa đã hết hạn. Vui lòng đăng nhập lại.');
    }
  }

  async checkPhoneExists(phone: string) {
    if (!phone) {
      return { exists: false };
    }
    const account = await this.accountService.findByPhone(phone);
    return { exists: !!account };
  }

  async signup(
    signupData: {
      firstName: string;
      lastName: string;
      phone: string;
      password: string;
      confirmPassword: string;
    },
    response: Response,
    platform: string = 'web'
  ) {
    if (signupData.password !== signupData.confirmPassword) {
      throw new BadRequestException('Mật khẩu nhập lại không khớp');
    }

    try {
      const newAccount = await this.accountService.create({
        firstName: signupData.firstName,
        lastName: signupData.lastName,
        phone: signupData.phone,
        password: signupData.password,
      });

      return this.login(newAccount, response, platform);
    } catch (error: any) {
      // MongoDB duplicate key error
      if (error?.code === 11000) {
        const field = Object.keys(error.keyPattern || {})[0];
        if (field === 'phone') throw new BadRequestException('Số điện thoại này đã được sử dụng');
        throw new BadRequestException('Thông tin đã tồn tại trong hệ thống');
      }
      throw error;
    }
  }

  // Refresh token bằng sessionId + platform (lấy refresh từ Redis)
  processNewToken = async (sessionId: string, response: Response, platform: string = 'web') => {
    this.logger.log(
      `🔄 [REFRESH] Received refresh request for sessionId=${sessionId} platform=${platform}`
    );
    try {
      // Try platform session first, fallback to legacy
      const platformSession = await this.redisService.getPlatformSession(sessionId, platform);
      let refreshToken: string | null = null;

      if (platformSession) {
        // Check 1-day inactivity timeout
        const now = Date.now();
        if (now - platformSession.lastActivity > SESSION_INACTIVITY_TIMEOUT) {
          this.logger.warn(
            `🔄 [REFRESH] ❌ Session inactive >1 day: ${sessionId} platform=${platform}`
          );
          await this.redisService.deletePlatformSession(sessionId, platform);
          throw new BadRequestException(
            'Phiên đã hết hạn do không hoạt động. Vui lòng đăng nhập lại.'
          );
        }
        refreshToken = platformSession.refreshToken;
        // Update lastActivity
        await this.redisService.updateSessionActivity(sessionId, platform);
      } else {
        // Fallback to legacy session
        refreshToken = await this.redisService.getSession(sessionId);
      }

      if (!refreshToken) {
        this.logger.warn(`🔄 [REFRESH] ❌ Session not found in Redis: ${sessionId}`);
        throw new BadRequestException('Session không tồn tại hoặc đã hết hạn');
      }
      this.logger.log(`🔄 [REFRESH] ✅ Found session in Redis for ${sessionId}`);

      const detailPayload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get<string>('JWT_REFRESH_TOKEN_SECRET'),
      });

      const account = (await this.accountService.findByUsername(detailPayload.username)) as Account;
      if (!account) {
        this.logger.warn(`🔄 [REFRESH] ❌ Account not found: ${detailPayload.username}`);
        throw new BadRequestException('Tài khoản không tồn tại');
      }
      if (account.isBlocked || account.isDeleted || account.isActive === false) {
        this.logger.warn(`🔄 [REFRESH] ❌ Account blocked/deleted: ${detailPayload.username}`);
        throw new BadRequestException('Tài khoản của bạn đã bị khóa hoặc xóa');
      }

      const payload = {
        fullname: account.firstName + ' ' + account.lastName,
        gender: account.gender,
        role: account.role,
        username: account.username,
        avatar: account.avatar,
        email: account.email,
        phone: account.phone,
        mfaSetupCompleted: account.mfaSetupCompleted || false,
        _id: account._id.toString(),
        platform,
      };

      const access_token = this.createAccessToken(payload);
      this.logger.log(`🔄 [REFRESH] ✅ New access_token issued for user=${payload.username}`);
      return { access_token, loginNonce: platformSession?.loginNonce, payload: { ...payload } };
    } catch (err: any) {
      this.logger.error(
        `🔄 [REFRESH] ❌ Failed for sessionId=${sessionId}: ${err?.message || err}`
      );
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException('Session không hợp lệ hoặc đã hết hạn');
    }
  };

  createAccessToken = (payload: any) => {
    const expiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRE');
    const access_token = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      expiresIn: Math.floor(ms(expiresIn) / 1000), // ms → seconds: "30s" → 30
    });
    return access_token;
  };

  decodeToken = (token: string, type: string) => {
    if (type === 'access') {
      return this.jwtService.verify(token, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      });
    }
    return this.jwtService.verify(token, {
      secret: this.configService.get<string>('JWT_REFRESH_TOKEN_SECRET'),
    });
  };

  async logout(sessionId: string, response: Response, platform?: string) {
    this.logger.log(`🚪 [LOGOUT] sessionId=${sessionId} platform=${platform || 'all'}`);
    if (sessionId) {
      if (platform) {
        await this.redisService.deletePlatformSession(sessionId, platform);
        this.logger.log(`🚪 [LOGOUT] ✅ Platform session deleted: ${sessionId}:${platform}`);
      } else {
        // Delete all sessions including legacy
        await this.redisService.deleteAllSessions(sessionId);
        this.logger.log(`🚪 [LOGOUT] ✅ All sessions deleted: ${sessionId}`);
      }
    }
    response.clearCookie('refresh_token');
    return { message: 'Đăng xuất thành công' };
  }

  async sendVerifyEmailOtp(email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    if (!normalizedEmail) {
      throw new BadRequestException('Email không hợp lệ');
    }

    const account = (await this.accountService.findByEmail(normalizedEmail)) as Account;
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    const otp = this.generateOtp();
    await this.redisService.setOtp(
      this.getVerifyEmailOtpKey(normalizedEmail),
      otp,
      EMAIL_OTP_TTL_SECONDS
    );

    await this.mailService.sendOtpEmail({
      toEmail: normalizedEmail,
      toName: `${account.firstName || ''} ${account.lastName || ''}`.trim() || account.username,
      otp,
      purpose: 'verify-email',
    });

    return {
      success: true,
      message: 'Đã gửi mã OTP xác thực email',
      ttlSeconds: EMAIL_OTP_TTL_SECONDS,
    };
  }

  async verifyEmailOtp(email: string, otp: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedOtp = (otp || '').trim();

    if (!normalizedEmail || !normalizedOtp) {
      throw new BadRequestException('Email hoặc OTP không hợp lệ');
    }

    const account = (await this.accountService.findByEmail(normalizedEmail)) as Account;
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    const cachedOtp = await this.redisService.getOtp(this.getVerifyEmailOtpKey(normalizedEmail));
    if (!cachedOtp || cachedOtp !== normalizedOtp) {
      throw new BadRequestException('OTP không hợp lệ hoặc đã hết hạn');
    }

    await this.redisService.deleteOtp(this.getVerifyEmailOtpKey(normalizedEmail));

    return {
      success: true,
      message: 'Xác thực email thành công',
    };
  }

  async sendForgotPasswordOtp(email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    if (!normalizedEmail) {
      throw new BadRequestException('Email không hợp lệ');
    }

    // Rate limiting: tối đa 5 lần gửi OTP / 15 phút
    const rateLimitKey = `forgot-send:${normalizedEmail}`;
    const allowed = await this.redisService.checkRateLimit(rateLimitKey, RATE_LIMIT_MAX_SEND);
    if (!allowed) {
      throw new BadRequestException('Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.');
    }
    await this.redisService.incrementRateLimit(rateLimitKey, RATE_LIMIT_WINDOW);

    const account = (await this.accountService.findByEmail(normalizedEmail)) as Account;
    if (!account) {
      return {
        success: true,
        message: 'Nếu email tồn tại, hệ thống đã gửi OTP đặt lại mật khẩu',
      };
    }

    const otp = this.generateOtp();
    await this.redisService.setOtp(
      this.getForgotPasswordOtpKey(normalizedEmail),
      otp,
      EMAIL_OTP_TTL_SECONDS
    );

    await this.mailService.sendOtpEmail({
      toEmail: normalizedEmail,
      toName: `${account.firstName || ''} ${account.lastName || ''}`.trim() || account.username,
      otp,
      purpose: 'forgot-password',
    });

    return {
      success: true,
      message: 'Nếu email tồn tại, hệ thống đã gửi OTP đặt lại mật khẩu',
      ttlSeconds: EMAIL_OTP_TTL_SECONDS,
    };
  }

  async verifyForgotPasswordOtp(email: string, otp: string) {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedOtp = (otp || '').trim();

    if (!normalizedEmail || !normalizedOtp) {
      throw new BadRequestException('Email hoặc OTP không hợp lệ');
    }

    // Rate limiting: tối đa 5 lần thử OTP sai / 15 phút
    const rateLimitKey = `forgot-verify:${normalizedEmail}`;
    const allowed = await this.redisService.checkRateLimit(rateLimitKey, RATE_LIMIT_MAX_VERIFY);
    if (!allowed) {
      throw new BadRequestException('Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.');
    }

    const cachedOtp = await this.redisService.getOtp(this.getForgotPasswordOtpKey(normalizedEmail));
    if (!cachedOtp || cachedOtp !== normalizedOtp) {
      await this.redisService.incrementRateLimit(rateLimitKey, RATE_LIMIT_WINDOW);
      throw new BadRequestException('OTP không hợp lệ hoặc đã hết hạn');
    }

    return {
      success: true,
      message: 'OTP hợp lệ',
    };
  }

  async resetPasswordWithOtp(
    email: string,
    otp: string,
    newPassword: string,
    confirmPassword: string
  ) {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedOtp = (otp || '').trim();

    if (!normalizedEmail || !normalizedOtp) {
      throw new BadRequestException('Email hoặc OTP không hợp lệ');
    }

    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('Mật khẩu mới phải có ít nhất 6 ký tự');
    }

    if (newPassword !== confirmPassword) {
      throw new BadRequestException('Mật khẩu nhập lại không khớp');
    }

    const account = (await this.accountService.findByEmail(normalizedEmail)) as Account;
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    const cachedOtp = await this.redisService.getOtp(this.getForgotPasswordOtpKey(normalizedEmail));
    if (!cachedOtp || cachedOtp !== normalizedOtp) {
      throw new BadRequestException('OTP không hợp lệ hoặc đã hết hạn');
    }

    await this.accountService.updatePasswordByUserId(account._id.toString(), newPassword);
    await this.redisService.deleteOtp(this.getForgotPasswordOtpKey(normalizedEmail));

    await this.redisService.deleteSession(account._id.toString());

    return {
      success: true,
      message: 'Đặt lại mật khẩu thành công',
    };
  }

  // ==================== CHANGE PASSWORD (MFA) ====================

  /**
   * Step 1: Xác thực mật khẩu cũ → gửi OTP qua email
   */
  async changePasswordVerifyOld(userId: string, oldPassword: string) {
    if (!oldPassword) {
      throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại');
    }

    const account = (await this.accountService.findOne(userId)) as any;
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    // Lấy account có password (findOne đã loại bỏ password)
    const fullAccount = (await this.accountService.findByUsername(account.username)) as Account;
    if (!fullAccount) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    const isCorrect = bcrypt.compareSync(oldPassword, fullAccount.password || '');
    if (!isCorrect) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }

    // Rate limiting
    const rateLimitKey = `change-send:${userId}`;
    const allowed = await this.redisService.checkRateLimit(rateLimitKey, RATE_LIMIT_MAX_SEND);
    if (!allowed) {
      throw new BadRequestException('Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau 15 phút.');
    }
    await this.redisService.incrementRateLimit(rateLimitKey, RATE_LIMIT_WINDOW);

    const email = this.normalizeEmail(fullAccount.email);
    if (!email) {
      throw new BadRequestException('Tài khoản chưa có email. Vui lòng cập nhật email trước.');
    }

    const otp = this.generateOtp();
    await this.redisService.setOtp(
      this.getChangePasswordOtpKey(userId),
      otp,
      EMAIL_OTP_TTL_SECONDS
    );

    await this.mailService.sendOtpEmail({
      toEmail: email,
      toName:
        `${fullAccount.firstName || ''} ${fullAccount.lastName || ''}`.trim() ||
        fullAccount.username,
      otp,
      purpose: 'change-password',
    });

    // Mask email: t***@gmail.com
    const [localPart, domain] = email.split('@');
    const maskedEmail =
      localPart.length > 2 ? localPart[0] + '***' + '@' + domain : localPart + '@' + domain;

    this.logger.log(`🔐 [CHANGE_PASSWORD] Step 1: OTP sent to ${maskedEmail} for user ${userId}`);

    return {
      success: true,
      message: 'Đã gửi mã OTP xác thực đến email của bạn',
      maskedEmail,
      ttlSeconds: EMAIL_OTP_TTL_SECONDS,
    };
  }

  /**
   * Step 2: Xác thực OTP → Trả về resetToken tạm thời (5 phút)
   */
  async changePasswordVerifyOtp(userId: string, otp: string) {
    const normalizedOtp = (otp || '').trim();
    if (!normalizedOtp) {
      throw new BadRequestException('Vui lòng nhập mã OTP');
    }

    // Rate limiting
    const rateLimitKey = `change-verify:${userId}`;
    const allowed = await this.redisService.checkRateLimit(rateLimitKey, RATE_LIMIT_MAX_VERIFY);
    if (!allowed) {
      throw new BadRequestException('Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.');
    }

    const cachedOtp = await this.redisService.getOtp(this.getChangePasswordOtpKey(userId));
    if (!cachedOtp || cachedOtp !== normalizedOtp) {
      await this.redisService.incrementRateLimit(rateLimitKey, RATE_LIMIT_WINDOW);
      throw new BadRequestException('OTP không hợp lệ hoặc đã hết hạn');
    }

    // Xóa OTP sau khi verify thành công
    await this.redisService.deleteOtp(this.getChangePasswordOtpKey(userId));

    // Tạo resetToken tạm thời (5 phút)
    const resetToken = this.jwtService.sign(
      { userId, purpose: 'change-password' },
      {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
        expiresIn: 300, // 5 phút
      }
    );

    this.logger.log(`🔐 [CHANGE_PASSWORD] Step 2: OTP verified for user ${userId}`);

    return {
      success: true,
      message: 'OTP hợp lệ. Vui lòng nhập mật khẩu mới.',
      resetToken,
    };
  }

  /**
   * Step 3: Đổi mật khẩu (cần resetToken từ Step 2)
   */
  async changePasswordExecute(
    userId: string,
    resetToken: string,
    newPassword: string,
    confirmPassword: string
  ) {
    if (!resetToken) {
      throw new BadRequestException('Phiên xác thực không hợp lệ. Vui lòng thực hiện lại.');
    }

    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('Mật khẩu mới phải có ít nhất 6 ký tự');
    }

    if (newPassword !== confirmPassword) {
      throw new BadRequestException('Mật khẩu nhập lại không khớp');
    }

    // Verify resetToken
    try {
      const decoded = this.jwtService.verify(resetToken, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      });

      if (decoded.userId !== userId || decoded.purpose !== 'change-password') {
        throw new BadRequestException('Phiên xác thực không hợp lệ');
      }
    } catch {
      throw new BadRequestException('Phiên xác thực đã hết hạn. Vui lòng thực hiện lại.');
    }

    // Đổi mật khẩu
    await this.accountService.updatePasswordByUserId(userId, newPassword);

    // Xóa session (đăng xuất tất cả phiên)
    await this.redisService.deleteSession(userId);

    this.logger.log(
      `🔐 [CHANGE_PASSWORD] Step 3: Password changed for user ${userId}. All sessions revoked.`
    );

    return {
      success: true,
      message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.',
    };
  }

  // ==================== MFA LOGIN CHALLENGE ====================

  private async verifyMfaTempToken(tempToken: string): Promise<string> {
    try {
      const decoded = this.jwtService.verify(tempToken, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      });
      if (decoded.purpose !== 'mfa-challenge') {
        throw new BadRequestException('Token không hợp lệ');
      }
      const cached = await this.redisService.getOtp(`mfa-challenge:${decoded._id}`);
      if (!cached || cached !== tempToken) {
        throw new BadRequestException('Phiên xác thực đã hết hạn');
      }
      return decoded._id;
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException('Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.');
    }
  }

  private extractPlatformFromTempToken(tempToken: string): string {
    try {
      const decoded = this.jwtService.verify(tempToken, {
        secret: this.configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
      });
      return decoded.platform || 'web';
    } catch {
      return 'web';
    }
  }

  async mfaChallengeEmail(tempToken: string, response: Response) {
    const userId = await this.verifyMfaTempToken(tempToken);
    const account = await this.accountService.getMfaStatus(userId);
    if (!account?.mfaEmailVerified || !account?.email) {
      throw new BadRequestException('Phương thức xác thực email chưa được thiết lập');
    }
    const otp = this.generateOtp();
    await this.redisService.setOtp(`mfa-login-email:${userId}`, otp, EMAIL_OTP_TTL_SECONDS);
    const fullAccount = (await this.accountService.findOne(userId)) as any;
    await this.mailService.sendOtpEmail({
      toEmail: account.email,
      toName: `${fullAccount?.firstName || ''} ${fullAccount?.lastName || ''}`.trim(),
      otp,
      purpose: 'mfa-email-setup',
    });
    const [localPart, domain] = account.email.split('@');
    const maskedEmail = localPart.length > 2 ? localPart[0] + '***@' + domain : account.email;
    return { success: true, message: 'Đã gửi mã OTP xác thực', maskedEmail };
  }

  async mfaChallengeEmailVerify(tempToken: string, otp: string, response: Response) {
    const userId = await this.verifyMfaTempToken(tempToken);
    const platform = this.extractPlatformFromTempToken(tempToken);
    const cached = await this.redisService.getOtp(`mfa-login-email:${userId}`);
    if (!cached || cached !== otp.trim()) {
      throw new BadRequestException('OTP không hợp lệ hoặc đã hết hạn');
    }
    await this.redisService.deleteOtp(`mfa-login-email:${userId}`);
    await this.redisService.deleteOtp(`mfa-challenge:${userId}`);
    const account = (await this.accountService.findOne(userId)) as unknown as Account;
    return this.issueTokens(account, response, platform);
  }

  async mfaChallengeTotp(tempToken: string, token: string, response: Response) {
    const userId = await this.verifyMfaTempToken(tempToken);
    const platform = this.extractPlatformFromTempToken(tempToken);
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    if (!dbAccount?.totpSecret || !dbAccount?.mfaTotpEnabled) {
      throw new BadRequestException('Phương thức TOTP chưa được thiết lập');
    }
    const result = verifySync({ token: token.trim(), secret: dbAccount.totpSecret });
    if (!result.valid) throw new BadRequestException('Mã xác thực không hợp lệ');
    await this.redisService.deleteOtp(`mfa-challenge:${userId}`);
    const account = (await this.accountService.findOne(userId)) as unknown as Account;
    return this.issueTokens(account, response, platform);
  }

  async mfaChallengeRsa(
    tempToken: string,
    signature: string,
    challenge: string,
    response: Response
  ) {
    const userId = await this.verifyMfaTempToken(tempToken);
    const platform = this.extractPlatformFromTempToken(tempToken);
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    if (!dbAccount?.rsaPublicKey || !dbAccount?.mfaRsaEnabled) {
      throw new BadRequestException('Phương thức RSA chưa được thiết lập');
    }
    try {
      const publicKey = forge.pki.publicKeyFromPem(dbAccount.rsaPublicKey);
      const md = forge.md.sha256.create();
      md.update(challenge, 'utf8');
      const signatureBytes = forge.util.decode64(signature);
      const isValid = publicKey.verify(md.digest().bytes(), signatureBytes);
      if (!isValid) throw new Error('Invalid');
    } catch {
      throw new BadRequestException('Chữ ký RSA không hợp lệ');
    }
    await this.redisService.deleteOtp(`mfa-challenge:${userId}`);
    const account = (await this.accountService.findOne(userId)) as unknown as Account;
    return this.issueTokens(account, response, platform);
  }

  async mfaSupportRequest(
    tempToken: string,
    body: { reason: string; contactEmail: string; contactPhone?: string }
  ) {
    let userId: string;
    try {
      userId = await this.verifyMfaTempToken(tempToken);
    } catch {
      throw new BadRequestException('Phiên không hợp lệ. Vui lòng đăng nhập lại.');
    }
    const account = (await this.accountService.findOne(userId)) as any;
    this.logger.warn(
      `🆘 [MFA_SUPPORT] userId=${userId} phone=${account?.phone} reason="${body.reason}" contact=${body.contactEmail}`
    );
    // In production: save to DB collection, send notification email to admin, etc.
    return {
      success: true,
      message: 'Yêu cầu hỗ trợ đã được gửi. Chúng tôi sẽ liên hệ bạn trong vòng 24h.',
    };
  }

  // ==================== QR LOGIN ====================

  // ==================== MFA VERIFICATION SETUP ====================

  async getMfaStatus(userId: string) {
    const account = await this.accountService.getMfaStatus(userId);
    if (!account) throw new BadRequestException('Tài khoản không tồn tại');
    return {
      skipVerifyCount: account.skipVerifyCount || 0,
      mfaEmailVerified: account.mfaEmailVerified || false,
      mfaTotpEnabled: account.mfaTotpEnabled || false,
      mfaRsaEnabled: account.mfaRsaEnabled || false,
      mfaSetupCompleted: account.mfaSetupCompleted || false,
      email: account.email || null,
      canSkip: (account.skipVerifyCount || 0) < 5,
    };
  }

  async skipVerification(userId: string) {
    const account = await this.accountService.getMfaStatus(userId);
    if (!account) throw new BadRequestException('Tài khoản không tồn tại');
    if ((account.skipVerifyCount || 0) >= 5) {
      throw new BadRequestException('Bạn đã hết lượt bỏ qua. Vui lòng thiết lập xác thực.');
    }
    await this.accountService.incrementSkipCount(userId);
    return { success: true, skipCount: (account.skipVerifyCount || 0) + 1 };
  }

  // --- MFA Method 1: Email Verification ---
  async setupEmailSendOtp(userId: string, email: string) {
    const normalizedEmail = this.normalizeEmail(email);
    if (!normalizedEmail) throw new BadRequestException('Email không hợp lệ');

    const otp = this.generateOtp();
    const key = `mfa-email:${userId}`;
    await this.redisService.setOtp(
      key,
      JSON.stringify({ otp, email: normalizedEmail }),
      EMAIL_OTP_TTL_SECONDS
    );

    const account = (await this.accountService.findOne(userId)) as any;
    await this.mailService.sendOtpEmail({
      toEmail: normalizedEmail,
      toName: `${account?.firstName || ''} ${account?.lastName || ''}`.trim(),
      otp,
      purpose: 'mfa-email-setup',
    });

    return {
      success: true,
      message: 'Đã gửi mã OTP xác thực email',
      ttlSeconds: EMAIL_OTP_TTL_SECONDS,
    };
  }

  async setupEmailVerifyOtp(userId: string, otp: string) {
    const key = `mfa-email:${userId}`;
    const cached = await this.redisService.getOtp(key);
    if (!cached) throw new BadRequestException('OTP đã hết hạn');

    const { otp: savedOtp, email } = JSON.parse(cached);
    if (savedOtp !== otp.trim()) throw new BadRequestException('OTP không hợp lệ');

    await this.accountService.setMfaEmailVerified(userId, email);
    await this.redisService.deleteOtp(key);
    await this.accountService.checkAndSetMfaCompleted(userId);

    return { success: true, message: 'Xác thực email thành công' };
  }

  // --- MFA Method 2: TOTP (Microsoft Authenticator) ---
  async setupTotpGenerate(userId: string) {
    const account = (await this.accountService.findOne(userId)) as any;
    if (!account) throw new BadRequestException('Tài khoản không tồn tại');

    const secret = generateSecret();
    await this.accountService.setTotpSecret(userId, secret);

    const accountName = account.phone || account.username || 'user';
    const otpauthUrl = generateURI({ label: accountName, issuer: 'SocialChat', secret });

    return {
      success: true,
      secret,
      otpauthUrl,
      message: 'Quét mã QR bằng Microsoft Authenticator hoặc nhập secret key',
    };
  }

  async setupTotpVerify(userId: string, token: string) {
    const account = (await this.accountService.findOne(userId)) as any;
    if (!account) throw new BadRequestException('Tài khoản không tồn tại');

    // Get the TOTP secret from DB (findOne may not include it)
    const fullAccount = (await this.accountService.getMfaStatus(userId)) as any;
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    const totpSecret = dbAccount?.totpSecret;

    if (!totpSecret) throw new BadRequestException('Chưa khởi tạo TOTP. Vui lòng tạo lại.');

    const result = verifySync({ token: token.trim(), secret: totpSecret });
    if (!result.valid) throw new BadRequestException('Mã xác thực không hợp lệ');

    await this.accountService.enableTotp(userId);
    await this.accountService.checkAndSetMfaCompleted(userId);

    return { success: true, message: 'Xác thực TOTP thành công' };
  }

  // --- MFA Reset: TOTP (verify current code, generate new secret) ---
  async resetTotpWithVerification(userId: string, currentToken: string) {
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    if (!dbAccount?.mfaTotpEnabled || !dbAccount?.totpSecret) {
      throw new BadRequestException('TOTP chưa được thiết lập');
    }

    const result = verifySync({ token: currentToken.trim(), secret: dbAccount.totpSecret });
    if (!result.valid) throw new BadRequestException('Mã xác thực hiện tại không hợp lệ');

    // Generate new secret
    const secret = generateSecret();
    await this.accountService.setTotpSecret(userId, secret);
    // Disable TOTP until user verifies new code
    await (this.accountService as any).accountModel.findByIdAndUpdate(userId, {
      mfaTotpEnabled: false,
    });

    const accountName = dbAccount.phone || dbAccount.username || 'user';
    const otpauthUrl = generateURI({ label: accountName, issuer: 'SocialChat', secret });

    return { success: true, secret, otpauthUrl, message: 'Đã tạo mã TOTP mới. Vui lòng xác nhận.' };
  }

  // --- MFA Reset: Email (send OTP to current email, then allow re-setup) ---
  async resetMfaEmailSendOtp(userId: string) {
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    if (!dbAccount?.mfaEmailVerified || !dbAccount?.email) {
      throw new BadRequestException('Email MFA chưa được thiết lập');
    }

    const otp = this.generateOtp();
    const key = `mfa-email-reset:${userId}`;
    await this.redisService.setOtp(
      key,
      JSON.stringify({ otp, email: dbAccount.email }),
      EMAIL_OTP_TTL_SECONDS
    );

    await this.mailService.sendOtpEmail({
      toEmail: dbAccount.email,
      toName: `${dbAccount.firstName || ''} ${dbAccount.lastName || ''}`.trim(),
      otp,
      purpose: 'mfa-email-setup',
    });

    const masked = dbAccount.email.replace(/(.{2})(.*)(@.*)/, '$1***$3');
    return { success: true, maskedEmail: masked, message: 'Đã gửi mã xác thực đến email hiện tại' };
  }

  async resetMfaEmailVerify(userId: string, otp: string) {
    const key = `mfa-email-reset:${userId}`;
    const cached = await this.redisService.getOtp(key);
    if (!cached) throw new BadRequestException('OTP đã hết hạn');

    const { otp: savedOtp } = JSON.parse(cached);
    if (savedOtp !== otp.trim()) throw new BadRequestException('OTP không hợp lệ');

    // Reset email MFA so user can set up new email
    await (this.accountService as any).accountModel.findByIdAndUpdate(userId, {
      mfaEmailVerified: false,
    });
    await this.redisService.deleteOtp(key);

    return { success: true, message: 'Xác thực thành công. Bạn có thể thiết lập email mới.' };
  }

  // --- MFA Method 3: RSA Key Pair ---
  async setupRsaGenerate(userId: string) {
    const account = (await this.accountService.findOne(userId)) as any;
    if (!account) throw new BadRequestException('Tài khoản không tồn tại');

    // Generate RSA 2048-bit key pair
    const keypair = forge.pki.rsa.generateKeyPair({ bits: 2048 });
    const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
    const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);

    // Store public key in DB
    await this.accountService.setRsaPublicKey(userId, publicKeyPem);
    await this.accountService.checkAndSetMfaCompleted(userId);

    return {
      success: true,
      privateKeyPem,
      username: account.username,
      message: 'Tải file .pem về máy và giữ an toàn. File này cần thiết khi đăng nhập.',
    };
  }

  // Verify RSA signature during login
  async verifyRsaSignature(userId: string, signature: string, challenge: string) {
    const dbAccount = await (this.accountService as any).accountModel?.findById(userId);
    if (!dbAccount?.rsaPublicKey) throw new BadRequestException('Chưa thiết lập RSA');

    try {
      const publicKey = forge.pki.publicKeyFromPem(dbAccount.rsaPublicKey);
      const md = forge.md.sha256.create();
      md.update(challenge, 'utf8');
      const signatureBytes = forge.util.decode64(signature);
      const isValid = publicKey.verify(md.digest().bytes(), signatureBytes);
      if (!isValid) throw new BadRequestException('Chữ ký RSA không hợp lệ');
      return { success: true };
    } catch {
      throw new BadRequestException('Xác thực RSA thất bại');
    }
  }

  // ==================== QR LOGIN (original) ====================

  async generateQRSession(): Promise<string> {
    const uuid = uuidv4();
    this.logger.log(`📱 [QR_LOGIN] 1. Web generating new QR session: ${uuid}`);
    await this.redisService.setQRSession(uuid, { status: 'PENDING' }, 120);
    return uuid;
  }

  async getQRStatus(uuid: string): Promise<QRSessionData | null> {
    const session = await this.redisService.getQRSession(uuid);
    this.logger.log(`📱 [QR_LOGIN] 2. Web polling status for ${uuid}: ${JSON.stringify(session)}`);
    return session;
  }

  async scanQRSession(uuid: string, userId: string) {
    this.logger.log(`📱 [QR_LOGIN] 2.5. Mobile user=${userId} SCANNING QR 1: uuid=${uuid}`);
    const session = await this.redisService.getQRSession(uuid);
    if (!session || session.status !== 'PENDING') {
      this.logger.error(
        `📱 [QR_LOGIN] ❌ Scan failed for ${uuid}: session=${JSON.stringify(session)}`
      );
      throw new BadRequestException('QR đã hết hạn hoặc không hợp lệ');
    }

    // Sinh ra mã bảo mật cho QR 2
    const secureUuid = uuidv4();
    await this.redisService.setQRSession(
      secureUuid,
      { status: 'PENDING_SECURE', originalUuid: uuid },
      15
    );

    // Cập nhật QR 1 để Web nhận tín hiệu
    await this.redisService.setQRSession(uuid, { status: 'SCANNED', userId, secureUuid }, 15);
    this.logger.log(`📱 [QR_LOGIN] ✅ QR 1 ${uuid} scanned! Generated secure QR: ${secureUuid}`);

    return { success: true, secureUuid };
  }

  async confirmQRLogin(uuid: string, userId: string, response: Response) {
    this.logger.log(`📱 [QR_LOGIN] 3. Mobile user=${userId} confirming QR uuid=${uuid}`);
    const session = await this.redisService.getQRSession(uuid);
    // Hỗ trợ luồng chuẩn: Mã quét là mã PENDING_SECURE (Lần 2)
    if (!session || (session.status !== 'PENDING_SECURE' && session.status !== 'PENDING')) {
      this.logger.error(
        `📱 [QR_LOGIN] ❌ Confirm failed for ${uuid}: session=${JSON.stringify(session)}`
      );
      throw new BadRequestException('QR đã hết hạn hoặc không hợp lệ');
    }

    const account = await this.accountService.findOne(userId);
    if (!account) {
      this.logger.error(`📱 [QR_LOGIN] ❌ Account not found: ${userId}`);
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    await this.redisService.setQRSession(uuid, { status: 'CONFIRMED', userId }, 60);
    this.logger.log(`📱 [QR_LOGIN] ✅ QR ${uuid} confirmed successfully!`);

    return { success: true };
  }

  async loginByQR(uuid: string, response: Response) {
    this.logger.log(`📱 [QR_LOGIN] 4. Web attempting to login with QR uuid=${uuid}`);
    const session = await this.redisService.getQRSession(uuid);
    if (!session || session.status !== 'CONFIRMED' || !session.userId) {
      this.logger.error(
        `📱 [QR_LOGIN] ❌ Login failed for ${uuid}: status=${JSON.stringify(session)}`
      );
      throw new BadRequestException('QR chưa được xác nhận');
    }

    const account = (await this.accountService.findOne(session.userId)) as unknown as Account;
    if (!account) {
      this.logger.error(`📱 [QR_LOGIN] ❌ Account not found for userId=${session.userId}`);
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    // Xóa QR session
    this.logger.log(`📱 [QR_LOGIN] ✅ Web successfully logged in. Deleting QR session ${uuid}.`);
    await this.redisService.deleteQRSession(uuid);

    return this.login(account, response, 'web');
  }
}
