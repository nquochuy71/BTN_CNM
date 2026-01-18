import { IsNotEmpty, IsString } from 'class-validator';

export class ChangeNicknameDto {
  @IsString()
  @IsNotEmpty()
  conversationId: string;

  @IsString()
  @IsNotEmpty()
  targetUserId: string;

  @IsString()
  nickname: string;
}
