import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ReportResolutionAction } from '../entities/report.entity';

export class ResolveReportDto {
  @IsEnum(ReportResolutionAction)
  action: ReportResolutionAction;

  @IsString()
  note: string;
}

export class RejectReportDto {
  @IsString()
  reason: string;
}

export class ReviewReportDto {
  @IsOptional()
  @IsString()
  note?: string;
}
