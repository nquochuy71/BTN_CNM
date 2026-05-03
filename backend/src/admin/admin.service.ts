import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Account, AccountDocument } from '../account/entities/account.entity';
import { Post, PostDocument } from '../post/entities/post.entity';
import { Comment, CommentDocument } from '../comment/entities/comment.entity';
import { Report, ReportDocument, ReportStatus, ReportResolutionAction } from '../report/entities/report.entity';
import { Story, StoryDocument } from '../story/entities/story.entity';
import { NotificationService } from '../notification/notification.service';
import { NotificationType } from '../notification/entities/notification.entity';
import { AdminLogService } from '../admin-log/admin-log.service';
import { AdminAction, AdminLogTargetType } from '../admin-log/entities/admin-log.entity';
import { ReportService } from '../report/report.service';
import {
  WarnUserDto, BlockUserDto, DeleteUserDto, RestrictUserDto,
  HidePostDto, ToggleInteractionsDto,
} from './dto/admin-action.dto';
import { ResolveReportDto, RejectReportDto } from '../report/dto/resolve-report.dto';

@Injectable()
export class AdminService {
  constructor(
    @InjectModel(Account.name) private accountModel: Model<AccountDocument>,
    @InjectModel(Post.name) private postModel: Model<PostDocument>,
    @InjectModel(Comment.name) private commentModel: Model<CommentDocument>,
    @InjectModel(Story.name) private storyModel: Model<StoryDocument>,
    private readonly adminLogService: AdminLogService,
    private readonly reportService: ReportService,
    private readonly notificationService: NotificationService,
  ) {}

  // ==================== DASHBOARD ====================

