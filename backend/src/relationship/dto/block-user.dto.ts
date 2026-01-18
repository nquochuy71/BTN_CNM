import { IsNotEmpty, IsString, IsOptional, IsEnum } from 'class-validator';

// Enum for block types
export enum BlockType {
  MESSAGE_ONLY = 'MESSAGE_ONLY', // Chỉ chặn tin nhắn và cuộc gọi, vẫn giữ bạn bè
  FULL_BLOCK = 'FULL_BLOCK', // Chặn hoàn toàn + xóa kết bạn
}

export class BlockUserDto {
  @IsNotEmpty({ message: 'userId is required' })
  @IsString()
  userId: string; // Người thực hiện block

  @IsNotEmpty({ message: 'blockedUserId is required' })
  @IsString()
  blockedUserId: string; // Người bị block

  @IsOptional()
  @IsEnum(BlockType)
  blockType?: BlockType; // Loại block, default là MESSAGE_ONLY
}

export class UnblockUserDto {
  @IsNotEmpty({ message: 'userId is required' })
  @IsString()
  userId: string;

  @IsNotEmpty({ message: 'unblockedUserId is required' })
  @IsString()
  unblockedUserId: string;
}
