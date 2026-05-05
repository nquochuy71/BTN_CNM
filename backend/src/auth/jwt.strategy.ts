
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountService } from '../account/account.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {

    constructor(
        private configService: ConfigService,
        private accountService: AccountService,
    ) {
        const secret = configService.get<string>("JWT_ACCESS_TOKEN_SECRET");

        if (!secret) {
            throw new Error("JWT_ACCESS_TOKEN_SECRET is not defined in environment variables");
        }
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: secret,
        });
    }

    async validate(payload: any) {
        // Query the user to ensure they are not blocked or deleted
        if (payload._id) {
            const user = await this.accountService.findOne(payload._id);
            if (!user) {
                throw new UnauthorizedException('Tài khoản không tồn tại');
            }
            if (user.isBlocked || user.isDeleted || user.isActive === false) {
                throw new ForbiddenException('Tài khoản của bạn đã bị khóa hoặc xóa');
            }
        }
        
        return { ...payload };
    }
}
