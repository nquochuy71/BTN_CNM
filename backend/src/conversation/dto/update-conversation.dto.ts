import { PartialType } from '@nestjs/mapped-types';
import { CreateConversationDto } from './create-conversation.dto';
import { IsNotEmpty, IsString, IsOptional } from 'class-validator';

export class UpdateConversationDto extends PartialType(CreateConversationDto) {
  @IsOptional()
  @IsString()
  theme?: string;
}
export class UpdateQuickReactionDto {
  quickReactionEmoji: string;
}

export class UpdateNicknameDto {
  nickname: string;
  targetUserId: string;
  conversationId: string;
}

export class MuteConversationDto {
  conversationId: string;
  isMuted: boolean;
}
