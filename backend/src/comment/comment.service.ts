import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Comment, CommentDocument } from './entities/comment.entity';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { Post, PostDocument } from '../post/entities/post.entity';
import { MediaUploadService } from '../media-upload/media-upload.service';
import { HashtagService } from '../hashtag/hashtag.service';
import { HashtagEntityType } from '../hashtag/entities/hashtag-mapping.entity';
import { Reaction, ReactionDocument, TypeFactor } from '../reaction/entities/reaction.entity';
import { NotificationService } from '../notification/notification.service';
import { NotificationGateway } from '../notification/notification.gateway';
import { NotificationType } from '../notification/entities/notification.entity';

@Injectable()
export class CommentService {
  private readonly logger = new Logger(CommentService.name);

  constructor(
    @InjectModel(Comment.name) private commentModel: Model<CommentDocument>,
    @InjectModel(Reaction.name) private reactionModel: Model<ReactionDocument>,
    @InjectModel(Post.name) private postModel: Model<PostDocument>,
    private mediaUploadService: MediaUploadService,
    private hashtagService: HashtagService,
    private notificationService: NotificationService,
    private notificationGateway: NotificationGateway,
  ) {}

  async create(createCommentDto: CreateCommentDto, userId: string) {
    const { postId, parentId, ...rest } = createCommentDto;
    const hasContent = !!createCommentDto.content?.trim();
    const hasLegacyImage = !!createCommentDto.image;
    const hasMedia = Array.isArray(createCommentDto.media) && createCommentDto.media.length > 0;

    if (!hasContent && !hasLegacyImage && !hasMedia) {
      throw new BadRequestException('Comment must have content, image, or media');
    }

    // Check if post exists
    const post = await this.postModel.findById(postId);
    if (!post) {
      throw new NotFoundException('Post not found');
    }

    // If it's a reply, check parent comment exists
    if (parentId) {
      const parentComment = await this.commentModel.findById(parentId);
      if (!parentComment) {
        throw new NotFoundException('Parent comment not found');
      }
      // Increment parent's reply count
      await this.commentModel.findByIdAndUpdate(parentId, {
        $inc: { totalReplies: 1 },
      });
    }

    // Create comment
    const comment = new this.commentModel({
      ...rest,
      postId: new Types.ObjectId(postId),
      userId: new Types.ObjectId(userId),
      parentId: parentId ? new Types.ObjectId(parentId) : null,
    });

    await comment.save();

    // Process hashtags from content (if any)
    if (createCommentDto.content) {
      await this.hashtagService.processHashtags(
        createCommentDto.content,
        comment._id.toString(),
        HashtagEntityType.COMMENT,
        userId
      );
    }

    // Increment post's comment count
    await this.postModel.findByIdAndUpdate(postId, {
      $inc: { totalComments: 1 },
    });

    // Populate user info
    await comment.populate('userId', 'firstName lastName avatar');

    // ── Notification (try-catch riêng, không ảnh hưởng logic chính) ──
    try {
      const commenterName = `${(comment.userId as any).firstName || ''} ${(comment.userId as any).lastName || ''}`.trim();

      if (parentId) {
        // Reply → thông báo cho chủ comment gốc
        const parentComment = await this.commentModel.findById(parentId).lean();
        if (parentComment && parentComment.userId.toString() !== userId) {
          const notif = await this.notificationService.create({
            recipientId: parentComment.userId.toString(),
            senderId: userId,
            type: NotificationType.COMMENT_REPLIED,
            title: 'Phản hồi bình luận',
            message: `${commenterName} đã trả lời bình luận của bạn`,
            postId: postId,
            commentId: comment._id.toString(),
          });
          this.notificationGateway.sendNotificationToUser(parentComment.userId.toString(), notif);
          const count = await this.notificationService.getUnreadCount(parentComment.userId.toString());
          this.notificationGateway.sendUnreadCountToUser(parentComment.userId.toString(), count);
        }
      } else {
        // Comment mới → thông báo cho chủ bài viết
        const postOwnerId = post.userId.toString();
        if (postOwnerId !== userId) {
          const notif = await this.notificationService.create({
            recipientId: postOwnerId,
            senderId: userId,
            type: NotificationType.POST_COMMENTED,
            title: 'Bình luận mới',
            message: `${commenterName} đã bình luận bài viết của bạn`,
            postId: postId,
            commentId: comment._id.toString(),
          });
          this.notificationGateway.sendNotificationToUser(postOwnerId, notif);
          const count = await this.notificationService.getUnreadCount(postOwnerId);
          this.notificationGateway.sendUnreadCountToUser(postOwnerId, count);
        }
      }
    } catch (err) {
      this.logger.error('Failed to create comment notification', err);
    }

    return comment;
  }

