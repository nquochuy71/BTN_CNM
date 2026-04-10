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
        ? 'Mã xác thực email đăng ký tài khoản'
        : params.purpose === 'change-password'
          ? 'Mã OTP xác thực đổi mật khẩu'
          : params.purpose === 'mfa-email-setup'
            ? 'Mã OTP xác thực email bảo mật'
            : 'Mã OTP đặt lại mật khẩu';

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
        ? 'Xác thực email đăng ký'
        : params.purpose === 'change-password'
          ? 'Xác thực đổi mật khẩu'
          : params.purpose === 'mfa-email-setup'
            ? 'Xác thực email bảo mật'
            : 'Xác thực đặt lại mật khẩu';

    const description =
      params.purpose === 'verify-email'
        ? 'Sử dụng mã OTP bên dưới để xác thực email đăng ký tài khoản của bạn.'
        : params.purpose === 'change-password'
          ? 'Bạn vừa yêu cầu đổi mật khẩu. Sử dụng mã OTP bên dưới để xác thực. Vui lòng không chia sẻ mã này cho bất kỳ ai.'
          : params.purpose === 'mfa-email-setup'
            ? 'Sử dụng mã OTP bên dưới để xác thực email làm phương thức bảo mật tài khoản.'
            : 'Sử dụng mã OTP bên dưới để đặt lại mật khẩu. Vui lòng không chia sẻ mã này cho bất kỳ ai.';

    return `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #111827;">
        <h2 style="margin-bottom: 8px;">${title}</h2>
        <p>Xin chào ${params.toName || 'bạn'},</p>
        <p>${description}</p>
        <div style="margin: 16px 0;">
          <span
            style="display: inline-block; padding: 12px 18px; font-size: 24px; letter-spacing: 4px; font-weight: 700; background: #EFF6FF; color: #1D4ED8; border-radius: 8px;"
          >
            ${params.otp}
          </span>
        </div>
        <p>Mã có hiệu lực trong 10 phút.</p>
        <p style="color: #6B7280;">Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.</p>
      </div>
    `;
  }
}
