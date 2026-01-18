import { IsNotEmpty, IsString } from 'class-validator';

export class ChangeQuickReactionDto {
  @IsString()
  @IsNotEmpty()
  conversationId: string;
  @IsString()
  @IsNotEmpty()
  quickReactionEmoji: string;
}
