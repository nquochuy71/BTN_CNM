
import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from 'src/auth/auth.service';
import { Account } from 'src/account/entities/account.entity';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
    constructor(
        private authService: AuthService
    ) {
        super({
            usernameField: 'phone', // Đổi sang dùng SĐT đăng nhập
            passwordField: 'password'
        });
    }

    async validate(phone: string, password: string): Promise<Account> {
        const account = await this.authService.verifyAccount(phone, password);
        if (!account) {
            throw new UnauthorizedException("Số điện thoại hoặc mật khẩu không chính xác");
        }
        return account;
    }
}
