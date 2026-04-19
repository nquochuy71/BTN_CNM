import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AdminLog, AdminLogDocument, AdminAction, AdminLogTargetType } from './entities/admin-log.entity';

@Injectable()
export class AdminLogService {
  constructor(
    @InjectModel(AdminLog.name) private readonly adminLogModel: Model<AdminLogDocument>,
  ) {}

  async log(params: {
    adminId: string;
    action: AdminAction;
    targetType: AdminLogTargetType;
    targetId?: string;
    reason: string;
    details?: Record<string, any>;
    ipAddress?: string;
  }): Promise<AdminLog> {
    return this.adminLogModel.create({
      adminId: new Types.ObjectId(params.adminId),
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ? new Types.ObjectId(params.targetId) : null,
      reason: params.reason,
      details: params.details || {},
      ipAddress: params.ipAddress || '',
    });
  }

  async findAll(query: {
    adminId?: string;
    action?: AdminAction;
    targetType?: AdminLogTargetType;
    page?: number;
    limit?: number;
    startDate?: Date;
    endDate?: Date;
  }) {
    const { adminId, action, targetType, page = 1, limit = 20, startDate, endDate } = query;
    const filter: any = {};
    if (adminId) filter.adminId = new Types.ObjectId(adminId);
    if (action) filter.action = action;
    if (targetType) filter.targetType = targetType;
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = startDate;
      if (endDate) filter.createdAt.$lte = endDate;
    }

    const [data, total] = await Promise.all([
      this.adminLogModel
        .find(filter)
        .populate('adminId', 'firstName lastName avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.adminLogModel.countDocuments(filter),
    ]);

    return { data, total, page, limit };
  }
}
