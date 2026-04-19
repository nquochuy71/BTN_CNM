import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ReportCategory, ReportTargetType } from '../entities/report.entity';

export class CreateReportDto {
  @IsEnum(ReportTargetType)
  targetType: ReportTargetType;

  @IsString()
  targetId: string;

  @IsEnum(ReportCategory)
  category: ReportCategory;

  @IsString()
  @MaxLength(500)
  reason: string;

  @IsOptional()
  evidence?: string[];
}
