import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { Account, AccountDocument } from '../account/entities/account.entity';
import { Public } from '../../decorators/customize';


/**
 * Controller tạo admin mặc định - CHỈ DÙNG CHO SETUP/DEV
 * 
 * Gọi: POST /api/v1/client/setup/seed-admin
 * Body: { "secretKey": "SETUP_SECRET_2024" }
 */
@Controller('setup')
export class SetupController {
  constructor(
    @InjectModel(Account.name) private readonly accountModel: Model<AccountDocument>,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('seed-admin')
  async seedAdmin(@Body('secretKey') secretKey: string) {
    const setupSecret = this.configService.get<string>('SETUP_SECRET_KEY');

    if (!setupSecret) {
      throw new BadRequestException('Setup secret is not configured');
    }

    // Bảo vệ bằng secret key cấu hình qua env để mọi EC2 dùng cùng một giá trị
    if (secretKey !== setupSecret) {
      throw new BadRequestException('Invalid secret key');
    }

    const ADMIN_PHONE    = '0900000000';
    const ADMIN_PASSWORD = 'admin@123456';
    const ADMIN_USERNAME = 'admin';

    const existing = await this.accountModel.findOne({ phone: ADMIN_PHONE });

    if (existing) {
      const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
      await this.accountModel.findByIdAndUpdate(existing._id, {
        password: hashedPassword,
        role: 'ADMIN',
        status: 'ACTIVE',
        isBlocked: false,
        isDeleted: false,
      });
      return {
        message: '⚡ Đã cập nhật mật khẩu Admin về admin@123456',
        phone: ADMIN_PHONE,
        password: ADMIN_PASSWORD,
      };
    }


    const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await this.accountModel.create({
      firstName:         'Admin',
      lastName:          'System',
      phone:             ADMIN_PHONE,
      username:          ADMIN_USERNAME,
      password:          hashedPassword,
      role:              'ADMIN',
      status:            'ACTIVE',
      authProvider:      'LOCAL',
      isActive:          true,
      isBlocked:         false,
      isDeleted:         false,
      mfaSetupCompleted: false,
      violationCount:    0,
      violationHistory:  [],
      isRestricted:      false,
    });

    return {
      message: '🎉 Tạo admin thành công!',
      credentials: {
        url:      'http://localhost:3001',
        phone:    ADMIN_PHONE,
        password: ADMIN_PASSWORD,
      },
    };
  }
}