  async getDashboardStats(): Promise<Record<string, number>> {
    const [
      totalUsers, newUsersToday, totalPosts, newPostsToday, blockedUsers,
    ] = await Promise.all([
      this.accountModel.countDocuments({ isDeleted: false }),
      this.accountModel.countDocuments({
        isDeleted: false,
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
      this.postModel.countDocuments({ isDeleted: false }),
      this.postModel.countDocuments({
        isDeleted: false,
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      }),
      this.accountModel.countDocuments({ isBlocked: true, isDeleted: false }),
    ]);

    return {
      totalUsers,
      newUsersToday,
      totalPosts,
      newPostsToday,
      blockedUsers,
      pendingReports: 0,
    };
  }

  async getChartData(type: 'users' | 'posts', period: 'week' | 'month' = 'week') {
    const days = period === 'week' ? 7 : 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const model = type === 'users' ? this.accountModel : this.postModel;

    const data = await (model as any).aggregate([
      {
        $match: {
          createdAt: { $gte: startDate },
          isDeleted: false,
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return data;
  }

  // ==================== USER MANAGEMENT ====================

  async getUsers(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    isBlocked?: boolean;
    isDeleted?: boolean;
    status?: string;
  }) {
    const { page = 1, limit = 20, search, role, isBlocked, isDeleted = false, status } = query;
    const filter: any = { isDeleted };

    if (search) {
      filter.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
      ];
    }
    if (role) filter.role = role;
    if (isBlocked !== undefined) filter.isBlocked = isBlocked;
    if (status) filter.status = status;

    const [data, total] = await Promise.all([
      this.accountModel
        .find(filter)
        .select('-password -accessToken -totpSecret -rsaPublicKey -resetPasswordToken -fcmTokens')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.accountModel.countDocuments(filter),
    ]);

    return { data, total, page, limit };
  }

  async getUserDetail(userId: string): Promise<any> {
    const user = await this.accountModel
      .findById(userId)
      .select('-password -accessToken -totpSecret -rsaPublicKey -resetPasswordToken -fcmTokens')
      .lean();

    if (!user) throw new NotFoundException('Người dùng không tồn tại');

    const postCount = await this.postModel.countDocuments({
      userId: new Types.ObjectId(userId),
      isDeleted: false,
    });

    return { ...user, postCount };
  }

  async warnUser(adminId: string, userId: string, dto: WarnUserDto, ip?: string) {
    const user = await this.accountModel.findById(userId);
    if (!user) throw new NotFoundException('Người dùng không tồn tại');
    if (user.isDeleted) throw new BadRequestException('Tài khoản đã bị xóa');

    // Tăng violationCount và ghi vào history (các field được thêm additive)
    await this.accountModel.findByIdAndUpdate(userId, {
      $inc: { violationCount: 1 },
      $push: {
        violationHistory: {
          type: 'WARN',
          reason: dto.reason,
          details: dto.details || '',
          adminId: new Types.ObjectId(adminId),
          createdAt: new Date(),
        },
      },
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.WARN_USER,
      targetType: AdminLogTargetType.USER,
      targetId: userId,
      reason: dto.reason,
      details: { details: dto.details },
      ipAddress: ip,
    });

    return { message: 'Đã gửi cảnh cáo đến người dùng' };
  }

  async blockUser(adminId: string, userId: string, dto: BlockUserDto, ip?: string) {
    const user = await this.accountModel.findById(userId);
    if (!user) throw new NotFoundException('Người dùng không tồn tại');
    if (user.isDeleted) throw new BadRequestException('Tài khoản đã bị xóa');
    if (user.role === 'ADMIN') throw new BadRequestException('Không thể khóa tài khoản Admin');

    const update: any = {
      isBlocked: true,
      blockReason: dto.reason,
    };

    if (dto.durationDays) {
      const expireDate = new Date();
      expireDate.setDate(expireDate.getDate() + dto.durationDays);
      update.expireBlockAt = expireDate;
    } else {
      update.expireBlockAt = null; // khóa vĩnh viễn
    }

    await this.accountModel.findByIdAndUpdate(userId, {
      ...update,
      $inc: { violationCount: 1 },
      $push: {
        violationHistory: {
          type: 'BLOCK',
          reason: dto.reason,
          durationDays: dto.durationDays || null,
          adminId: new Types.ObjectId(adminId),
          createdAt: new Date(),
        },
      },
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.BLOCK_USER,
      targetType: AdminLogTargetType.USER,
      targetId: userId,
      reason: dto.reason,
      details: { durationDays: dto.durationDays },
      ipAddress: ip,
    });

    return {
      message: dto.durationDays
        ? `Đã khóa tài khoản ${dto.durationDays} ngày`
        : 'Đã khóa tài khoản vĩnh viễn',
    };
  }

  async unblockUser(adminId: string, userId: string, reason: string, ip?: string) {
    const user = await this.accountModel.findById(userId);
    if (!user) throw new NotFoundException('Người dùng không tồn tại');

    await this.accountModel.findByIdAndUpdate(userId, {
      isBlocked: false,
      expireBlockAt: null,
      blockReason: null,
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.UNBLOCK_USER,
      targetType: AdminLogTargetType.USER,
      targetId: userId,
      reason,
      ipAddress: ip,
    });

    return { message: 'Đã mở khóa tài khoản' };
  }

  async deleteUser(adminId: string, userId: string, dto: DeleteUserDto, ip?: string) {
    const user = await this.accountModel.findById(userId);
    if (!user) throw new NotFoundException('Người dùng không tồn tại');
    if (user.role === 'ADMIN') throw new BadRequestException('Không thể xóa tài khoản Admin');
    if (user.isDeleted) throw new BadRequestException('Tài khoản đã bị xóa');

    await this.accountModel.findByIdAndUpdate(userId, {
      isDeleted: true,
      deletedAt: new Date(),
      isBlocked: true,
    });

    // Soft delete tất cả bài viết của user
    await this.postModel.updateMany(
      { userId: new Types.ObjectId(userId), isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), isActive: false },
    );

    await this.adminLogService.log({
      adminId,
      action: AdminAction.DELETE_USER,
      targetType: AdminLogTargetType.USER,
      targetId: userId,
      reason: dto.reason,
      ipAddress: ip,
    });

    return { message: 'Đã xóa tài khoản và toàn bộ nội dung liên quan' };
  }

  async restrictUser(adminId: string, userId: string, dto: RestrictUserDto, ip?: string) {
    const user = await this.accountModel.findById(userId);
    if (!user) throw new NotFoundException('Người dùng không tồn tại');

    const update: any = { isRestricted: true, restrictReason: dto.reason };
    if (dto.durationDays) {
      const expireDate = new Date();
      expireDate.setDate(expireDate.getDate() + dto.durationDays);
      update.restrictedUntil = expireDate;
    }

    await this.accountModel.findByIdAndUpdate(userId, {
      ...update,
      $push: {
        violationHistory: {
          type: 'RESTRICT',
          reason: dto.reason,
          durationDays: dto.durationDays || null,
          adminId: new Types.ObjectId(adminId),
          createdAt: new Date(),
        },
      },
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.RESTRICT_USER,
      targetType: AdminLogTargetType.USER,
      targetId: userId,
      reason: dto.reason,
      details: { durationDays: dto.durationDays },
      ipAddress: ip,
    });

    return { message: 'Đã hạn chế tài khoản' };
  }

  // ==================== POST MANAGEMENT ====================

  async getPosts(query: {
    page?: number;
    limit?: number;
    search?: string;
    userId?: string;
    privacy?: string;
    isActive?: boolean;
    isDeleted?: boolean;
    type?: string;
  }): Promise<any> {
    const { page = 1, limit = 20, search, userId, privacy, isActive, isDeleted = false, type } = query;
    const filter: any = { isDeleted };

    if (search) filter.content = { $regex: search, $options: 'i' };
    if (userId) filter.userId = new Types.ObjectId(userId);
    if (privacy) filter.privacy = privacy;
    if (isActive !== undefined) filter.isActive = isActive;
    if (type) filter.type = type;

    const [data, total] = await Promise.all([
      this.postModel
        .find(filter)
        .populate('userId', 'firstName lastName avatar username')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.postModel.countDocuments(filter),
    ]);

    return { data, total, page, limit };
  }

  async getPostDetail(postId: string): Promise<any> {
    const post = await this.postModel
      .findById(postId)
      .populate('userId', 'firstName lastName avatar username phone')
      .lean();

    if (!post) throw new NotFoundException('Bài viết không tồn tại');

    const comments = await this.commentModel
      .find({ postId: new Types.ObjectId(postId), parentId: null })
      .populate('userId', 'firstName lastName avatar')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return { ...post, recentComments: comments };
  }

  async hidePost(adminId: string, postId: string, dto: HidePostDto, ip?: string) {
    const post = await this.postModel.findById(postId);
    if (!post) throw new NotFoundException('Bài viết không tồn tại');

    await this.postModel.findByIdAndUpdate(postId, { isActive: false });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.HIDE_POST,
      targetType: AdminLogTargetType.POST,
      targetId: postId,
      reason: dto.reason,
      ipAddress: ip,
    });

    return { message: 'Đã ẩn bài viết' };
  }

  async restorePost(adminId: string, postId: string, reason: string, ip?: string) {
    const post = await this.postModel.findById(postId);
    if (!post) throw new NotFoundException('Bài viết không tồn tại');
    if (post.isDeleted) throw new BadRequestException('Không thể khôi phục bài viết đã xóa');

    await this.postModel.findByIdAndUpdate(postId, { isActive: true });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.RESTORE_POST,
      targetType: AdminLogTargetType.POST,
      targetId: postId,
      reason,
      ipAddress: ip,
    });

