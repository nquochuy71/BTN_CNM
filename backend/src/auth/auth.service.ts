import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Response } from 'express';

import { v4 as uuidv4 } from 'uuid';
import { AccountService } from '../account/account.service';
import { QRSessionData, RedisService } from '../redis/redis.service';
import { Account } from '../account/entities/account.entity';
import { MailService } from '../mail/mail.service';

const bcrypt = require('bcrypt');
const ms = require('ms');
const EMAIL_OTP_TTL_SECONDS = 10 * 60;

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

  async login(account: Account, response: Response) {
    if (!account) {
      throw new BadRequestException('Tài khoản không tồn tại');
    }

    const sessionId = account._id.toString();

    const payload = {
      fullname: account.firstName + ' ' + account.lastName,
      gender: account.gender,
      role: account.role,
      username: account.username,
      avatar: account.avatar,
      email: account.email,
      phone: account.phone,
      _id: sessionId,
    };

    const accessExpire = this.configService.get<string>('JWT_ACCESS_EXPIRE');
    const refreshExpire = this.configService.get<string>('JWT_REFRESH_EXPIRE');

    const access_token = this.createAccessToken(payload);

    const refresh_token = this.jwtService.sign(payload, {
      secret: this.configService.get<string>('JWT_REFRESH_TOKEN_SECRET'),
      expiresIn: Math.floor(ms(refreshExpire) / 1000), // ms → seconds
    });

    // Lưu refresh token vào Redis với key = "session:{userId}"
    const refreshTTL = Math.floor(ms(refreshExpire) / 1000);
    await this.redisService.setSession(sessionId, refresh_token, refreshTTL);

    this.logger.log(`🔑 [LOGIN] user=${payload.username} sessionId=${sessionId}`);
    this.logger.log(
      `🔑 [LOGIN] access_token TTL=${accessExpire}, refresh TTL=${refreshExpire} (${refreshTTL}s)`
    );

    return {
      access_token,
      sessionId,
      payload,
    };
  }

  async signup(
    signupData: {
      firstName: string;
      lastName: string;
      username?: string;
      phone: string;
      email: string;
      password: string;
      confirmPassword: string;
    },
    response: Response
  ) {
    if (signupData.password !== signupData.confirmPassword) {
      throw new BadRequestException('Mật khẩu nhập lại không khớp');
    }

    try {
      const newAccount = await this.accountService.create({
        firstName: signupData.firstName,
        lastName: signupData.lastName,
        phone: signupData.phone,
        email: signupData.email,
        username: signupData.username || signupData.phone,
        password: signupData.password,
      });

      try {
        await this.sendVerifyEmailOtp(signupData.email);
      } catch (mailError: any) {
        this.logger.warn(
          `Failed to send signup verification OTP to ${signupData.email}: ${mailError?.message || mailError}`
        );
      }

      return this.login(newAccount, response);
    } catch (error: any) {
      // MongoDB duplicate key error
      if (error?.code === 11000) {
        const field = Object.keys(error.keyPattern || {})[0];
        if (field === 'phone') throw new BadRequestException('Số điện thoại này đã được sử dụng');
        if (field === 'email') throw new BadRequestException('Email này đã được sử dụng');
        if (field === 'username') throw new BadRequestException('Username này đã được sử dụng');
        throw new BadRequestException('Thông tin đã tồn tại trong hệ thống');
      }
      throw error;
    }
  }

  // Refresh token bằng sessionId (lấy refresh từ Redis)
  processNewToken = async (sessionId: string, response: Response) => {
    this.logger.log(`🔄 [REFRESH] Received refresh request for sessionId=${sessionId}`);
    try {
      const refreshToken = await this.redisService.getSession(sessionId);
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

      const payload = {
        fullname: account.firstName + ' ' + account.lastName,
        gender: account.gender,
        role: account.role,
        username: account.username,
        avatar: account.avatar,
        email: account.email,
        phone: account.phone,
        _id: account._id.toString(),
      };

      const access_token = this.createAccessToken(payload);
      this.logger.log(`🔄 [REFRESH] ✅ New access_token issued for user=${payload.username}`);
      return { access_token, payload: { ...payload } };
    } catch (err: any) {
      this.logger.error(
        `🔄 [REFRESH] ❌ Failed for sessionId=${sessionId}: ${err?.message || err}`
      );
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

  async logout(sessionId: string, response: Response) {
    this.logger.log(`🚪 [LOGOUT] sessionId=${sessionId}`);
    // Xóa session trong Redis
    if (sessionId) {
      await this.redisService.deleteSession(sessionId);
      this.logger.log(`🚪 [LOGOUT] ✅ Redis session deleted: ${sessionId}`);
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
    await this.redisService.setOtp(this.getVerifyEmailOtpKey(normalizedEmail), otp, EMAIL_OTP_TTL_SECONDS);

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

    await this.accountService.setEmailVerified(account._id.toString());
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

    const cachedOtp = await this.redisService.getOtp(this.getForgotPasswordOtpKey(normalizedEmail));
    if (!cachedOtp || cachedOtp !== normalizedOtp) {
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

  // ==================== QR LOGIN ====================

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

    return this.login(account, response);
  }
}
