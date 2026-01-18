import { IsNotEmpty, IsString, IsEnum } from 'class-validator';

export enum RecallType {
  SELF = 'SELF', // Thu hồi phía mình (chỉ ẩn với người gửi)
  EVERYONE = 'EVERYONE', // Thu hồi với mọi người
}

export class RecallMessageDto {
  @IsNotEmpty({ message: 'messageId is required' })
  @IsString()
  messageId: string;

  @IsNotEmpty({ message: 'conversationId is required' })
  @IsString()
  conversationId: string;

  @IsNotEmpty({ message: 'recallType is required' })
  @IsEnum(RecallType)
  recallType: RecallType;
}
