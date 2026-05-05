import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateRelationshipDto } from './dto/create-relationship.dto';
import { UpdateRelationshipDto } from './dto/update-relationship.dto';
import {
  Relationship,
  RelationshipDocument,
  RelationshipStatus,
} from '../relationship/entities/relationship.entity';
import { Model, Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Conversation, ConversationDocument } from '../conversation/entities/conversation.entity';
import { Account, AccountDocument } from '../account/entities/account.entity';

@Injectable()
export class RelationshipService {
  constructor(
    @InjectModel(Relationship.name) private readonly relationshipModel: Model<RelationshipDocument>,
    @InjectModel(Conversation.name) private readonly conversationModel: Model<ConversationDocument>,
    @InjectModel(Account.name) private readonly accountModel: Model<AccountDocument>
  ) {}

  private escapeRegex(keyword: string): string {
    return keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private randomSample<T>(items: T[], count: number): T[] {
    if (!items.length || count <= 0) return [];

    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  async getFriendSuggestions(
    userId: string,
    options?: { search?: string; limit?: number }
  ): Promise<any[]> {
    const limit = Math.min(Math.max(options?.limit || 10, 1), 50);
    const me = new Types.ObjectId(userId);

    // Loại các tài khoản đã có quan hệ với user hiện tại (friend/pending/blocked) + chính mình.
    const relationships = await this.relationshipModel
      .find({
        $or: [
          {
            $and: [
              { userId: me },
              {
                $or: [
                  { status: RelationshipStatus.ACCEPTED },
                  { status: RelationshipStatus.PENDING },
                  { status: RelationshipStatus.BLOCKED },
                ],
              },
            ],
          },
          {
            $and: [
              { friendId: me },
              {
                $or: [
                  { status: RelationshipStatus.ACCEPTED },
                  { status: RelationshipStatus.PENDING },
                  { status: RelationshipStatus.BLOCKED },
                ],
              },
            ],
          },
        ],
      })
      .select('userId friendId')
      .lean();

    const excludedUserIds = new Set<string>([me.toString()]);
    relationships.forEach((rel: any) => {
      if (rel.userId.toString() === me.toString()) {
        excludedUserIds.add(rel.friendId.toString());
      } else {
        excludedUserIds.add(rel.userId.toString());
      }
    });

    const filter: Record<string, unknown> = {
      _id: {
        $nin: Array.from(excludedUserIds).map((id) => new Types.ObjectId(id)),
      },
      isDeleted: false,
      isActive: true,
    };

    if (options?.search?.trim()) {
      const keyword = options.search.trim();
      const searchRegex = new RegExp(this.escapeRegex(keyword), 'i');
      filter.$or = [
        { phone: searchRegex },
        { firstName: searchRegex },
        { lastName: searchRegex },
        { username: searchRegex },
      ];
    }

    const candidates = await this.accountModel
      .find(filter)
      .select('_id firstName lastName username avatar phone')
      .lean();

    if (!candidates.length) {
      return [];
    }

    const friendIds = await this.getFriendIds(userId);
    const friendIdSet = new Set(friendIds);

    const normalizedCandidates = candidates.map((item: any) => {
      const id = item._id.toString();
      const name = `${item.firstName || ''} ${item.lastName || ''}`.trim();
      return {
        _id: id,
        id,
        firstName: item.firstName,
        lastName: item.lastName,
        username: item.username,
        avatar: item.avatar,
        phone: item.phone,
        name,
        mutualFriends: 0,
        mutualFriendsCount: 0,
      };
    });

    if (!friendIds.length) {
      return this.randomSample(normalizedCandidates, limit);
    }

    const candidateObjectIds = normalizedCandidates.map((c) => new Types.ObjectId(c.id));
    const friendObjectIds = friendIds.map((id) => new Types.ObjectId(id));

    // Tìm tất cả kết nối ACCEPTED giữa candidate và danh sách bạn của current user để đếm bạn chung.
    const mutualLinks = await this.relationshipModel
      .find({
        status: RelationshipStatus.ACCEPTED,
        $or: [
          {
            userId: { $in: candidateObjectIds },
            friendId: { $in: friendObjectIds },
          },
          {
            friendId: { $in: candidateObjectIds },
            userId: { $in: friendObjectIds },
          },
        ],
      })
      .select('userId friendId')
      .lean();

    const mutualCountByCandidateId = new Map<string, number>();
    const mutualFriendIdsByCandidateId = new Map<string, Set<string>>();
    mutualLinks.forEach((rel: any) => {
      const userIdInRel = rel.userId.toString();
      const friendIdInRel = rel.friendId.toString();

      let candidateId = '';
      let mutualFriendId = '';
      if (friendIdSet.has(friendIdInRel)) {
        candidateId = userIdInRel;
        mutualFriendId = friendIdInRel;
      } else if (friendIdSet.has(userIdInRel)) {
        candidateId = friendIdInRel;
        mutualFriendId = userIdInRel;
      }

      if (!candidateId) return;
      mutualCountByCandidateId.set(
        candidateId,
        (mutualCountByCandidateId.get(candidateId) || 0) + 1
      );
      if (!mutualFriendIdsByCandidateId.has(candidateId)) {
        mutualFriendIdsByCandidateId.set(candidateId, new Set());
      }
      mutualFriendIdsByCandidateId.get(candidateId)!.add(mutualFriendId);
    });

    // Collect all unique mutual friend IDs to fetch their info
    const allMutualFriendIds = new Set<string>();
    mutualFriendIdsByCandidateId.forEach((ids) => {
      ids.forEach((id) => allMutualFriendIds.add(id));
    });

    let mutualFriendInfoMap = new Map<
      string,
      { _id: string; firstName: string; lastName: string; avatar: string }
    >();
    if (allMutualFriendIds.size > 0) {
      const mutualFriendInfos = await this.accountModel
        .find({ _id: { $in: Array.from(allMutualFriendIds).map((id) => new Types.ObjectId(id)) } })
        .select('_id firstName lastName avatar')
        .lean();
      mutualFriendInfos.forEach((info: any) => {
        mutualFriendInfoMap.set(info._id.toString(), {
          _id: info._id.toString(),
          firstName: info.firstName || '',
          lastName: info.lastName || '',
          avatar: info.avatar || '',
        });
      });
    }

    const candidatesWithMutual = normalizedCandidates.map((candidate) => {
      const mutualCount = mutualCountByCandidateId.get(candidate.id) || 0;
      const mutualIds = mutualFriendIdsByCandidateId.get(candidate.id);
      const mutualFriendsList = mutualIds
        ? Array.from(mutualIds)
            .slice(0, 3)
            .map((id) => mutualFriendInfoMap.get(id))
            .filter(Boolean)
        : [];
      return {
        ...candidate,
        mutualFriends: mutualCount,
        mutualFriendsCount: mutualCount,
        mutualFriendsList,
      };
    });

    const mutualPool = candidatesWithMutual.filter((item) => item.mutualFriends > 0);

    // Rule: 5 có bạn chung + 5 ngẫu nhiên. Nếu không có bạn chung thì random toàn bộ.
    if (mutualPool.length === 0) {
      return this.randomSample(candidatesWithMutual, limit);
    }

    const mutualPicked = this.randomSample(mutualPool, Math.min(5, limit, mutualPool.length));
    const pickedIds = new Set(mutualPicked.map((item) => item.id));
    const remainingPool = candidatesWithMutual.filter((item) => !pickedIds.has(item.id));
    const randomPicked = this.randomSample(remainingPool, Math.max(0, limit - mutualPicked.length));

    const merged = [...mutualPicked, ...randomPicked];
    return this.randomSample(merged, merged.length).slice(0, limit);
  }

  // Tạo lời mời kết bạn
  async addFriend(createRelationshipDto: CreateRelationshipDto) {
    const isExistingRelationship = await this.relationshipModel.findOne({
      $or: [
        {
          $and: [
            { userId: createRelationshipDto.userId },
            { friendId: createRelationshipDto.friendId },
          ],
        },
        {
          $and: [
            { userId: createRelationshipDto.friendId },
            { friendId: createRelationshipDto.userId },
          ],
        },
      ],
    });

    if (isExistingRelationship) {
      if (isExistingRelationship.status === RelationshipStatus.PENDING)
        throw new ConflictException('Đã gửi lời mời kết bạn cho đối tượng này rồi');
      else {
        return await this.relationshipModel
          .findByIdAndUpdate(isExistingRelationship._id, {
            status: RelationshipStatus.PENDING,
            sendRequestAt: new Date(),
            userId: createRelationshipDto.userId,
            friendId: createRelationshipDto.friendId,
          })
          .exec();
      }
    }

    createRelationshipDto.sendRequestAt = new Date();

    const relationship = new this.relationshipModel(createRelationshipDto);
    return await relationship.save();
  }

  // Chấp nhận lời mời kết bạn
  async acceptFriend(userId: string, friendId: string) {
    const relationship = await this.relationshipModel
      .findOne({
        $or: [
          { $and: [{ userId: userId }, { friendId: friendId }] },
          { $and: [{ userId: friendId }, { friendId: userId }] },
        ],
      })
      .exec();

    if (!relationship) {
      throw new NotFoundException('Không tìm thấy mối quan hệ kết bạn');
    }

    await this.relationshipModel.updateOne(
      { _id: relationship._id },
      { status: RelationshipStatus.ACCEPTED }
    );

    const converstationExists = await this.conversationModel.findOne({
      type: 'DIRECT',
      participants: {
        $all: [{ $elemMatch: { user: userId } }, { $elemMatch: { user: friendId } }],
      },
    });

    if (converstationExists) {
      return converstationExists;
    }

    const dataConverstation = {
      type: 'DIRECT',
      participants: [
        {
          user: relationship.userId,
          nickname: '',
          joinedAt: new Date(),
          isAdmin: false,
        },
        {
          user: relationship.friendId,
          nickname: '',
          joinedAt: new Date(),
          isAdmin: false,
        },
      ],
    };

    const conversation = new this.conversationModel(dataConverstation);

    return await conversation.save();
  }

  // Dùng để cập nhật trạng thái kết bạn như REJECTED: quy chung là hủy kết bạn hoặc từ chối kết bạn, BLOCKED, CANCELED
  async updateStatusRelationship(userId: string, friendId: string, status: string) {
    return await this.relationshipModel
      .updateOne(
        {
          $or: [
            { $and: [{ userId: userId }, { friendId: friendId }] },
            { $and: [{ userId: friendId }, { friendId: userId }] },
          ],
        },
        { status: status }
      )
      .exec();
  }

  // Lấy danh sách mà người dùng gửi lời mời kết bạn
  async getSentFriendRequests(
    userId: string,
    options?: { sort?: string; search?: string }
  ): Promise<any> {
    const friends = await this.relationshipModel
      .find({ userId: userId, status: RelationshipStatus.PENDING })
      .populate('friendId', '-password -email -createdAt -updatedAt -__v')
      .lean()
      .exec();

    let results = friends.map((rel) => ({ ...rel.friendId, time: rel.sendRequestAt }));

    if (options?.search) {
      const searchLower = options.search.toLowerCase();
      results = results.filter((f: any) => {
        const name = `${f.firstName || ''} ${f.lastName || ''}`.trim().toLowerCase();
        return name.includes(searchLower);
      });
    }

    if (options?.sort === 'name-asc' || options?.sort === 'asc') {
      results.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameA.localeCompare(nameB, 'vi');
      });
    } else if (options?.sort === 'name-desc' || options?.sort === 'desc') {
      results.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameB.localeCompare(nameA, 'vi');
      });
    } else if (options?.sort === 'recent') {
      results.sort((a: any, b: any) => new Date(b.time).getTime() - new Date(a.time).getTime());
    } else if (options?.sort === 'oldest') {
      results.sort((a: any, b: any) => new Date(a.time).getTime() - new Date(b.time).getTime());
    }

    return results;
  }

  // Lấy danh sách mà người dùng nhận được lời mời kết bạn
  async getReceivedFriendRequests(
    userId: string,
    options?: { sort?: string; search?: string }
  ): Promise<any> {
    const users = await this.relationshipModel
      .find({ friendId: userId, status: RelationshipStatus.PENDING })
      .populate('userId', '-password -email -createdAt -updatedAt -__v')
      .lean()
      .exec();

    let results = users.map((rel) => ({ ...rel.userId, time: rel.sendRequestAt }));

    if (options?.search) {
      const searchLower = options.search.toLowerCase();
      results = results.filter((f: any) => {
        const name = `${f.firstName || ''} ${f.lastName || ''}`.trim().toLowerCase();
        return name.includes(searchLower);
      });
    }

    if (options?.sort === 'name-asc' || options?.sort === 'asc') {
      results.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameA.localeCompare(nameB, 'vi');
      });
    } else if (options?.sort === 'name-desc' || options?.sort === 'desc') {
      results.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameB.localeCompare(nameA, 'vi');
      });
    } else if (options?.sort === 'recent') {
      results.sort((a: any, b: any) => new Date(b.time).getTime() - new Date(a.time).getTime());
    } else if (options?.sort === 'oldest') {
      results.sort((a: any, b: any) => new Date(a.time).getTime() - new Date(b.time).getTime());
    }

    return results;
  }

  // Lấy danh sách ID bạn bè (chỉ ID, không populate)
  async getFriendIds(userId: string): Promise<string[]> {
    const relationships = await this.relationshipModel
      .find({
        $or: [
          { userId: userId, status: RelationshipStatus.ACCEPTED },
          { friendId: userId, status: RelationshipStatus.ACCEPTED },
        ],
      })
      .select('userId friendId')
      .lean()
      .exec();

    return relationships.map((rel: any) =>
      rel.userId.toString() === userId ? rel.friendId.toString() : rel.userId.toString()
    );
  }

  // Bulk: lấy friendIds cho NHIỀU user trong MỘT query (tránh N+1)
  async getFriendIdsBulk(userIds: string[]): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (!userIds.length) return result;

    const validIds = userIds.filter((id) => id && Types.ObjectId.isValid(id));
    if (!validIds.length) return result;

    const objectIds = validIds.map((id) => new Types.ObjectId(id));
    const idSet = new Set(validIds.map((id) => id.toString()));

    const relationships = await this.relationshipModel
      .find({
        status: RelationshipStatus.ACCEPTED,
        $or: [
          { userId: { $in: objectIds } },
          { friendId: { $in: objectIds } },
        ],
      })
      .select('userId friendId')
      .lean()
      .exec();

    for (const id of validIds) result.set(id, []);

    for (const rel of relationships as any[]) {
      const uid = rel.userId.toString();
      const fid = rel.friendId.toString();
      if (idSet.has(uid)) {
        const arr = result.get(uid)!;
        arr.push(fid);
      }
      if (idSet.has(fid)) {
        const arr = result.get(fid)!;
        arr.push(uid);
      }
    }

    return result;
  }

  // Lấy danh sách bạn bè hiện tại của người dùng
  async getFriendsList(userId: string, options?: { sort?: string; search?: string }) {
    const relationships = await this.relationshipModel
      .find({
        $or: [
          { userId: userId, status: RelationshipStatus.ACCEPTED },
          { friendId: userId, status: RelationshipStatus.ACCEPTED },
        ],
      })
      .populate('userId friendId', '-password -email -createdAt -updatedAt -__v')
      .lean()
      .exec();

    // Lọc trùng để chỉ trả về bạn bè
    // Hide status and lastActive if user has showActivityStatus = false
    let friends = relationships.map((rel: any) => {
      const friend =
        rel.userId._id.toString() === userId
          ? { ...rel.friendId, time: rel.sendRequestAt }
          : { ...rel.userId, time: rel.sendRequestAt };

      // If user has hidden activity status, mask their status info
      if (friend.showActivityStatus === false) {
        return {
          ...friend,
          status: 'HIDDEN',
          lastActive: null,
        };
      }

      return friend;
    });

    // Search filter by name
    if (options?.search) {
      const searchLower = options.search.toLowerCase();
      friends = friends.filter((f: any) => {
        const name = `${f.firstName || ''} ${f.lastName || ''}`.trim().toLowerCase();
        return name.includes(searchLower);
      });
    }

    // Sort by name
    if (options?.sort === 'name-asc' || options?.sort === 'asc') {
      friends.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameA.localeCompare(nameB, 'vi');
      });
    } else if (options?.sort === 'name-desc' || options?.sort === 'desc') {
      friends.sort((a: any, b: any) => {
        const nameA = `${a.firstName || ''} ${a.lastName || ''}`.trim().toLowerCase();
        const nameB = `${b.firstName || ''} ${b.lastName || ''}`.trim().toLowerCase();
        return nameB.localeCompare(nameA, 'vi');
      });
    }

    return friends;
  }

  // Kiểm tra xem 2 người dùng có phải là bạn bè không
  async checkFriendship(
    userId: string,
    targetUserId: string
  ): Promise<{ isFriend: boolean; status: string | null }> {
    const relationship = await this.relationshipModel
      .findOne({
        $or: [
          { userId: userId, friendId: targetUserId },
          { userId: targetUserId, friendId: userId },
        ],
      })
      .lean()
      .exec();

    if (!relationship) {
      return { isFriend: false, status: null };
    }

    return {
      isFriend: relationship.status === RelationshipStatus.ACCEPTED,
      status: relationship.status,
    };
  }

  // Check if a user is blocked
  async isUserBlocked(userId: string, targetUserId: string): Promise<boolean> {
    const relationship = await this.relationshipModel.findOne({
      $or: [
        { userId: userId, friendId: targetUserId },
        { userId: targetUserId, friendId: userId },
      ],
      status: RelationshipStatus.BLOCKED,
    });

    return !!relationship;
  }

  // Restrict a user (hide conversation but still friends)
  async restrictUser(userId: string, targetUserId: string) {
    const relationship = await this.relationshipModel.findOne({
      $or: [
        { userId: new Types.ObjectId(userId), friendId: new Types.ObjectId(targetUserId) },
        { userId: new Types.ObjectId(targetUserId), friendId: new Types.ObjectId(userId) },
      ],
    });

    if (!relationship) {
      throw new NotFoundException('Không tìm thấy mối quan hệ');
    }

    // Set restrict flag (keep friendship status)
    relationship.restrict = {
      isRestricted: true,
      restrictedAt: new Date(),
      userRestrictedId: new Types.ObjectId(userId),
    };
    await relationship.save();

    return { message: 'Đã hạn chế người dùng này' };
  }

  // Unrestrict a user
  async unrestrictUser(userId: string, targetUserId: string) {
    const relationship = await this.relationshipModel.findOne({
      $or: [
        { userId: userId, friendId: targetUserId },
        { userId: targetUserId, friendId: userId },
      ],
      'restrict.userRestrictedId': new Types.ObjectId(userId),
    });

    if (!relationship) {
      throw new NotFoundException('Không tìm thấy người dùng bị hạn chế');
    }

    relationship.restrict = {
      isRestricted: false,
      restrictedAt: null,
      userRestrictedId: null,
    };
    await relationship.save();

    return { message: 'Đã bỏ hạn chế người dùng' };
  }

  // Get restricted users (users you've restricted)
  async getRestrictedUsers(userId: string) {
    const restrictedRelationships = await this.relationshipModel
      .find({
        'restrict.isRestricted': true,
        'restrict.userRestrictedId': new Types.ObjectId(userId),
      })
      .populate('userId friendId', 'firstName lastName avatar username')
      .lean();

    return restrictedRelationships.map((rel: any) => {
      // Return the OTHER user (the one being restricted)
      // After populate, userId and friendId are objects with _id
      const restrictedUser = rel.userId._id.toString() === userId ? rel.friendId : rel.userId;
      return {
        ...restrictedUser,
        restrictedAt: rel.restrict?.restrictedAt,
      };
    });
  }

  // ==================== BLOCK USER METHODS ====================

  /**
   * Block một user
   * @param userId - Người thực hiện block
   * @param blockedUserId - Người bị block
   * @param blockType - Loại block:
   *   - MESSAGE_ONLY: Chỉ block tin nhắn/cuộc gọi, vẫn giữ bạn bè
   *   - FULL_BLOCK: Block hoàn toàn + xóa kết bạn
   */
  async blockUser(
    userId: string,
    blockedUserId: string,
    blockType: 'MESSAGE_ONLY' | 'FULL_BLOCK' = 'MESSAGE_ONLY'
  ) {
    // 1. Tìm relationship giữa 2 user
    let relationship = await this.relationshipModel.findOne({
      $or: [
        { $and: [{ userId: userId }, { friendId: blockedUserId }] },
        { $and: [{ userId: blockedUserId }, { friendId: userId }] },
      ],
    });

    // 2. Xử lý theo loại block
    if (blockType === 'FULL_BLOCK') {
      // FULL_BLOCK: Block hoàn toàn + xóa kết bạn
      if (relationship) {
        relationship = await this.relationshipModel.findByIdAndUpdate(
          relationship._id,
          {
            status: RelationshipStatus.BLOCKED,
            block: {
              isBlocked: true,
              blockedAt: new Date(),
              userBlockedId: new Types.ObjectId(userId),
            },
          },
          { new: true }
        );
      } else {
        // Tạo mới relationship với status BLOCKED
        relationship = await this.relationshipModel.create({
          userId: userId,
          friendId: blockedUserId,
          status: RelationshipStatus.BLOCKED,
          block: {
            isBlocked: true,
            blockedAt: new Date(),
            userBlockedId: new Types.ObjectId(userId),
          },
        });
      }
    } else {
      // MESSAGE_ONLY: Chỉ block tin nhắn, giữ nguyên status bạn bè
      if (relationship) {
        relationship = await this.relationshipModel.findByIdAndUpdate(
          relationship._id,
          {
            // Giữ nguyên status (ACCEPTED nếu là bạn bè)
            block: {
              isBlocked: true,
              blockedAt: new Date(),
              userBlockedId: new Types.ObjectId(userId),
            },
          },
          { new: true }
        );
      } else {
        // Chưa có relationship -> tạo mới với status BLOCKED (vì chưa từng là bạn bè)
        relationship = await this.relationshipModel.create({
          userId: userId,
          friendId: blockedUserId,
          status: RelationshipStatus.BLOCKED,
          block: {
            isBlocked: true,
            blockedAt: new Date(),
            userBlockedId: new Types.ObjectId(userId),
          },
        });
      }
    }

    // 3. Block conversation DIRECT giữa 2 người (nếu có)
    await this.conversationModel.updateOne(
      {
        type: 'DIRECT',
        participants: {
          $all: [{ $elemMatch: { user: userId } }, { $elemMatch: { user: blockedUserId } }],
        },
      },
      { isBlocked: true }
    );

    return { relationship, blockType };
  }

  /**
   * Unblock một user
   */
  async unblockUser(userId: string, unblockedUserId: string) {
    // 1. Tìm relationship
    const relationship = await this.relationshipModel.findOne({
      $or: [
        { $and: [{ userId: userId }, { friendId: unblockedUserId }] },
        { $and: [{ userId: unblockedUserId }, { friendId: userId }] },
      ],
    });

    if (!relationship) {
      throw new NotFoundException('Không tìm thấy mối quan hệ');
    }

    // Kiểm tra xem người này có phải là người đã block không
    if (relationship.block?.userBlockedId?.toString() !== userId) {
      throw new ConflictException('Bạn không phải người đã block');
    }

    // 2. Cập nhật relationship - đưa về REJECTED (không còn là bạn bè)
    await this.relationshipModel.findByIdAndUpdate(relationship._id, {
      status: RelationshipStatus.REJECTED,
      block: {
        isBlocked: false,
        blockedAt: null,
        userBlockedId: null,
      },
    });

    // 3. Unblock conversation
    await this.conversationModel.updateOne(
      {
        type: 'DIRECT',
        participants: {
          $all: [{ $elemMatch: { user: userId } }, { $elemMatch: { user: unblockedUserId } }],
        },
      },
      { isBlocked: false }
    );

    return { success: true, message: 'Đã bỏ chặn thành công' };
  }

  /**
   * Kiểm tra xem user có bị block không
   */
  async checkBlocked(
    userId: string,
    targetUserId: string
  ): Promise<{
    isBlocked: boolean;
    blockedBy: string | null;
  }> {
    const relationship = await this.relationshipModel.findOne({
      $or: [
        { $and: [{ userId: userId }, { friendId: targetUserId }] },
        { $and: [{ userId: targetUserId }, { friendId: userId }] },
      ],
      status: RelationshipStatus.BLOCKED,
    });

    if (relationship && relationship.block?.isBlocked) {
      return {
        isBlocked: true,
        blockedBy: relationship.block.userBlockedId?.toString() || null,
      };
    }

    return { isBlocked: false, blockedBy: null };
  }

  /**
   * Lấy danh sách những user mà mình đã block
   */
  async getBlockedUsers(userId: string) {
    const relationships = await this.relationshipModel
      .find({
        'block.isBlocked': true,
        'block.userBlockedId': new Types.ObjectId(userId),
      })
      .populate('userId friendId', '-password -email -createdAt -updatedAt -__v')
      .lean();

    // Trả về user bị block (không phải người block)
    return relationships.map((rel: any) => {
      const blockedById = rel.block?.userBlockedId?.toString();
      if (blockedById === rel.userId?._id?.toString()) {
        return rel.friendId;
      } else {
        return rel.userId;
      }
    });
  }
}
