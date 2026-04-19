import {
  Controller, Get, Post, Patch, Param, Body, Query, Req,
} from '@nestjs/common';
import { ReportService } from './report.service';
import { CreateReportDto } from './dto/create-report.dto';
import { ResolveReportDto, RejectReportDto } from './dto/resolve-report.dto';
import { UserInfo } from '../../decorators/customize';
import { ReportStatus, ReportTargetType, ReportPriority } from './entities/report.entity';

@Controller('report')
export class ReportController {
  constructor(private readonly reportService: ReportService) {}

  /** User tạo báo cáo */
  @Post()
  create(
    @UserInfo() user: any,
    @Body() dto: CreateReportDto,
    @Body('targetOwnerId') targetOwnerId?: string,
  ) {
    return this.reportService.create(user._id.toString(), dto, targetOwnerId);
  }

  /** Lấy danh sách báo cáo (Admin & User của mình) */
  @Get()
  findAll(
    @Query('status') status?: ReportStatus,
    @Query('targetType') targetType?: ReportTargetType,
    @Query('priority') priority?: ReportPriority,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reportService.findAll({
      status,
      targetType,
      priority,
      page: page ? +page : 1,
      limit: limit ? +limit : 20,
    });
  }

  /** Chi tiết một báo cáo */
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.reportService.findOne(id);
  }

  /** Số lượng theo trạng thái */
  @Get('stats/counts')
  getStatusCounts() {
    return this.reportService.getStatusCounts();
  }
}
