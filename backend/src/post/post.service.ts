import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { Post, PostDocument, PostPrivacy } from './entities/post.entity';
import { HashtagService } from '../hashtag/hashtag.service';
import { HashtagEntityType } from '../hashtag/entities/hashtag-mapping.entity';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { ReactionService } from '../reaction/reaction.service';
import { RelationshipService } from '../relationship/relationship.service';
import { Account, AccountDocument } from '../account/entities/account.entity';
import { NotificationService } from '../notification/notification.service';
import { NotificationGateway } from '../notification/notification.gateway';
import { NotificationType } from '../notification/entities/notification.entity';

interface ReactInfo {
  isReact: boolean;
  type: string | null;
}

export interface PostWithReactInfo extends Post {
  reactInfo?: ReactInfo;
}

@Injectable()
export class PostService {
  private readonly aiServerUrl: string;
  private readonly logger = new Logger(PostService.name);

  constructor(
    @InjectModel(Post.name)
    private postModel: Model<PostDocument>,
    @InjectModel(Account.name)
    private accountModel: Model<AccountDocument>,
    private hashtagService: HashtagService,
    private reactionService: ReactionService,
    private cloudinaryService: CloudinaryService,
    private relationshipService: RelationshipService,
    private notificationService: NotificationService,
    private notificationGateway: NotificationGateway,
  ) {}

  private isAccountSelfBlocked(selfBlockedAt?: Date | null, selfBlockExpireAt?: Date | null): boolean {
    return !!(selfBlockedAt && selfBlockExpireAt && new Date() < new Date(selfBlockExpireAt));
  }

