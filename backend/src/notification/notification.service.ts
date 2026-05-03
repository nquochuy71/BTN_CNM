import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Notification,
  NotificationDocument,
  NotificationStatus,
  NotificationType,
} from './entities/notification.entity';

export interface CreateNotificationDto {
  recipientId: string;
  senderId?: string;
  type: NotificationType;
  title: string;
  message: string;
  postId?: string;
  commentId?: string;
  groupId?: string;
  actionStatus?: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  /**
   * Tạo notification mới.
   * Trả về document đã populate senderId.
   */
  async create(dto: CreateNotificationDto): Promise<Notification> {
    // Anti-spam: check duplicate gần nhất (cùng sender + recipient + type + target) trong 5 phút
    if (dto.senderId) {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      const duplicateFilter: any = {
        recipientId: new Types.ObjectId(dto.recipientId),
        senderId: new Types.ObjectId(dto.senderId),
        type: dto.type,
        createdAt: { $gte: fiveMinutesAgo },
      };
      if (dto.postId) duplicateFilter.postId = new Types.ObjectId(dto.postId);
      if (dto.commentId) duplicateFilter.commentId = new Types.ObjectId(dto.commentId);

      const existing = await this.notificationModel.findOne(duplicateFilter).lean();
      if (existing) {
        this.logger.debug(`Duplicate notification suppressed: ${dto.type} for ${dto.recipientId}`);
        return existing as Notification;
      }
    }

    const notification = await this.notificationModel.create({
      recipientId: new Types.ObjectId(dto.recipientId),
      senderId: dto.senderId ? new Types.ObjectId(dto.senderId) : null,
      type: dto.type,
      title: dto.title,
      message: dto.message,
      postId: dto.postId ? new Types.ObjectId(dto.postId) : null,
      commentId: dto.commentId ? new Types.ObjectId(dto.commentId) : null,
      groupId: dto.groupId ? new Types.ObjectId(dto.groupId) : null,
      actionStatus: dto.actionStatus || null,
      metadata: dto.metadata || null,
    });

    // Populate senderId, groupId cho response
    const populated = await this.notificationModel
      .findById(notification._id)
      .populate('senderId', 'firstName lastName avatar username')
      .populate('groupId', 'nickname avatar')
      .lean();

    this.logger.log(`📬 Notification created: ${dto.type} → ${dto.recipientId}`);
    return populated as Notification;
  }

  /**
   * Lấy danh sách notification của user (phân trang + filter).
   */
  async findAll(
    userId: string,
    page: number = 1,
    limit: number = 20,
    status?: string,
    type?: string,
  ) {
    const filter: any = {
      recipientId: new Types.ObjectId(userId),
      isActive: true,
    };
    if (status) filter.status = status;
    if (type) filter.type = type;

    const [notifications, total, unreadCount] = await Promise.all([
      this.notificationModel
        .find(filter)
        .populate('senderId', 'firstName lastName avatar username')
        .populate('groupId', 'nickname avatar')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.notificationModel.countDocuments(filter),
      this.notificationModel.countDocuments({
        recipientId: new Types.ObjectId(userId),
        isActive: true,
        status: NotificationStatus.UNREAD,
      }),
    ]);

    return {
      notifications,
      total,
      unreadCount,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Đếm notification chưa đọc.
   */
  async getUnreadCount(userId: string): Promise<number> {
    return this.notificationModel.countDocuments({
      recipientId: new Types.ObjectId(userId),
      isActive: true,
      status: NotificationStatus.UNREAD,
    });
  }

  /**
   * Đánh dấu một notification là đã đọc.
   */
  async markAsRead(notificationId: string, userId: string): Promise<Notification> {
    const notification = await this.notificationModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(notificationId),
        recipientId: new Types.ObjectId(userId),
      },
      { status: NotificationStatus.READ },
      { new: true },
    );

    if (!notification) {
      throw new NotFoundException('Thông báo không tồn tại');
    }
    return notification;
  }

  /**
   * Đánh dấu tất cả notification của user là đã đọc.
   */
  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationModel.updateMany(
      {
        recipientId: new Types.ObjectId(userId),
        status: NotificationStatus.UNREAD,
        isActive: true,
      },
      { status: NotificationStatus.READ },
    );
  }

  /**
   * Xóa mềm notification.
   */
  async deleteNotification(notificationId: string, userId: string): Promise<void> {
    const result = await this.notificationModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(notificationId),
        recipientId: new Types.ObjectId(userId),
      },
      { isActive: false },
    );

    if (!result) {
      throw new NotFoundException('Thông báo không tồn tại');
    }
  }

  /**
   * Xử lý respond group invitation.
   */
  async respondToGroupInvitation(
    notificationId: string,
    userId: string,
    action: 'ACCEPT' | 'REJECT',
  ): Promise<Notification> {
    const notification = await this.notificationModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(notificationId),
        recipientId: new Types.ObjectId(userId),
        type: NotificationType.GROUP_INVITATION,
        actionStatus: 'PENDING',
      },
      {
        actionStatus: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
        status: NotificationStatus.READ,
      },
      { new: true },
    );

    if (!notification) {
      throw new NotFoundException('Lời mời không tồn tại hoặc đã được xử lý');
    }
    return notification;
  }
}