    return { message: 'Đã khôi phục bài viết' };
  }

  async deletePost(adminId: string, postId: string, reason: string, ip?: string) {
    const post = await this.postModel.findById(postId);
    if (!post) throw new NotFoundException('Bài viết không tồn tại');
    if (post.isDeleted) throw new BadRequestException('Bài viết đã bị xóa');

    await this.postModel.findByIdAndUpdate(postId, {
      isDeleted: true,
      deletedAt: new Date(),
      isActive: false,
    });

    // Tăng violation count của chủ bài viết
    await this.accountModel.findByIdAndUpdate(post.userId, {
      $inc: { violationCount: 1 },
      $push: {
        violationHistory: {
          type: 'DELETE_POST',
          reason,
          postId: post._id,
          adminId: new Types.ObjectId(adminId),
          createdAt: new Date(),
        },
      },
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.DELETE_POST,
      targetType: AdminLogTargetType.POST,
      targetId: postId,
      reason,
      details: { userId: post.userId?.toString() },
      ipAddress: ip,
    });

    return { message: 'Đã xóa bài viết và cảnh cáo tác giả' };
  }

  async togglePostInteractions(adminId: string, postId: string, dto: ToggleInteractionsDto, ip?: string) {
    const post = await this.postModel.findById(postId);
    if (!post) throw new NotFoundException('Bài viết không tồn tại');

    await this.postModel.findByIdAndUpdate(postId, {
      allowComments: dto.allowComments,
      allowShares: dto.allowShares,
      allowReactions: dto.allowReactions,
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.TOGGLE_POST_INTERACTIONS,
      targetType: AdminLogTargetType.POST,
      targetId: postId,
      reason: dto.reason,
      details: { allowComments: dto.allowComments, allowShares: dto.allowShares, allowReactions: dto.allowReactions },
      ipAddress: ip,
    });

    return { message: 'Đã cập nhật cài đặt tương tác bài viết' };
  }

  // ==================== COMMENT MANAGEMENT ====================

  async getComments(query: {
    page?: number;
    limit?: number;
    postId?: string;
    userId?: string;
    search?: string;
  }): Promise<any> {
    const { page = 1, limit = 20, postId, userId, search } = query;
    const filter: any = {};

    if (postId) filter.postId = new Types.ObjectId(postId);
    if (userId) filter.userId = new Types.ObjectId(userId);
    if (search) filter.content = { $regex: search, $options: 'i' };

    const [data, total] = await Promise.all([
      this.commentModel
        .find(filter)
        .populate('userId', 'firstName lastName avatar username')
        .populate('postId', 'content')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.commentModel.countDocuments(filter),
    ]);

    return { data, total, page, limit };
  }

  async deleteComment(adminId: string, commentId: string, reason: string, ip?: string) {
    const comment = await this.commentModel.findById(commentId);
    if (!comment) throw new NotFoundException('Bình luận không tồn tại');

    await this.commentModel.findByIdAndUpdate(commentId, { isActive: false });

    // Giảm totalComments của post
    await this.postModel.findByIdAndUpdate(comment.postId, {
      $inc: { totalComments: -1 },
    });

    await this.adminLogService.log({
      adminId,
      action: AdminAction.DELETE_COMMENT,
      targetType: AdminLogTargetType.COMMENT,
      targetId: commentId,
      reason,
      ipAddress: ip,
    });

    return { message: 'Đã xóa bình luận' };
  }

  async bulkDeleteComments(adminId: string, commentIds: string[], reason: string, ip?: string): Promise<any> {
    const objectIds = commentIds.map(id => new Types.ObjectId(id));
    await this.commentModel.updateMany(
      { _id: { $in: objectIds } },
      { isActive: false },
    );

    await this.adminLogService.log({
      adminId,
      action: AdminAction.DELETE_COMMENT,
      targetType: AdminLogTargetType.COMMENT,
      targetId: undefined, // bulk delete không có targetId đơn lẻ
      reason,
      details: { commentIds, count: commentIds.length },
      ipAddress: ip,
    });

    return { message: `Đã xóa ${commentIds.length} bình luận` };
  }

  // ==================== REPORT MANAGEMENT ====================

  async getReports(query: any) {
    return this.reportService.findAll(query);
  }

  async getReportDetail(reportId: string) {
    return this.reportService.findOne(reportId);
  }

  async reviewReport(adminId: string, reportId: string) {
    return this.reportService.setReviewing(reportId, adminId);
  }

  async resolveReport(adminId: string, reportId: string, dto: ResolveReportDto, ip?: string) {
    const result = await this.reportService.resolve(reportId, adminId, dto);

    // ── Thực thi hậu quả dựa trên action ──
    try {
      const report = await this.reportService.findOne(reportId);
      if (report) {
        const targetId = report.targetId?.toString();
        const targetOwnerId = report.targetOwnerId?.toString();

        switch (dto.action) {
          case ReportResolutionAction.HIDE_CONTENT:
            if (report.targetType === 'POST' && targetId) {
              await this.postModel.findByIdAndUpdate(targetId, { isActive: false });
            } else if (report.targetType === 'COMMENT' && targetId) {
              await this.commentModel.findByIdAndUpdate(targetId, { isActive: false });
            } else if (report.targetType === 'STORY' && targetId) {
              await this.storyModel.findByIdAndUpdate(targetId, { isDeleted: true });
            }
            if (targetOwnerId) {
              await this.notificationService.create({
                recipientId: targetOwnerId,
                type: NotificationType.SYSTEM,
                title: 'Nội dung bị ẩn',
                message: `Một nội dung của bạn đã bị ẩn do vi phạm tiêu chuẩn cộng đồng. Lý do: ${dto.note}`,
              });
            }
            break;

          case ReportResolutionAction.DELETE_CONTENT:
            if (report.targetType === 'POST' && targetId) {
              await this.postModel.findByIdAndUpdate(targetId, {
                isDeleted: true,
                deletedAt: new Date(),
                isActive: false,
              });
            } else if (report.targetType === 'COMMENT' && targetId) {
              await this.commentModel.findByIdAndUpdate(targetId, { isActive: false });
            } else if (report.targetType === 'STORY' && targetId) {
              await this.storyModel.findByIdAndUpdate(targetId, { isDeleted: true });
            }
            // Tăng violation count
            if (targetOwnerId) {
              await this.accountModel.findByIdAndUpdate(targetOwnerId, {
                $inc: { violationCount: 1 },
                $push: {
                  violationHistory: {
                    type: 'DELETE_CONTENT',
                    reason: `Report resolved: ${dto.note}`,
                    adminId: new Types.ObjectId(adminId),
                    createdAt: new Date(),
                  },
                },
              });
              await this.notificationService.create({
                recipientId: targetOwnerId,
                type: NotificationType.SYSTEM,
                title: 'Nội dung bị xóa',
                message: `Một nội dung của bạn đã bị xóa do vi phạm tiêu chuẩn cộng đồng. Lý do: ${dto.note}`,
              });
            }
            break;

          case ReportResolutionAction.WARN:
            if (targetOwnerId) {
              await this.accountModel.findByIdAndUpdate(targetOwnerId, {
                $inc: { violationCount: 1 },
                $push: {
                  violationHistory: {
                    type: 'WARN',
                    reason: `Report resolved: ${dto.note}`,
                    adminId: new Types.ObjectId(adminId),
                    createdAt: new Date(),
                  },
                },
              });
              await this.notificationService.create({
                recipientId: targetOwnerId,
                type: NotificationType.SYSTEM,
                title: 'Cảnh cáo vi phạm',
                message: `Tài khoản của bạn đã nhận một cảnh cáo do vi phạm tiêu chuẩn cộng đồng. Lý do: ${dto.note}`,
              });
            }
            break;

          case ReportResolutionAction.BLOCK_USER:
            if (targetOwnerId) {
              const expireDate = new Date();
              expireDate.setDate(expireDate.getDate() + 30); // Block 30 ngày mặc định
              await this.accountModel.findByIdAndUpdate(targetOwnerId, {
                isBlocked: true,
                blockReason: `Report resolved: ${dto.note}`,
                expireBlockAt: expireDate,
                $inc: { violationCount: 1 },
                status: 'DEACTIVE',
              });
              await this.notificationService.create({
                recipientId: targetOwnerId,
                type: NotificationType.SYSTEM,
                title: 'Tài khoản bị khóa',
                message: `Tài khoản của bạn đã bị khóa 30 ngày do vi phạm nghiêm trọng. Lý do: ${dto.note}`,
              });
            }
            break;

          case ReportResolutionAction.DELETE_USER:
            if (targetOwnerId) {
              await this.accountModel.findByIdAndUpdate(targetOwnerId, {
                isDeleted: true,
                deletedAt: new Date(),
                isBlocked: true,
                status: 'DEACTIVE',
              });
              // Soft delete all posts, comments and stories
              await Promise.all([
                this.postModel.updateMany(
                  { userId: new Types.ObjectId(targetOwnerId), isDeleted: false },
                  { isDeleted: true, deletedAt: new Date(), isActive: false },
                ),
                this.commentModel.updateMany(
                  { userId: new Types.ObjectId(targetOwnerId), isActive: true },
                  { isActive: false },
                ),
                this.storyModel.updateMany(
                  { userId: new Types.ObjectId(targetOwnerId), isDeleted: false },
                  { isDeleted: true },
                ),
              ]);
            }
            break;
        }
      }
    } catch (err) {
      // Log but don't fail the resolve
      console.error('Failed to execute report consequence:', err);
    }

    await this.adminLogService.log({
      adminId,
      action: AdminAction.RESOLVE_REPORT,
      targetType: AdminLogTargetType.REPORT,
      targetId: reportId,
      reason: dto.note,
      details: { action: dto.action },
      ipAddress: ip,
    });

    return result;
  }

  async rejectReport(adminId: string, reportId: string, dto: RejectReportDto, ip?: string) {
    const result = await this.reportService.reject(reportId, adminId, dto);

    await this.adminLogService.log({
      adminId,
      action: AdminAction.REJECT_REPORT,
      targetType: AdminLogTargetType.REPORT,
      targetId: reportId,
      reason: dto.reason,
      ipAddress: ip,
    });

    return result;
  }

  async escalateReport(adminId: string, reportId: string, reason: string, ip?: string) {
    const result = await this.reportService.escalate(reportId, adminId, reason);

    await this.adminLogService.log({
      adminId,
      action: AdminAction.ESCALATE_REPORT,
      targetType: AdminLogTargetType.REPORT,
      targetId: reportId,
      reason,
      ipAddress: ip,
    });

    return result;
  }

  async getReportStatusCounts() {
    return this.reportService.getStatusCounts();
  }
}