  private async getLockedUserIdsForViewer(
    candidateUserIds: string[],
    viewerId: string
  ): Promise<Set<string>> {
    const uniqueIds = Array.from(
      new Set(candidateUserIds.filter((id) => id && id !== viewerId && Types.ObjectId.isValid(id)))
    );

    if (!uniqueIds.length) {
      return new Set<string>();
    }

    const accounts = await this.accountModel
      .find({ _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) } })
      .select('_id selfProfileBlocked selfBlockedAt selfBlockExpireAt')
      .lean();

    const lockedUserIds = new Set<string>();
    for (const account of accounts as any[]) {
      if (
        account.selfProfileBlocked ||
        this.isAccountSelfBlocked(account.selfBlockedAt, account.selfBlockExpireAt)
      ) {
        lockedUserIds.add(account._id.toString());
      }
    }

    return lockedUserIds;
  }

  async create(createPostDto: CreatePostDto, user: any): Promise<Post> {
    // Validate: phải có content hoặc media hoặc sharedPostId
    if (
      !createPostDto.content &&
      (!createPostDto.media || createPostDto.media.length === 0) &&
      !createPostDto.sharedPostId
    ) {
      throw new BadRequestException('Post must have content, media, or be a shared post');
    }

    // If sharing a post, check if sharing is allowed and increment share count
    if (createPostDto.sharedPostId) {
      const originalPost = await this.postModel.findById(createPostDto.sharedPostId);
      if (!originalPost) {
        throw new NotFoundException('Bài viết gốc không tồn tại');
      }
      if (originalPost.allowShares === false) {
        throw new BadRequestException('Chia sẻ đã bị tắt cho bài viết này');
      }
      await this.postModel.findByIdAndUpdate(createPostDto.sharedPostId, {
        $inc: { totalShares: 1 },
      });
    }

    const newPost = new this.postModel({
      ...createPostDto,
      userId: new Types.ObjectId(createPostDto.userId),
      sharedPostId: createPostDto.sharedPostId
        ? new Types.ObjectId(createPostDto.sharedPostId)
        : null,
      isAnonymous: createPostDto.isAnonymous || false,
      privacy: createPostDto.privacy || PostPrivacy.PUBLIC,
      isActive: true,
    });

    const savedPost = await newPost.save();

    // Process hashtags from content (if any)
    if (createPostDto.content) {
      await this.hashtagService.processHashtags(
        createPostDto.content,
        savedPost._id.toString(),
        HashtagEntityType.POST,
        createPostDto.userId
      );
    }
    await (
      await savedPost.populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
    ).populate({
      path: 'sharedPostId',
      populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
    });

    // ── Notification khi share bài viết ──
    if (createPostDto.sharedPostId) {
      try {
        const originalPost = await this.postModel.findById(createPostDto.sharedPostId).lean();
        if (originalPost && originalPost.userId.toString() !== createPostDto.userId) {
          const sharerName = `${(savedPost.userId as any).firstName || ''} ${(savedPost.userId as any).lastName || ''}`.trim();
          const notif = await this.notificationService.create({
            recipientId: originalPost.userId.toString(),
            senderId: createPostDto.userId,
            type: NotificationType.POST_SHARED,
            title: 'Chia sẻ bài viết',
            message: `${sharerName} đã chia sẻ bài viết của bạn`,
            postId: savedPost._id.toString(),
          });
          this.notificationGateway.sendNotificationToUser(originalPost.userId.toString(), notif);
          const count = await this.notificationService.getUnreadCount(originalPost.userId.toString());
          this.notificationGateway.sendUnreadCountToUser(originalPost.userId.toString(), count);
        }
      } catch (err) {
        this.logger.error('Failed to create share notification', err);
      }
    }

    return savedPost;
  }

  async findAll(
    page = 1,
    limit = 10,
    userId?: string
  ): Promise<{ data: Post[]; total: number; page: number; totalPages: number }> {
    const skip = (page - 1) * limit;

    // Build query filter
    const filter: Record<string, unknown> = {
      isDeleted: false,
      isActive: true,
    };

    // If userId provided, filter by user's posts
    if (userId) {
      filter.userId = new Types.ObjectId(userId);
    }

    const [data, total] = await Promise.all([
      this.postModel
        .find(filter)
        .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
        .populate({
          path: 'sharedPostId',
          populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.postModel.countDocuments(filter),
    ]);

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findNewsFeed(
    currentUserId: string,
    page = 1,
    limit = 10
  ): Promise<{ data: PostWithReactInfo[]; total: number; page: number; totalPages: number }> {
    const currentUserObjId = new Types.ObjectId(currentUserId);

    // Resolve friend IDs server-side (no longer trusting client)
    const friendIds = await this.relationshipService.getFriendIds(currentUserId);

    // Get friends-of-friends for expanded PUBLIC feed (1 query thay vì N+1)
    const fofMap = await this.relationshipService.getFriendIdsBulk(friendIds);
    const fofIdSet = new Set<string>();
    const friendIdSet = new Set(friendIds);
    for (const fofList of fofMap.values()) {
      for (const id of fofList) {
        if (id !== currentUserId && !friendIdSet.has(id)) {
          fofIdSet.add(id);
        }
      }
    }

    const lockedUserIds = await this.getLockedUserIdsForViewer(
      [...friendIds, ...Array.from(fofIdSet)],
      currentUserId
    );

    const friendObjIds = friendIds
      .filter((id) => !lockedUserIds.has(id))
      .map((id) => new Types.ObjectId(id));
    const fofObjIds = Array.from(fofIdSet)
      .filter((id) => !lockedUserIds.has(id))
      .map((id) => new Types.ObjectId(id));

    const skip = (page - 1) * limit;

    // Build filter: own posts + friends' posts (PUBLIC + FRIEND) + friends-of-friends' PUBLIC posts
    const orConditions: any[] = [
      { userId: currentUserObjId }, // own posts (all privacy)
    ];

    if (friendObjIds.length > 0) {
      orConditions.push(
        { privacy: PostPrivacy.PUBLIC, userId: { $in: friendObjIds } },
        { privacy: PostPrivacy.FRIEND, userId: { $in: friendObjIds } }
      );
    }

    if (fofObjIds.length > 0) {
      orConditions.push({ privacy: PostPrivacy.PUBLIC, userId: { $in: fofObjIds } });
    }

    const filter = {
      isDeleted: false,
      isActive: true,
      $or: orConditions,
    };

    try {
      const [data, total] = await Promise.all([
        this.postModel
          .find(filter)
          .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
          .populate({
            path: 'sharedPostId',
            populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
          })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit + 20)
          .lean()
          .exec(),
        this.postModel.countDocuments(filter),
      ]);

      const postIds = data.map((p) => p._id);
      const postIdStrings = postIds.map((id) => id.toString());

      const [userReactions, reactionsSummary] = await Promise.all([
        this.reactionService.userReactions(postIds, currentUserId),
        this.reactionService.getPostsReactionsSummary(postIdStrings, currentUserId),
      ]);

      const reactionMap = new Map(userReactions.map((r) => [r.factorId.toString(), r]));

      (data as PostWithReactInfo[]).forEach((post) => {
        const postIdStr = post._id.toString();
        const r = reactionMap.get(postIdStr) as any;
        const summary = reactionsSummary[postIdStr];

        post.reactInfo = { isReact: !!r, type: r ? r.type : null };
        (post as any).topReactions = summary?.topReactions || [];
      });

      return {
        data: data as PostWithReactInfo[],
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    } catch (error) {
      console.log(error);
      return {
        data: [],
        total: 0,
        page,
        totalPages: 0,
      };
    }
  }

  /**
   * Get video reels - posts that contain VIDEO media type
   */
  /**
   * Get video reels - posts that contain VIDEO media type
   * Enhanced with AI recommendations
   */
  async findVideoReels(
    currentUserId: string,
    page = 1,
    limit = 10
  ): Promise<{ data: PostWithReactInfo[]; total: number; page: number; totalPages: number }> {
    const currentUserObjId = new Types.ObjectId(currentUserId);

    // Resolve friend IDs server-side
    const friendIds = await this.relationshipService.getFriendIds(currentUserId);
    const lockedUserIds = await this.getLockedUserIdsForViewer(friendIds, currentUserId);
    const friendObjIds = friendIds
      .filter((id) => !lockedUserIds.has(id))
      .map((id) => new Types.ObjectId(id));

    // Fallback: Chronological Video Feed
    const skip = (page - 1) * limit;

    const orConditions: any[] = [{ userId: currentUserObjId }];

    if (friendObjIds.length > 0) {
      orConditions.push(
        { privacy: PostPrivacy.PUBLIC, userId: { $in: friendObjIds } },
        { privacy: PostPrivacy.FRIEND, userId: { $in: friendObjIds } }
      );
    }

    const filter = {
      isDeleted: false,
      isActive: true,
      'media.mediaType': 'VIDEO',
      $or: orConditions,
    };

    const [data, total] = await Promise.all([
      this.postModel
        .find(filter)
        .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
        .populate({
          path: 'sharedPostId',
          populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.postModel.countDocuments(filter),
    ]);

    const postIds = data.map((p) => p._id);
    const postIdStrings = postIds.map((id) => id.toString());

    // Get user reactions and top reactions summary in parallel
    const [userReactions, reactionsSummary] = await Promise.all([
      this.reactionService.userReactions(postIds, currentUserId),
      this.reactionService.getPostsReactionsSummary(postIdStrings, currentUserId),
    ]);

    const reactionMap = new Map(userReactions.map((r) => [r.factorId.toString(), r]));

    (data as PostWithReactInfo[]).forEach((post) => {
      const postIdStr = post._id.toString();
      const r = reactionMap.get(postIdStr) as any;
      const summary = reactionsSummary[postIdStr];

      post.reactInfo = {
        isReact: !!r,
        type: r ? r.type : null,
      };
      (post as any).topReactions = summary?.topReactions || [];
    });

    return {
      data: data as PostWithReactInfo[],
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<Post> {
    const post = await this.postModel
      .findOne({ _id: new Types.ObjectId(id), isDeleted: false })
      .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
      .populate({
        path: 'sharedPostId',
        populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
      })
      .exec();

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    return post;
  }

  async findByUserId(
    userId: string,
    page = 1,
    limit = 10,
    currentUserId?: string
  ): Promise<{ data: Post[]; total: number; page: number; totalPages: number }> {
    const skip = (page - 1) * limit;
    const targetUserObjId = new Types.ObjectId(userId);

    // Resolve friendship server-side
    const isOwnProfile = currentUserId === userId;
    const targetAccount = await this.accountModel
      .findById(userId)
      .select('selfProfileBlocked selfBlockedAt selfBlockExpireAt')
      .lean();

    const isTargetSelfBlocked = !!(
      targetAccount?.selfBlockedAt &&
      targetAccount?.selfBlockExpireAt &&
      new Date() < new Date(targetAccount.selfBlockExpireAt)
    );

    if (!isOwnProfile && (targetAccount?.selfProfileBlocked || isTargetSelfBlocked)) {
      return {
        data: [],
        total: 0,
        page,
        totalPages: 0,
      };
    }

    let isFriend = false;
    if (currentUserId && !isOwnProfile) {
      const friendIds = await this.relationshipService.getFriendIds(currentUserId);
      isFriend = friendIds.includes(userId);
    }

    // Build privacy filter based on viewer:
    // 1. Own profile: see all posts
    // 2. Friend viewing: see PUBLIC + FRIEND posts
    // 3. Non-friend viewing: see PUBLIC posts only
    let privacyFilter: Record<string, unknown>;

    if (isOwnProfile) {
      // Own profile - see all posts
      privacyFilter = {
        userId: targetUserObjId,
        isDeleted: false,
        isActive: true,
      };
    } else if (isFriend) {
      // Friend - see PUBLIC and FRIEND posts
      privacyFilter = {
        userId: targetUserObjId,
        isDeleted: false,
        isActive: true,
        privacy: { $in: [PostPrivacy.PUBLIC, PostPrivacy.FRIEND] },
      };
    } else {
      // Non-friend/Guest - see PUBLIC posts only
      privacyFilter = {
        userId: targetUserObjId,
        isDeleted: false,
        isActive: true,
        privacy: PostPrivacy.PUBLIC,
      };
    }

    const [data, total] = await Promise.all([
      this.postModel
        .find(privacyFilter)
        .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
        .populate({
          path: 'sharedPostId',
          populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.postModel.countDocuments(privacyFilter),
    ]);

    const postIds = data.map((p) => p._id);
    const postIdStrings = postIds.map((id) => id.toString());

    const [userReactions, reactionsSummary] = await Promise.all([
      this.reactionService.userReactions(postIds, userId),
      this.reactionService.getPostsReactionsSummary(postIdStrings, userId),
    ]);

    const reactionMap = new Map(userReactions.map((r) => [r.factorId.toString(), r]));

    (data as PostWithReactInfo[]).forEach((post) => {
      const postIdStr = post._id.toString();
      const r = reactionMap.get(postIdStr) as any;
      const summary = reactionsSummary[postIdStr];

      post.reactInfo = { isReact: !!r, type: r ? r.type : null };
      (post as any).topReactions = summary?.topReactions || [];
    });

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }

  async update(id: string, updatePostDto: UpdatePostDto, currentUserId: string): Promise<Post> {
    const post = await this.postModel.findOne({
      _id: new Types.ObjectId(id),
      isDeleted: false,
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    // Check ownership - handle both populated and non-populated userId
    const postOwnerId =
      typeof post.userId === 'object' && post.userId !== null
        ? (post.userId as any)._id?.toString() || (post.userId as any).toString()
        : String(post.userId);

    if (postOwnerId !== currentUserId) {
      throw new BadRequestException('You can only edit your own posts');
    }

    // Xóa media cũ không còn trong danh sách mới
    if (updatePostDto.media !== undefined && post.media && post.media.length > 0) {
      const newPublicIds = new Set((updatePostDto.media || []).map((m) => m.publicId));
      const mediaToDelete = post.media
        .filter((oldMedia) => oldMedia.publicId && !newPublicIds.has(oldMedia.publicId))
        .map((media) => ({
          publicId: media.publicId,
          mediaType: media.mediaType === 'VIDEO' ? ('VIDEO' as const) : ('IMAGE' as const),
        }));

      if (mediaToDelete.length > 0) {
        // Xóa async, không block response
        this.cloudinaryService.deleteMultipleMedia(mediaToDelete).catch((err) => {
          console.error('Failed to delete old media from Cloudinary:', err);
        });
      }
    }

    const updatedPost = await this.postModel
      .findByIdAndUpdate(id, { $set: updatePostDto }, { new: true })
      .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
      .exec();

    // Update hashtags if content changed
    if (updatePostDto.content !== undefined) {
      await this.hashtagService.updateHashtags(
        updatePostDto.content || '',
        id,
        HashtagEntityType.POST,
        currentUserId
      );
    }

    return updatedPost!;
  }

  async remove(id: string, currentUserId: string): Promise<{ message: string }> {
    const post = await this.postModel.findOne({
      _id: new Types.ObjectId(id),
      isDeleted: false,
    });

    if (!post) {
      throw new NotFoundException('Post not found');
    }

    if (post.userId.toString() !== currentUserId) {
      throw new BadRequestException('You can only delete your own posts');
    }

    // Xóa media trên Cloudinary nếu có
    if (post.media && post.media.length > 0) {
      const mediaToDelete = post.media
        .filter((media) => media.publicId)
        .map((media) => ({
          publicId: media.publicId,
          mediaType: media.mediaType === 'VIDEO' ? ('VIDEO' as const) : ('IMAGE' as const),
        }));

      if (mediaToDelete.length > 0) {
        // Xóa async, không block response
        this.cloudinaryService.deleteMultipleMedia(mediaToDelete).catch((err) => {
          console.error('Failed to delete post media from Cloudinary:', err);
        });
      }
    }

    // Remove hashtag mappings
    await this.hashtagService.removeHashtagMappings(id, HashtagEntityType.POST);

    // Soft delete
    await this.postModel.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date(),
    });

    return { message: 'Post deleted successfully' };
  }

  // Helper methods for reactions/comments (can be expanded later)
  async incrementReacts(id: string): Promise<void> {
    await this.postModel.findByIdAndUpdate(id, { $inc: { totalReacts: 1 } });
  }

  async decrementReacts(id: string): Promise<void> {
    await this.postModel.findByIdAndUpdate(id, { $inc: { totalReacts: -1 } });
  }

  async incrementComments(id: string): Promise<void> {
    await this.postModel.findByIdAndUpdate(id, { $inc: { totalComments: 1 } });
  }

  async incrementShares(id: string): Promise<void> {
    await this.postModel.findByIdAndUpdate(id, { $inc: { totalShares: 1 } });
  }

  // Get posts by group
  async findByGroupId(
    groupId: string,
    currentUserId: string,
    page = 1,
    limit = 10
  ): Promise<{ data: PostWithReactInfo[]; total: number; page: number; totalPages: number }> {
    const skip = (page - 1) * limit;

    const filter = {
      isDeleted: false,
      isActive: true,
      groupId: new Types.ObjectId(groupId),
    };

    const [data, total] = await Promise.all([
      this.postModel
        .find(filter)
        .populate('userId', 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted')
        .populate('groupId', 'name avatar privacy')
        .populate({
          path: 'sharedPostId',
          populate: { path: 'userId', select: 'firstName lastName avatar username mfaEmailVerified mfaTotpEnabled mfaRsaEnabled mfaSetupCompleted' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.postModel.countDocuments(filter),
    ]);

    const postIds = data.map((p) => p._id);
    const postIdStrings = postIds.map((id) => id.toString());

    // Get user reactions and top reactions summary in parallel
    const [userReactions, reactionsSummary] = await Promise.all([
      this.reactionService.userReactions(postIds, currentUserId),
      this.reactionService.getPostsReactionsSummary(postIdStrings, currentUserId),
    ]);

    const reactionMap = new Map(userReactions.map((r) => [r.factorId.toString(), r]));

    (data as PostWithReactInfo[]).forEach((post) => {
      const postIdStr = post._id.toString();
      const r = reactionMap.get(postIdStr) as any;
      const summary = reactionsSummary[postIdStr];

      post.reactInfo = {
        isReact: !!r,
        type: r ? r.type : null,
      };
      (post as any).topReactions = summary?.topReactions || [];
    });

    return {
      data,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  }
}



