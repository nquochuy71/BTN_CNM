import { PartialType } from '@nestjs/mapped-types';
import { CreateConversationDto } from './create-conversation.dto';
import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateConversationDto extends PartialType(CreateConversationDto) {}

export class UpdateQuickReactionDto {
  quickReactionEmoji: string;
}
