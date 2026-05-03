import { Module } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { PassportModule } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AccountModule } from '../account/account.module';
import { RedisModule } from '../redis/redis.module';
import { MailModule } from '../mail/mail.module';
import { JwtStrategy } from './jwt.strategy';
const ms = require('ms');

@Module({
  imports: [
    AccountModule,
    PassportModule,
    RedisModule,
    MailModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        return {
          secret: configService.get<string>('JWT_ACCESS_TOKEN_SECRET'),
          signOptions: {
            expiresIn: ms(configService.get<string>('JWT_ACCESS_EXPIRE') ?? '1h') / 1000,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtService, ConfigService, JwtStrategy],
  exports: [AuthService, JwtService, ConfigService],
})
export class AuthModule {}
