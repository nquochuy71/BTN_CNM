import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Report, ReportDocument, ReportStatus, ReportCategory, ReportPriority, ReportTargetType, ReportResolutionAction } from './entities/report.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { ResolveReportDto, RejectReportDto } from './dto/resolve-report.dto';

@Injectable()
export class ReportService {
  constructor(
    @InjectModel(Report.name) private readonly reportModel: Model<ReportDocument>,
  ) {}

  private computePriority(category: ReportCategory): ReportPriority {
    if ([ReportCategory.NUDITY, ReportCategory.VIOLENCE, ReportCategory.SCAM].includes(category)) {
      return ReportPriority.CRITICAL;
    }
    if ([ReportCategory.HARASSMENT, ReportCategory.HATE_SPEECH].includes(category)) {
      return ReportPriority.HIGH;
    }
    if ([ReportCategory.FALSE_INFO, ReportCategory.COPYRIGHT, ReportCategory.IMPERSONATION].includes(category)) {
      return ReportPriority.MEDIUM;
    }
    return ReportPriority.LOW;
  }

  async create(reporterId: string, dto: CreateReportDto, targetOwnerId?: string): Promise<Report> {
    const priority = this.computePriority(dto.category);

    // Kiểm tra báo cáo trùng (cùng reporter, cùng target)
    const existingReport = await this.reportModel.findOne({
      reporterId: new Types.ObjectId(reporterId),
      targetId: new Types.ObjectId(dto.targetId),
      status: { $in: [ReportStatus.PENDING, ReportStatus.REVIEWING] },
    });
    if (existingReport) {
      throw new BadRequestException('Bạn đã báo cáo nội dung này rồi');
    }

    const report = await this.reportModel.create({
      reporterId: new Types.ObjectId(reporterId),
      targetType: dto.targetType,
      targetId: new Types.ObjectId(dto.targetId),
      targetOwnerId: targetOwnerId ? new Types.ObjectId(targetOwnerId) : null,
      category: dto.category,
      reason: dto.reason,
      evidence: dto.evidence || [],
      priority,
    });

    return report;
  }

  async findAll(query: {
    status?: ReportStatus;
    targetType?: ReportTargetType;
    priority?: ReportPriority;
    page?: number;
    limit?: number;
  }) {
    const { status, targetType, priority, page = 1, limit = 20 } = query;
    const filter: any = {};
    if (status) filter.status = status;
    if (targetType) filter.targetType = targetType;
    if (priority) filter.priority = priority;

    const [data, total] = await Promise.all([
      this.reportModel
        .find(filter)
        .populate('reporterId', 'firstName lastName avatar phone')
        .populate('targetOwnerId', 'firstName lastName avatar phone')
        .populate('assignedAdminId', 'firstName lastName')
        .sort({ priority: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.reportModel.countDocuments(filter),
    ]);

    return { data, total, page, limit };
  }

  async findOne(id: string): Promise<Report> {
    const report = await this.reportModel
      .findById(id)
      .populate('reporterId', 'firstName lastName avatar phone username')
      .populate('targetOwnerId', 'firstName lastName avatar phone username')
      .populate('assignedAdminId', 'firstName lastName avatar')
      .populate('resolution.adminId', 'firstName lastName')
      .lean();

    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    return report as Report;
  }

  async setReviewing(id: string, adminId: string): Promise<Report> {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    if (report.status !== ReportStatus.PENDING) {
      throw new BadRequestException('Chỉ có thể chuyển sang REVIEWING từ PENDING');
    }
    report.status = ReportStatus.REVIEWING;
    report.assignedAdminId = new Types.ObjectId(adminId);
    return report.save();
  }

  async resolve(id: string, adminId: string, dto: ResolveReportDto): Promise<Report> {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    if (![ReportStatus.PENDING, ReportStatus.REVIEWING, ReportStatus.ESCALATED].includes(report.status)) {
      throw new BadRequestException('Báo cáo không thể xử lý ở trạng thái này');
    }

    report.status = ReportStatus.RESOLVED;
    report.resolution = {
      action: dto.action,
      note: dto.note,
      adminId: new Types.ObjectId(adminId),
      resolvedAt: new Date(),
    };
    return report.save();
  }

  async reject(id: string, adminId: string, dto: RejectReportDto): Promise<Report> {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    if (![ReportStatus.PENDING, ReportStatus.REVIEWING].includes(report.status)) {
      throw new BadRequestException('Báo cáo không thể từ chối ở trạng thái này');
    }

    report.status = ReportStatus.REJECTED;
    report.resolution = {
      action: ReportResolutionAction.DISMISS,
      note: dto.reason,
      adminId: new Types.ObjectId(adminId),
      resolvedAt: new Date(),
    };
    return report.save();
  }

  async escalate(id: string, adminId: string, reason: string): Promise<Report> {
    const report = await this.reportModel.findById(id);
    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    if (report.status !== ReportStatus.REVIEWING) {
      throw new BadRequestException('Chỉ có thể leo thang từ REVIEWING');
    }

    report.status = ReportStatus.ESCALATED;
    report.priority = ReportPriority.CRITICAL;
    report.resolution = {
      action: null as any,
      note: reason,
      adminId: new Types.ObjectId(adminId),
      resolvedAt: null as any,
    };
    return report.save();
  }

  async getStatusCounts() {
    const result = await this.reportModel.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return result.reduce((acc, cur) => ({ ...acc, [cur._id]: cur.count }), {});
  }
}
