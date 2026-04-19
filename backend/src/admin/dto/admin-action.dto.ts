import { IsString, IsOptional, IsNumber, IsIn, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class WarnUserDto {
  @IsString()
  reason: string;

  @IsOptional()
  @IsString()
  details?: string;
}

export class BlockUserDto {
  @IsString()
  reason: string;

  /** Thời hạn khóa tính bằng ngày. null = vĩnh viễn */
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  @Type(() => Number)
  durationDays?: number;
}

export class DeleteUserDto {
  @IsString()
  reason: string;

  /** Phải nhập "DELETE" để xác nhận */
  @IsString()
  @IsIn(['DELETE'])
  confirmation: string;
}

export class RestrictUserDto {
  @IsString()
  reason: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  durationDays?: number;
}

export class HidePostDto {
  @IsString()
  reason: string;
}

export class ToggleInteractionsDto {
  allowComments: boolean;
  allowShares: boolean;
  allowReactions: boolean;

  @IsString()
  reason: string;
}