  async findByPostId(postId: string, page: number = 1, limit: number = 10): Promise<any> {
    const skip = (page - 1) * limit;

    // Get top-level comments (no parent)
    const [comments, total] = await Promise.all([
      this.commentModel
        .find({ postId: new Types.ObjectId(postId), parentId: null, isActive: true })
        .populate('userId', 'firstName lastName avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.commentModel.countDocuments({
        postId: new Types.ObjectId(postId),
        parentId: null,
        isActive: true,
      }),
    ]);

    return {
      data: comments,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findReplies(commentId: string, page: number = 1, limit: number = 5): Promise<any> {
    const skip = (page - 1) * limit;

    const [replies, total] = await Promise.all([
      this.commentModel
        .find({ parentId: new Types.ObjectId(commentId), isActive: true })
        .populate('userId', 'firstName lastName avatar')
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.commentModel.countDocuments({
        parentId: new Types.ObjectId(commentId),
        isActive: true,
      }),
    ]);

    return {
      data: replies,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async update(id: string, updateCommentDto: UpdateCommentDto, userId: string) {
    const comment = await this.commentModel.findById(id);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (comment.userId.toString() !== userId) {
      throw new BadRequestException('You can only edit your own comments');
    }

    const updated = await this.commentModel
      .findByIdAndUpdate(id, { ...updateCommentDto, isEdited: true }, { new: true })
      .populate('userId', 'firstName lastName avatar');

    // Update hashtags if content changed
    if (updateCommentDto.content !== undefined) {
      await this.hashtagService.updateHashtags(
        updateCommentDto.content || '',
        id,
        HashtagEntityType.COMMENT,
        userId
      );
    }

    return updated;
  }

  async remove(id: string, userId: string) {
    const comment = await this.commentModel.findById(id);
    if (!comment) {
      throw new NotFoundException('Comment not found');
    }

    if (!comment.isActive) {
      throw new BadRequestException('Comment already deleted');
    }

    if (comment.userId.toString() !== userId.toString()) {
      throw new BadRequestException('You can only delete your own comments');
    }

    // Build full delete set (target comment + all active descendants)
    const activeCommentsInPost = await this.commentModel
      .find({ postId: comment.postId, isActive: true })
      .select('_id parentId media image')
      .lean();

    const childrenByParent = new Map<string, any[]>();
    for (const c of activeCommentsInPost) {
      if (!c.parentId) continue;
      const parentId = c.parentId.toString();
      const list = childrenByParent.get(parentId) || [];
      list.push(c);
      childrenByParent.set(parentId, list);
    }

    const deleteIdSet = new Set<string>([comment._id.toString()]);
    const queue: string[] = [comment._id.toString()];

    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const children = childrenByParent.get(currentId) || [];
      for (const child of children) {
        const childId = child._id.toString();
        if (deleteIdSet.has(childId)) continue;
        deleteIdSet.add(childId);
        queue.push(childId);
      }
    }

    const commentsToDelete = activeCommentsInPost.filter((c) =>
      deleteIdSet.has(c._id.toString())
    );

    const commentIdsToDelete = commentsToDelete.map((c) => c._id.toString());
    const objectIdsToDelete = commentIdsToDelete.map((commentId) => new Types.ObjectId(commentId));

    // Delete media from S3 for all deleted comments
    const mediaToDelete = commentsToDelete
      .flatMap((c) => c.media || [])
      .filter((m) => m?.publicId)
      .map((m) => ({
        publicId: m.publicId,
        mediaType: m.mediaType === 'VIDEO' ? ('VIDEO' as const) : ('IMAGE' as const),
      }));

    if (mediaToDelete.length > 0) {
      await this.mediaUploadService.deleteMultipleMedia(mediaToDelete);
    }

    // Delete legacy image field (if it stores an S3 key or URL)
    const legacyImagePublicIds = commentsToDelete
      .map((c) => c.image)
      .filter((publicId): publicId is string => !!publicId);

    if (legacyImagePublicIds.length > 0) {
      await Promise.all(
        legacyImagePublicIds.map((publicId) => this.mediaUploadService.deleteMedia(publicId))
      );
    }

    // Delete all reactions for deleted comments
    await this.reactionModel.deleteMany({
      factorId: { $in: objectIdsToDelete },
      typeFactor: TypeFactor.COMMENT,
    });

    // Remove hashtag mappings for deleted comments (1 bulk call thay vì N call)
    await this.hashtagService.removeHashtagMappingsBulk(
      commentIdsToDelete,
      HashtagEntityType.COMMENT,
    );

    // Soft delete all comments in cascade
    await this.commentModel.updateMany(
      { _id: { $in: objectIdsToDelete } },
      { $set: { isActive: false } }
    );

    // Decrement post's comment count by actual deleted size
    await this.postModel.findByIdAndUpdate(comment.postId, {
      $inc: { totalComments: -commentIdsToDelete.length },
    });

    // If it's a reply, decrement parent's reply count
    if (comment.parentId) {
      await this.commentModel.findByIdAndUpdate(comment.parentId, {
        $inc: { totalReplies: -1 },
      });
    }

    return { message: 'Comment deleted successfully', deletedCount: commentIdsToDelete.length };
  }
}
