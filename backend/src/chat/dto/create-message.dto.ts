import { Types } from 'mongoose';
import { MessageType } from '../entities/message.entity';

export class CreateMessageDto {
  conversationId: Types.ObjectId;

  senderId: Types.ObjectId;

  type: MessageType;

  content: string; // Nội dung text hoặc URL của file/image (max 5000 chars)

  attachments?: string[]; // Danh sách file đính kèm

  replyTo?: Types.ObjectId; // Tin nhắn được reply

  isForwarded?: boolean;

  originalSenderId?: Types.ObjectId;

  originalMessageId?: Types.ObjectId;

  postId?: Types.ObjectId; // ID của bài viết được chia sẻ (cho type=POST)

  emojiSize?: number; // Size của emoji (24-64px) cho type=EMOJI
}
