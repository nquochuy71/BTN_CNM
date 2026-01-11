import { IsOptional, IsString } from "class-validator";


export class ReactMessageDto {
  @IsString()
  messageId: string;
  @IsString()
  conversationId: string;
  @IsString()
  @IsOptional()
  userId?: string;// Sẽ được set từ socket, không cần client gửi
  @IsString()
  @IsOptional()
  emotionType?: string;// null = remove reaction
    
}