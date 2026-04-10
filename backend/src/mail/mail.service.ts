import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class MailService {
  private readonly logger = new Logger('MailService');

  constructor(private readonly configService: ConfigService) {}

  async sendOtpEmail(params: {
    toEmail: string;
    toName?: string;
    otp: string;
    purpose: 'verify-email' | 'forgot-password' | 'change-password' | 'mfa-email-setup';
  }): Promise<void> {
    const apiKey = this.configService.get<string>('BREVO_API_KEY');
    const senderEmail = this.configService.get<string>('BREVO_SENDER_EMAIL');
    const senderName = this.configService.get<string>('BREVO_SENDER_NAME') || 'Chat Social';

    if (!apiKey || !senderEmail) {
      throw new Error('Brevo configuration is missing (BREVO_API_KEY or BREVO_SENDER_EMAIL)');
    }

    const subject =
      params.purpose === 'verify-email'
        ? 'Ma xac thuc email dang ky tai khoan'
        : params.purpose === 'change-password'
          ? 'Ma OTP xac thuc doi mat khau'
          : params.purpose === 'mfa-email-setup'
            ? 'Ma OTP xac thuc email bao mat'
            : 'Ma OTP dat lai mat khau';

    const htmlContent = this.buildOtpEmailTemplate({
      otp: params.otp,
      purpose: params.purpose,
      toName: params.toName,
    });

    await axios.post(
      'https://api.brevo.com/v3/smtp/email',
      {
        sender: {
          email: senderEmail,
          name: senderName,
        },
        to: [
          {
            email: params.toEmail,
            name: params.toName || params.toEmail,
          },
        ],
        subject,
        htmlContent,
      },
      {
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        timeout: 10000,
      }
    );

    this.logger.log(`OTP email sent to ${params.toEmail} for ${params.purpose}`);
  }

  private buildOtpEmailTemplate(params: {
    otp: string;
    purpose: 'verify-email' | 'forgot-password' | 'change-password' | 'mfa-email-setup';
    toName?: string;
  }): string {
    const title =
      params.purpose === 'verify-email'
        ? 'Xac thuc email dang ky'
        : params.purpose === 'change-password'
          ? 'Xac thuc doi mat khau'
          : params.purpose === 'mfa-email-setup'
            ? 'Xac thuc email bao mat'
            : 'Xac thuc dat lai mat khau';

    const description =
      params.purpose === 'verify-email'
        ? 'Su dung ma OTP ben duoi de xac thuc email dang ky tai khoan cua ban.'
        : params.purpose === 'change-password'
          ? 'Ban vua yeu cau doi mat khau. Su dung ma OTP ben duoi de xac thuc. Vui long khong chia se ma nay cho bat ky ai.'
          : params.purpose === 'mfa-email-setup'
            ? 'Su dung ma OTP ben duoi de xac thuc email lam phuong thuc bao mat tai khoan.'
            : 'Su dung ma OTP ben duoi de dat lai mat khau. Vui long khong chia se ma nay cho bat ky ai.';

    return `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #111827;">
        <h2 style="margin-bottom: 8px;">${title}</h2>
        <p>Xin chao ${params.toName || 'ban'},</p>
        <p>${description}</p>
        <div style="margin: 16px 0;">
          <span
            style="display: inline-block; padding: 12px 18px; font-size: 24px; letter-spacing: 4px; font-weight: 700; background: #EFF6FF; color: #1D4ED8; border-radius: 8px;"
          >
            ${params.otp}
          </span>
        </div>
        <p>Ma co hieu luc trong 10 phut.</p>
        <p style="color: #6B7280;">Neu ban khong thuc hien yeu cau nay, vui long bo qua email.</p>
      </div>
    `;
  }
}
