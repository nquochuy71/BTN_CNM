import { IsNotEmpty, IsEmail, Matches, MinLength, IsOptional } from 'class-validator';

export class CreateAccountDto {
    @IsNotEmpty({ message: "Họ không được để trống" })
    firstName: string;

    @IsNotEmpty({ message: "Tên không được để trống" })
    lastName: string;

    @IsNotEmpty({ message: "Số điện thoại không được để trống" })
    @Matches(/^(0[3|5|7|8|9])+([0-9]{8})$/, { message: "Số điện thoại không hợp lệ" })
    phone: string;

    @IsNotEmpty({ message: "Email không được để trống" })
    @IsEmail({}, { message: "Email không hợp lệ" })
    email: string;

    @IsOptional()
    username?: string;

    @IsNotEmpty({ message: "Mật khẩu không được để trống" })
    @MinLength(6, { message: "Mật khẩu tối thiểu 6 ký tự" })
    password: string;
}
