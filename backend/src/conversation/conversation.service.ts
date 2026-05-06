import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateConversationDto } from './dto/create-conversation.dto';
import {
  UpdateConversationDto,
  UpdateNicknameDto,
  UpdateQuickReactionDto,
  MuteConversationDto,
} from './dto/update-conversation.dto';
import { Model, Types } from 'mongoose';
import { Conversation, ConversationDocument } from '../conversation/entities/conversation.entity';
import { InjectModel } from '@nestjs/mongoose';
import { Message, MessageType } from '../chat/entities/message.entity';
import { Account, AccountDocument } from '../account/entities/account.entity';

@Injectable()
export class ConversationService {
  constructor(
    @InjectModel(Conversation.name) private readonly conversationModel: Model<ConversationDocument>,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(Account.name) private readonly accountModel: Model<AccountDocument>
  ) {}

  private isParticipantActive(participant: any): boolean {
    return !participant?.kickedAt && !participant?.leftAt;
  }

  private getParticipantUserId(participant: any): string {
    return participant?.user?._id?.toString?.() || participant?.user?.toString?.() || '';
  }

  private getUnreadCountForUser(unreadCount: any, userId: string): number {
    if (!unreadCount) return 0;

    const value =
      typeof unreadCount.get === 'function' ? unreadCount.get(userId) : unreadCount[userId];
    const count = Number(value || 0);
    return Number.isFinite(count) ? Math.max(0, count) : 0;
  }

  private async appendSystemJoinMessage(conversationId: string, joinedUserId: string) {
    const joinedUser = await this.accountModel.findById(joinedUserId).lean();
    const joinedName = joinedUser
      ? `${joinedUser.firstName || ''} ${joinedUser.lastName || ''}`.trim() || joinedUser.username || 'Ai đó'
      : 'Ai đó';

    const systemMessage = await this.messageModel.create({
      conversationId: new Types.ObjectId(conversationId),
      senderId: new Types.ObjectId(),
      type: MessageType.SYSTEM,
      content: `${joinedName} đã tham gia nhóm`,
    });

    await this.conversationModel
      .updateOne(
        { _id: conversationId },
        { $set: { lastMessage: systemMessage._id, lastMessageAt: new Date() } }
      )
      .exec();

    return systemMessage;
  }

  async create(createConversationDto: CreateConversationDto) {
    const converstation = await this.conversationModel.create(createConversationDto);
    return await converstation.save();
  }

  async findAll() {
    return await this.conversationModel.find().exec();
  }

  async findConversationByUserId(userId: string, options?: { filter?: string; search?: string }) {
    const filter = (options?.filter || 'all').toLowerCase();
    const rawSearch = String(options?.search || '').trim();
    const hasSearch = rawSearch.length > 0;

    const query: any = {
      'participants.user': new Types.ObjectId(userId),
      isDeleted: { $ne: true },
    };

    if (filter === 'group') {
      query.type = 'GROUP';
    } else if (filter === 'direct') {
      query.type = 'DIRECT';
    }

    if (filter === 'unread') {
      query[`unreadCount.${userId}`] = { $gt: 0 };
    }

    const conversations = await this.conversationModel
      .find(query)
      .populate('participants.user', 'firstName lastName username avatar status lastActive')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .populate('pinnedMessage')
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .sort({ lastMessageAt: -1 })
      .exec();

    // BỘ LỌC ẨN HỘI THOẠI SAU KHI XÓA
    const validConversations = conversations.filter((conv) => {
      const participant = conv.participants.find((p) => {
        const pUserId = p.user && (p.user as any)._id ? (p.user as any)._id.toString() : null;
        return pUserId === userId;
      });

      if (!participant) return false;

      if (participant.deletedAt) {
        // Tình huống: Người dùng xóa lúc T1. Nếu `lastMessageAt` <= T1 thì hội thoại đang trống với họ.
        if (
          !conv.lastMessageAt ||
          new Date(conv.lastMessageAt) <= new Date(participant.deletedAt)
        ) {
          return false;
        }
      }
      return true;
    });

    if (validConversations.length === 0) {
      return [];
    }

    const result = validConversations.map((conv) => {
      const conversationObj = conv.toObject();
      return {
        ...conversationObj,
        unreadCount: this.getUnreadCountForUser(conversationObj.unreadCount, userId),
        participants: conversationObj.participants.map((p: any) => ({
          ...p,
          isPinned: p.isPinned ?? false,
          isMuted: p.isMuted ?? false,
        })),
      };
    });

    if (hasSearch) {
      const lower = rawSearch.toLowerCase();
      return result.filter((conv: any) => {
        if (conv.type === 'GROUP') {
          return String(conv.nickname || '').toLowerCase().includes(lower);
        }
        const other = (conv.participants || []).find(
          (p: any) => p.user && String(p.user._id) !== userId,
        );
        const nick = other?.nickname || '';
        const fullName = `${other?.user?.firstName || ''} ${other?.user?.lastName || ''}`;
        const uname = other?.user?.username || '';
        return (
          String(nick).toLowerCase().includes(lower) ||
          fullName.toLowerCase().includes(lower) ||
          String(uname).toLowerCase().includes(lower)
        );
      });
    }

    return result;
  }

  async findGroupConversations(userId: string, options?: { sort?: string; search?: string }) {
    const normalizedSearch = String(options?.search || '').trim();
    const hasSearch = normalizedSearch.length > 0;

    const participantFilter: any = {
      user: userId,
    };

    // Default list keeps hidden conversations excluded.
    // When user is actively searching, include hidden conversations so they can be discovered again.
    if (!hasSearch) {
      // `deletedAt = Date` means hidden. `deletedAt = null` (or missing field) means visible.
      participantFilter.deletedAt = null;
    }

    const filter: any = {
      type: 'GROUP',
      isDeleted: { $ne: true },
      participants: {
        $elemMatch: participantFilter,
      },
    };

    let sortOption: any = { lastMessageAt: -1 };
    if (options?.sort) {
      switch (options.sort) {
        case 'name-asc':
          sortOption = { name: 1 };
          break;
        case 'name-desc':
          sortOption = { name: -1 };
          break;
        case 'recent':
          sortOption = { lastMessageAt: -1 };
          break;
        case 'oldest':
          sortOption = { lastMessageAt: 1 };
          break;
      }
    }

    let conversations: Conversation[] = await this.conversationModel
      .find(filter)
      .populate('participants.user', 'firstName lastName username avatar status lastActive')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .sort(sortOption)
      .exec();

    if (hasSearch) {
      const searchLower = normalizedSearch.toLowerCase();
      conversations = conversations.filter((conv) => {
        const convWithName = conv as Conversation & { name?: string };
        const searchableName = String(conv.nickname || convWithName.name || '');
        return searchableName.toLowerCase().includes(searchLower);
      });
    }

    return conversations;
  }

  async updateLastMessage(id: string, lastMessageId: string) {
    return await this.conversationModel
      .updateOne({ _id: id }, { $set: { lastMessage: lastMessageId, lastMessageAt: new Date() } })
      .exec();
  }

  async update(id: string, updateConversationDto: UpdateConversationDto | UpdateQuickReactionDto) {
    return await this.conversationModel.findByIdAndUpdate(id, updateConversationDto).exec();
  }

  async updateParticipantNickname(updateParticipantNicknameDto: UpdateNicknameDto) {
    return await this.conversationModel
      .updateOne(
        {
          _id: updateParticipantNicknameDto.conversationId,
          'participants.user': updateParticipantNicknameDto.targetUserId,
        },
        { $set: { 'participants.$.nickname': updateParticipantNicknameDto.nickname } }
      )
      .exec();
  }

  // Mark conversation as read by updating lastReadAt for the user
  async markAsRead(conversationId: string, userId: string) {
    return await this.conversationModel
      .updateOne(
        { _id: conversationId, 'participants.user': new Types.ObjectId(userId) },
        {
          $set: {
            'participants.$.lastReadAt': new Date(),
            [`unreadCount.${userId}`]: 0,
          },
        }
      )
      .exec();
  }

  // Mute/unmute conversation for a user
  async muteConversation(userId: string, muteDto: MuteConversationDto) {
    return await this.conversationModel
      .updateOne(
        { _id: muteDto.conversationId, 'participants.user': userId },
        { $set: { 'participants.$.isMuted': muteDto.isMuted } }
      )
      .exec();
  }

  async remove(id: string) {
    return await this.conversationModel.findByIdAndDelete(id).exec();
  }

  async findById(id: string) {
    return await this.conversationModel
      .findById(id)
      .populate('participants.user', 'firstName lastName username avatar status lastActive role')

      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .populate('pinnedMessage')
      .exec();
  }

  async findConversationDetailForUser(conversationId: string, userId: string) {
    const conversation = await this.findById(conversationId);
    if ((conversation as any)?.isDeleted) {
      throw new NotFoundException('NhÃ³m nÃ y Ä‘Ã£ bá»‹ giáº£i tÃ¡n');
    }
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const participant = conversation.participants.find(
      (p) => {
        const participantUserId =
          p.user && (p.user as any)._id ? (p.user as any)._id.toString() : p.user?.toString?.();
        return participantUserId === userId;
      }
    );

    if (!participant || participant.kickedAt || participant.leftAt) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    return conversation;
  }

  async createGroup(creatorId: string, memberIds: string[], groupName?: string, avatar?: string) {
    if (!memberIds || memberIds.length < 1) {
      throw new BadRequestException('Nhóm cần ít nhất 2 thành viên (bao gồm bạn)');
    }

    const participants = [
      {
        user: new Types.ObjectId(creatorId),
        joinedAt: new Date(),
        isAdmin: true,
        nickname: '',
      },
      ...memberIds.map((memberId) => ({
        user: new Types.ObjectId(memberId),
        joinedAt: new Date(),
        isAdmin: false,
        nickname: '',
      })),
    ];
    const group = new this.conversationModel({
      type: 'GROUP',
      nickname: groupName || 'Nhóm mới',
      creator: new Types.ObjectId(creatorId),
      participants,
      ...(avatar && { avatar }),
    });

    const saved = await group.save();
    return this.findById(saved._id.toString());
  }
  async isUserInConversation(conversationId: string, userId: string): Promise<boolean> {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) return false;
    if (conversation.isDeleted) return false;

    return conversation.participants.some(
      (p) => p.user.toString() === userId && !p.kickedAt && !p.leftAt
    );
  }

  async dissolveGroup(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('KhÃ´ng tÃ¬m tháº¥y cuá»™c trÃ² chuyá»‡n');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chá»‰ cÃ³ thá»ƒ giáº£i tÃ¡n nhÃ³m chat');
    }

    if (conversation.creator?.toString() !== userId) {
      throw new ForbiddenException('Chá»‰ trÆ°á»Ÿng nhÃ³m má»›i cÃ³ thá»ƒ giáº£i tÃ¡n nhÃ³m');
    }

    if (conversation.isDeleted) {
      return await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username avatar')
        .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
        .exec();
    }

    const dissolvedAt = new Date();
    const currentParticipants = Array.isArray((conversation as any).participants)
      ? (conversation as any).participants
      : [];

    const nextParticipants = currentParticipants.map((participant: any) => {
      const rawParticipant = participant?.toObject ? participant.toObject() : participant;
      const isActive = !rawParticipant?.leftAt && !rawParticipant?.kickedAt;

      return {
        ...rawParticipant,
        leftAt: rawParticipant?.leftAt || (isActive ? dissolvedAt : rawParticipant?.leftAt),
        deletedAt: rawParticipant?.deletedAt || dissolvedAt,
      };
    });

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $set: {
            isDeleted: true,
            deletedAt: dissolvedAt,
            participants: nextParticipants,
            joinRequests: [],
          },
        },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .exec();
  }
  async updateGroupName(conversationId: string, userId: string, name: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể đổi tên cho nhóm chat');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của nhóm này');
    }

    return await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: { nickname: name } }, { new: true })
      .exec();
  }
  async updateGroupAvatar(conversationId: string, userId: string, avatarUrl: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể đổi avatar cho nhóm chat');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của nhóm này');
    }

    return await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: { avatar: avatarUrl } }, { new: true })
      .exec();
  }
  async addMember(
    conversationId: string,
    requestUserId: string,
    newUserId: string,
    options?: {
      skipPermissionCheck?: boolean;
      skipRequesterMembershipCheck?: boolean;
    }
  ) {
    if (!Types.ObjectId.isValid(newUserId)) {
      throw new BadRequestException('ID người dùng không hợp lệ');
    }

    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    // Nếu là DIRECT conversation, convert thành GROUP trước
    if (conversation.type === 'DIRECT') {
      // Convert DIRECT thành GROUP
      conversation.type = 'GROUP';
      conversation.nickname = conversation.nickname || 'Nhóm mới';
      // Ép kiểu để tránh xung đột type ObjectId giữa mongoose & mongodb
      conversation.creator = new Types.ObjectId(requestUserId) as any;
      // Đánh dấu người tạo là admin
      const creatorParticipant = conversation.participants.find(
        (p) => p.user.toString() === requestUserId
      );
      if (creatorParticipant) {
        creatorParticipant.isAdmin = true;
      }
      await conversation.save();
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể thêm thành viên vào nhóm chat');
    }

    const skipPermissionCheck = Boolean(options?.skipPermissionCheck);
    const skipRequesterMembershipCheck = Boolean(options?.skipRequesterMembershipCheck);

    const isAdmin = await this.isUserAdmin(conversationId, requestUserId);
    const allowMembersToAdd = conversation.settings?.allowMembersToAdd ?? true;

    if (!skipPermissionCheck && !allowMembersToAdd && !isAdmin) {
      throw new ForbiddenException('Chỉ quản trị viên mới có thể thêm thành viên');
    }

    const isMember = conversation.participants.some(
      (p) => p.user.toString() === requestUserId && !p.kickedAt && !p.leftAt
    );
    if (!skipRequesterMembershipCheck && !isMember) {
      throw new ForbiddenException('Bạn không phải thành viên của nhóm này');
    }

    const existingMember = conversation.participants.find((p) => p.user.toString() === newUserId);

    if (existingMember && this.isParticipantActive(existingMember)) {
      // Idempotent behavior: if user is already an active member, return latest state.
      return await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username avatar')
        .exec();
    }

    const newUserObjectId = new Types.ObjectId(newUserId);

    // Re-add if previously kicked or left
    if (existingMember && (existingMember.kickedAt || existingMember.leftAt)) {
      return await this.conversationModel
        .findByIdAndUpdate(
          conversationId,
          {
            $set: {
              'participants.$[elem].kickedAt': null,
              'participants.$[elem].leftAt': null,
              'participants.$[elem].joinedAt': new Date(),
              'participants.$[elem].deletedAt': null,
            },
          },
          {
            new: true,
            arrayFilters: [{ 'elem.user': newUserObjectId }],
          }
        )
        .populate('participants.user', 'firstName lastName username avatar')
        .exec();
    }

    // Add new member
    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $push: {
            participants: {
              user: newUserObjectId,
              joinedAt: new Date(),
              isAdmin: false,
              nickname: '',
            },
          },
        },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  /**
   * Bulk add members vào nhóm. Thay vì gọi addMember N lần (mỗi lần ~3-4 query),
   * gom thành: 1 findById + 1 updateOne (re-add đã rời) + 1 updateOne (push mới) + 1 final populate.
   * Tổng query c\u1ED1 \u0111\u1ECBnh = O(1) theo số members.
   */
  async addMembers(
    conversationId: string,
    requestUserId: string,
    newUserIds: string[],
    options?: {
      skipPermissionCheck?: boolean;
      skipRequesterMembershipCheck?: boolean;
    },
  ): Promise<{
    conversation: Conversation | null;
    addedUserIds: string[];
    rejoinedUserIds: string[];
    alreadyActiveUserIds: string[];
  }> {
    const validIds = Array.from(
      new Set(newUserIds.filter((id) => id && Types.ObjectId.isValid(id))),
    );
    if (validIds.length === 0) {
      throw new BadRequestException('Danh sách thành viên không hợp lệ');
    }

    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type === 'DIRECT') {
      conversation.type = 'GROUP';
      conversation.nickname = conversation.nickname || 'Nhóm mới';
      conversation.creator = new Types.ObjectId(requestUserId) as any;
      const creatorParticipant = conversation.participants.find(
        (p) => p.user.toString() === requestUserId,
      );
      if (creatorParticipant) creatorParticipant.isAdmin = true;
      await conversation.save();
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể thêm thành viên vào nhóm chat');
    }

    const skipPermissionCheck = Boolean(options?.skipPermissionCheck);
    const skipRequesterMembershipCheck = Boolean(options?.skipRequesterMembershipCheck);

    const requesterParticipant = conversation.participants.find(
      (p) => p.user.toString() === requestUserId && !p.kickedAt && !p.leftAt,
    );
    const isAdmin = !!requesterParticipant?.isAdmin || conversation.creator?.toString() === requestUserId;
    const allowMembersToAdd = conversation.settings?.allowMembersToAdd ?? true;

    if (!skipPermissionCheck && !allowMembersToAdd && !isAdmin) {
      throw new ForbiddenException('Chỉ quản trị viên mới có thể thêm thành viên');
    }

    if (!skipRequesterMembershipCheck && !requesterParticipant) {
      throw new ForbiddenException('Bạn không phải thành viên của nhóm này');
    }

    const alreadyActive: string[] = [];
    const toRejoin: string[] = [];
    const toPush: string[] = [];

    for (const newId of validIds) {
      const existing = conversation.participants.find((p) => p.user.toString() === newId);
      if (existing && this.isParticipantActive(existing)) {
        alreadyActive.push(newId);
      } else if (existing && (existing.kickedAt || existing.leftAt)) {
        toRejoin.push(newId);
      } else {
        toPush.push(newId);
      }
    }

    if (toRejoin.length > 0) {
      const rejoinObjectIds = toRejoin.map((id) => new Types.ObjectId(id));
      await this.conversationModel.updateOne(
        { _id: conversationId },
        {
          $set: {
            'participants.$[elem].kickedAt': null,
            'participants.$[elem].leftAt': null,
            'participants.$[elem].joinedAt': new Date(),
            'participants.$[elem].deletedAt': null,
          },
        },
        { arrayFilters: [{ 'elem.user': { $in: rejoinObjectIds } }] },
      );
    }

    if (toPush.length > 0) {
      const newParticipants = toPush.map((id) => ({
        user: new Types.ObjectId(id),
        joinedAt: new Date(),
        isAdmin: false,
        nickname: '',
      }));
      await this.conversationModel.updateOne(
        { _id: conversationId },
        { $push: { participants: { $each: newParticipants } } },
      );
    }

    const updated = await this.conversationModel
      .findById(conversationId)
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();

    return {
      conversation: updated,
      addedUserIds: toPush,
      rejoinedUserIds: toRejoin,
      alreadyActiveUserIds: alreadyActive,
    };
  }

  // Helper method
  async isUserAdmin(conversationId: string, userId: string): Promise<boolean> {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) return false;

    const participant = conversation.participants.find(
      (p) => p.user.toString() === userId && !p.kickedAt && !p.leftAt
    );
    return participant?.isAdmin ?? false;
  }

  // Helper method to check if user is creator
  async isUserCreator(conversationId: string, userId: string): Promise<boolean> {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) return false;
    return conversation.creator?.toString() === userId;
  }

  // Kick thành viên khỏi nhóm (creator can kick anyone, deputy can kick non-admin members)
  async removeMember(conversationId: string, adminUserId: string, targetUserId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể kick thành viên từ nhóm chat');
    }

    const targetParticipant = conversation.participants.find(
      (p) => p.user.toString() === targetUserId
    );

    if (!targetParticipant) {
      throw new BadRequestException('Người dùng không thuộc nhóm này');
    }

    if (!this.isParticipantActive(targetParticipant)) {
      // Idempotent behavior: target already left/kicked -> return latest state.
      return await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username avatar')
        .exec();
    }

    const isCreator = conversation.creator?.toString() === adminUserId;
    const isAdmin = await this.isUserAdmin(conversationId, adminUserId);

    if (!isCreator && !isAdmin) {
      throw new ForbiddenException('Chỉ trưởng nhóm hoặc phó nhóm mới có thể kick thành viên');
    }

    // Cannot kick creator
    if (conversation.creator?.toString() === targetUserId) {
      throw new ForbiddenException('Không thể kick trưởng nhóm');
    }

    // Deputy can only kick non-admin members
    if (!isCreator) {
      const targetIsAdmin = await this.isUserAdmin(conversationId, targetUserId);
      if (targetIsAdmin) {
        throw new ForbiddenException('Phó nhóm không thể kick phó nhóm khác');
      }
    }

    const kickedAt = new Date();

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': new Types.ObjectId(targetUserId) },
        { $set: { 'participants.$.kickedAt': kickedAt } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }
  async transferOwnership(conversationId: string, currentOwnerId: string, targetUserId: string) {
    if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(targetUserId)) {
      throw new BadRequestException('ID không hợp lệ');
    }

    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể chuyển trưởng nhóm trong nhóm chat');
    }

    if (conversation.creator?.toString() !== currentOwnerId) {
      throw new ForbiddenException('Chỉ trưởng nhóm mới có thể chuyển quyền trưởng nhóm');
    }

    if (currentOwnerId === targetUserId) {
      throw new BadRequestException('Người nhận quyền phải là thành viên khác');
    }

    const targetParticipant = conversation.participants.find(
      (p) => this.getParticipantUserId(p) === targetUserId
    );

    if (!targetParticipant || !this.isParticipantActive(targetParticipant)) {
      throw new BadRequestException('Người nhận quyền không phải thành viên đang hoạt động');
    }

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $set: {
            creator: new Types.ObjectId(targetUserId) as any,
            'participants.$[target].isAdmin': true,
          },
        },
        {
          new: true,
          arrayFilters: [{ 'target.user': new Types.ObjectId(targetUserId) }],
        }
      )
      .populate('participants.user', 'firstName lastName username avatar status lastActive')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .exec();
  }

  async leaveGroup(
    conversationId: string,
    userId: string,
    options?: { transferToUserId?: string; transferToRandom?: boolean }
  ) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể rời khỏi nhóm chat');
    }

    const participant = conversation.participants.find((p) => this.getParticipantUserId(p) === userId);
    if (!participant) {
      throw new BadRequestException('Bạn không phải thành viên của nhóm này');
    }

    if (!this.isParticipantActive(participant)) {
      // Idempotent behavior: already left/kicked.
      const conversationUpdated = await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username avatar')
        .exec();

      return { conversation: conversationUpdated, newCreatorId: undefined };
    }

    let newCreatorId: string | undefined;
    if (conversation.creator?.toString() === userId) {
      const activeCandidates = conversation.participants.filter(
        (p) => this.getParticipantUserId(p) !== userId && this.isParticipantActive(p)
      );

      if (activeCandidates.length === 0) {
        throw new BadRequestException('Không còn thành viên khác để nhận quyền trưởng nhóm');
      }

      if (options?.transferToUserId) {
        const target = activeCandidates.find(
          (p) => this.getParticipantUserId(p) === options.transferToUserId
        );

        if (!target) {
          throw new BadRequestException('Người nhận quyền không phải thành viên đang hoạt động');
        }

        newCreatorId = options.transferToUserId;
      } else if (options?.transferToRandom) {
        const randomIndex = Math.floor(Math.random() * activeCandidates.length);
        newCreatorId = this.getParticipantUserId(activeCandidates[randomIndex]);
      } else {
        throw new BadRequestException(
          'Chủ nhóm cần chọn người nhận quyền hoặc cho phép chọn ngẫu nhiên trước khi rời nhóm'
        );
      }
    }

    const userObjectId = new Types.ObjectId(userId);
    const leftAt = new Date();

    const setObj: Record<string, any> = {
      'participants.$[leaver].leftAt': leftAt,
      'participants.$[leaver].isAdmin': false,
    };

    const arrayFilters: Record<string, any>[] = [{ 'leaver.user': userObjectId }];

    if (newCreatorId) {
      setObj.creator = new Types.ObjectId(newCreatorId) as any;
      setObj['participants.$[newOwner].isAdmin'] = true;
      arrayFilters.push({ 'newOwner.user': new Types.ObjectId(newCreatorId) });
    }

    const conversationUpdated = await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        { $set: setObj },
        { new: true, arrayFilters }
      )
      .populate('participants.user', 'firstName lastName username avatar status lastActive')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .exec();

    return { conversation: conversationUpdated, newCreatorId };
  }

  // Phân quyền phó nhóm (chỉ trưởng nhóm mới có thể thực hiện, tối đa 3 phó nhóm)
  async updateAdminStatus(
    conversationId: string,
    creatorUserId: string,
    targetUserId: string,
    isAdmin: boolean
  ) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể phân quyền trong nhóm chat');
    }

    // Only creator can assign/remove deputy
    if (conversation.creator?.toString() !== creatorUserId) {
      throw new ForbiddenException('Chỉ trưởng nhóm mới có thể bổ nhiệm/bãi nhiệm phó nhóm');
    }

    // Cannot change admin status of creator
    if (conversation.creator?.toString() === targetUserId) {
      throw new ForbiddenException('Không thể thay đổi quyền của trưởng nhóm');
    }

    if (isAdmin) {
      // Count current deputies (excluding creator)
      const currentDeputyCount = conversation.participants.filter(
        (p) =>
          p.isAdmin &&
          p.user.toString() !== conversation.creator?.toString() &&
          !p.kickedAt &&
          !p.leftAt
      ).length;
      if (currentDeputyCount >= 3) {
        throw new BadRequestException('Đã đạt giới hạn tối đa 3 phó nhóm');
      }
    }

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': targetUserId },
        { $set: { 'participants.$.isAdmin': isAdmin } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Đổi nickname của member
  async updateMemberNickname(
    conversationId: string,
    userId: string,
    targetUserId: string,
    nickname: string
  ) {
    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': targetUserId },
        { $set: { 'participants.$.nickname': nickname } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Cập nhật settings nhóm (dùng dot notation để không ghi đè settings khác)
  async updateSettings(conversationId: string, userId: string, settings: Record<string, any>) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    if (Object.keys(settings || {}).length > 0) {
      const isCreator = await this.isUserCreator(conversationId, userId);
      const isAdmin = await this.isUserAdmin(conversationId, userId);

      if (!isCreator && !isAdmin) {
        throw new ForbiddenException(
          'Chỉ nhóm trưởng hoặc nhóm phó mới có thể thay đổi cài đặt này'
        );
      }
    }

    // Lọc ra những settings thực sự thay đổi (tránh tạo system message trùng)
    const currentSettings = conversation.settings || {};
    const changedSettings: Record<string, any> = {};
    for (const key of Object.keys(settings)) {
      if (currentSettings[key] !== settings[key]) {
        changedSettings[key] = settings[key];
      }
    }

    // Không có gì thay đổi → trả về conversation hiện tại
    if (Object.keys(changedSettings).length === 0) {
      return conversation;
    }

    // Dùng dot notation để chỉ update field cần thiết, không ghi đè toàn bộ settings
    const setObj: Record<string, any> = {};
    for (const [key, value] of Object.entries(changedSettings)) {
      setObj[`settings.${key}`] = value;
    }

    const updated = await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: setObj }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    return { ...updated.toObject(), changedSettings };
  }

  // Tìm conversation bằng shortId (8 ký tự cuối của _id)
  async findByShortId(shortId: string): Promise<any> {
    const conversations = await this.conversationModel
      .find({ type: 'GROUP' })
      .populate('participants.user', 'firstName lastName username avatar')
      .lean()
      .exec();

    const match = conversations.find((c) => c._id.toString().slice(-8) === shortId);

    if (!match) {
      throw new NotFoundException('Không tìm thấy nhóm');
    }

    return match;
  }

  // Tham gia nhóm qua link mời
  async joinGroupByLink(shortId: string, userId: string, description?: string) {
    const conversation = await this.findByShortId(shortId);
    const conversationId = conversation._id.toString();

    // Kiểm tra đã là thành viên chưa
    const existingMember = conversation.participants.find(
      (p: any) => p.user._id?.toString() === userId && !p.kickedAt && !p.leftAt
    );
    if (existingMember) {
      throw new BadRequestException('Bạn đã là thành viên của nhóm');
    }

    // Nếu cần duyệt → tạo yêu cầu
    if (conversation.settings?.requireApproval) {
      const result = await this.requestJoinGroup(
        conversationId,
        userId,
        description || 'Tham gia qua link nhóm'
      );

      return {
        conversationId,
        shortId,
        requireApproval: true,
        status: 'request-sent',
        joined: false,
        requestSent: true,
        result,
      };
    }

    // Thêm trực tiếp
    const updated = await this.addMember(conversationId, userId, userId, {
      skipPermissionCheck: true,
      skipRequesterMembershipCheck: true,
    });

    await this.appendSystemJoinMessage(conversationId, userId);

    return {
      conversationId,
      shortId,
      requireApproval: false,
      status: 'joined',
      joined: true,
      requestSent: false,
      result: updated,
    };
  }

  // Gửi yêu cầu tham gia nhóm
  async requestJoinGroup(conversationId: string, userId: string, description?: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }
    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ áp dụng cho nhóm chat');
    }

    // Kiểm tra đã là thành viên chưa
    const existingMember = conversation.participants.find(
      (p) => p.user.toString() === userId && !p.kickedAt && !p.leftAt
    );
    if (existingMember) {
      throw new BadRequestException('Bạn đã là thành viên của nhóm');
    }

    // Kiểm tra đã gửi yêu cầu chưa
    const existingRequest = conversation.joinRequests?.find((r) => r.user.toString() === userId);
    if (existingRequest) {
      // Idempotent behavior: existing request -> return latest conversation.
      return await this.conversationModel
        .findById(conversationId)
        .populate('joinRequests.user', 'firstName lastName username avatar')
        .exec();
    }

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $push: {
            joinRequests: {
              user: new Types.ObjectId(userId),
              description: description || '',
              requestedAt: new Date(),
            },
          },
        },
        { new: true }
      )
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .exec();
  }

  // Duyệt yêu cầu tham gia nhóm
  async approveJoinRequest(conversationId: string, adminId: string, requestUserId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isAdmin = await this.isUserAdmin(conversationId, adminId);
    const isCreator = await this.isUserCreator(conversationId, adminId);
    if (!isAdmin && !isCreator) {
      throw new ForbiddenException('Chỉ quản trị viên mới có thể duyệt yêu cầu');
    }

    const alreadyMember = conversation.participants.some(
      (p) => p.user.toString() === requestUserId && this.isParticipantActive(p)
    );

    // Always clear stale join request first (idempotent-safe).
    await this.conversationModel.findByIdAndUpdate(conversationId, {
      $pull: { joinRequests: { user: new Types.ObjectId(requestUserId) } },
    });

    if (alreadyMember) {
      return await this.conversationModel
        .findById(conversationId)
        .populate('participants.user', 'firstName lastName username avatar')
        .populate('joinRequests.user', 'firstName lastName username avatar')
        .exec();
    }

    // Thêm thành viên
    return await this.addMember(conversationId, adminId, requestUserId);
  }

  // Từ chối yêu cầu tham gia nhóm
  async rejectJoinRequest(conversationId: string, adminId: string, requestUserId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isAdmin = await this.isUserAdmin(conversationId, adminId);
    const isCreator = await this.isUserCreator(conversationId, adminId);
    if (!isAdmin && !isCreator) {
      throw new ForbiddenException('Chỉ quản trị viên mới có thể từ chối yêu cầu');
    }

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        { $pull: { joinRequests: { user: new Types.ObjectId(requestUserId) } } },
        { new: true }
      )
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .exec();
  }

  // Lấy danh sách yêu cầu tham gia nhóm
  async getJoinRequests(conversationId: string, userId: string) {
    const isAdmin = await this.isUserAdmin(conversationId, userId);
    const isCreator = await this.isUserCreator(conversationId, userId);
    if (!isAdmin && !isCreator) {
      throw new ForbiddenException('Chỉ quản trị viên mới có thể xem yêu cầu');
    }

    const conversation = await this.conversationModel
      .findById(conversationId)
      .populate('joinRequests.user', 'firstName lastName username avatar')
      .exec();

    return conversation?.joinRequests || [];
  }

  // Toggle mute notification
  async toggleMuteNotification(
    conversationId: string,
    userId: string
  ): Promise<{ isMuted: boolean }> {
    const userObjectId = new Types.ObjectId(userId);
    const conversation = await this.conversationModel.findById(conversationId);

    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const isMuted = conversation.mutedBy?.some((id) => id.toString() === userId);

    if (isMuted) {
      await this.conversationModel.findByIdAndUpdate(conversationId, {
        $pull: { mutedBy: userObjectId },
      });
      return { isMuted: false };
    } else {
      await this.conversationModel.findByIdAndUpdate(conversationId, {
        $addToSet: { mutedBy: userObjectId },
      });
      return { isMuted: true };
    }
  }

  // Check if conversation is muted
  async isConversationMuted(conversationId: string, userId: string): Promise<boolean> {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) return false;
    return conversation.mutedBy?.some((id) => id.toString() === userId) ?? false;
  }

  // Increment unread count for all participants except sender
  async incrementUnreadCount(conversationId: string, senderId: string): Promise<any> {
    const conversation = await this.conversationModel.findById(conversationId).lean();
    if (!conversation) return null;

    const updateObj: Record<string, number> = {};
    conversation.participants
      .filter((p) => this.isParticipantActive(p))
      .forEach((p) => {
        const participantId = p.user.toString();
        if (participantId !== senderId) {
          updateObj[`unreadCount.${participantId}`] = 1;
        }
      });

    if (Object.keys(updateObj).length > 0) {
      return await this.conversationModel
        .findOneAndUpdate({ _id: conversationId }, { $inc: updateObj }, { new: true })
        .lean();
    }

    return conversation;
  }

  // Reset unread count for a specific user
  async resetUnreadCount(conversationId: string, userId: string): Promise<any> {
    const conversation = await this.conversationModel.findById(conversationId).lean();
    if (!conversation) {
      return null;
    }

    const isActiveParticipant = (conversation.participants || []).some(
      (p) => p.user.toString() === userId && this.isParticipantActive(p)
    );

    if (!isActiveParticipant) {
      return conversation;
    }

    await this.conversationModel.updateOne(
      { _id: conversationId, 'participants.user': new Types.ObjectId(userId) },
      {
        $set: {
          [`unreadCount.${userId}`]: 0,
          'participants.$.lastReadAt': new Date(),
        },
      }
    );

    return await this.conversationModel.findById(conversationId).lean();
  }

  // Get total unread count for user
  async unreadCountAllConversationByUserId(userId: string) {
    const result = await this.conversationModel.aggregate([
      {
        $match: {
          $and: [
            {
              participants: {
                $elemMatch: {
                  user: new Types.ObjectId(userId),
                  kickedAt: null,
                  leftAt: null,
                },
              },
            },
            { mutedBy: { $ne: new Types.ObjectId(userId) } },
          ],
        },
      },
      {
        $project: {
          unread: {
            $ifNull: [{ $getField: { field: userId, input: '$unreadCount' } }, 0],
          },
        },
      },
      {
        $group: {
          _id: null,
          totalUnread: { $sum: '$unread' },
        },
      },
    ]);

    return {
      unreadCount: result[0]?.totalUnread ?? 0,
    };
  }

  // Thay đổi Quick Reaction
  async updateQuickReaction(conversationId: string, userId: string, emoji: string) {
    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    return await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: { quickReaction: emoji } }, { new: true })
      .exec();
  }

  // Thay đổi Theme Color
  async updateTheme(conversationId: string, userId: string, theme: string) {
    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    return await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: { theme } }, { new: true })
      .exec();
  }

  // Tạo hoặc tìm conversation với AI Chatbot
  async findOrCreateChatbotConversation(userId: string): Promise<any> {
    const BOT_USERNAME = 'ai_assistant';

    // 1. Find or Create Bot Account
    let botUser = await this.accountModel.findOne({ username: BOT_USERNAME });

    if (!botUser) {
      botUser = new this.accountModel({
        username: BOT_USERNAME,
        firstName: 'Cố vấn',
        lastName: 'AI',
        email: 'ai@system.local',
        password: '$2b$10$SomethingRandomHashForBotSecurity',
        role: 'USER',
        status: 'ACTIVE',
        avatar: 'https://cdn-icons-png.flaticon.com/512/4712/4712027.png',
        isActive: true,
      });
      await botUser.save();
    }

    // 2. Find existing CHATBOT conversation
    const existing = await this.conversationModel.findOne({
      type: 'CHATBOT',
      'participants.user': new Types.ObjectId(userId),
    });

    if (existing) {
      return this.findById(existing._id.toString());
    }

    // 3. Create new conversation
    const participants = [
      {
        user: new Types.ObjectId(userId),
        joinedAt: new Date(),
        isAdmin: true,
        nickname: '',
      },
      {
        user: botUser._id,
        joinedAt: new Date(),
        isAdmin: false,
        nickname: 'Cố vấn AI',
      },
    ];

    const newConv = new this.conversationModel({
      type: 'CHATBOT',
      participants,
      settings: {
        allowMembersToAdd: false,
        onlyAdminCanChat: false,
      },
      unreadCount: {
        [userId]: 0,
        [botUser._id.toString()]: 0,
      },
    });

    const saved = await newConv.save();
    return this.findById(saved._id.toString());
  }

  // Tạo hoặc tìm conversation cá nhân (My Documents) hoặc 1-1
  async findOrCreateAloneConversation(userId: string, targetUserId?: string): Promise<any> {
    if (targetUserId && targetUserId !== userId) {
      // Find 1-1 conversation (DIRECT) between the two users
      const existing = await this.conversationModel.findOne({
        type: 'DIRECT',
        'participants.user': {
          $all: [new Types.ObjectId(userId), new Types.ObjectId(targetUserId)],
        },
        participants: { $size: 2 },
      });

      if (existing) {
        return this.findById(existing._id.toString());
      }

      // Create new DIRECT conversation
      const participants = [
        {
          user: new Types.ObjectId(userId),
          joinedAt: new Date(),
          isAdmin: false,
        },
        {
          user: new Types.ObjectId(targetUserId),
          joinedAt: new Date(),
          isAdmin: false,
        },
      ];

      const newConv = new this.conversationModel({
        type: 'DIRECT',
        participants,
        unreadCount: {
          [userId]: 0,
          [targetUserId]: 0,
        },
      });

      const saved = await newConv.save();
      return this.findById(saved._id.toString());
    }

    // Tìm conversation ALONE đã tồn tại
    const existing = await this.conversationModel.findOne({
      type: 'ALONE',
      'participants.user': new Types.ObjectId(userId),
    });

    if (existing) {
      return this.findById(existing._id.toString());
    }

    // Tạo mới conversation ALONE
    const participants = [
      {
        user: new Types.ObjectId(userId),
        joinedAt: new Date(),
        isAdmin: true,
        nickname: '',
      },
    ];

    const newConv = new this.conversationModel({
      type: 'ALONE',
      nickname: 'Cloud của tôi',
      participants,
      creator: new Types.ObjectId(userId),
      settings: {
        allowMembersToAdd: false,
        onlyAdminCanChat: false,
        requireApproval: false,
      },
      unreadCount: {
        [userId]: 0,
      },
    });

    const saved = await newConv.save();
    return this.findById(saved._id.toString());
  }

  // Pin a message in conversation
  async pinMessage(conversationId: string, messageId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    // Verify the message exists and belongs to this conversation
    const message = await this.messageModel.findById(messageId);
    if (!message || message.conversationId.toString() !== conversationId) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $set: {
            pinnedMessage: new Types.ObjectId(messageId),
            pinnedBy: new Types.ObjectId(userId),
            pinnedAt: new Date(),
          },
        },
        { new: true }
      )
      .populate('pinnedMessage')
      .exec();
  }

  // Unpin message from conversation
  async unpinMessage(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    return await this.conversationModel
      .findByIdAndUpdate(
        conversationId,
        {
          $unset: {
            pinnedMessage: 1,
            pinnedBy: 1,
            pinnedAt: 1,
          },
        },
        { new: true }
      )
      .exec();
  }

  // Get pinned message for a conversation
  async getPinnedMessage(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    if (!conversation.pinnedMessage) {
      return null;
    }

    const message = await this.messageModel
      .findById(conversation.pinnedMessage)
      .populate('senderId', 'firstName lastName username avatar')
      .exec();

    return {
      message,
      pinnedBy: conversation.pinnedBy,
      pinnedAt: conversation.pinnedAt,
    };
  }

  // Pin conversation for a specific user
  async pinConversationForUser(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const userObjectId = new Types.ObjectId(userId);

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': userObjectId },
        { $set: { 'participants.$.isPinned': true, 'participants.$.pinnedAt': new Date() } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Unpin conversation for a specific user
  async unpinConversationForUser(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const userObjectId = new Types.ObjectId(userId);

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': userObjectId },
        { $set: { 'participants.$.isPinned': false }, $unset: { 'participants.$.pinnedAt': 1 } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Delete conversation history for a specific user (soft delete)
  async deleteConversationForUser(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const userObjectId = new Types.ObjectId(userId);

    // Mark conversation as deleted for user
    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': userObjectId },
        { $set: { 'participants.$.deletedAt': new Date() } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Restore conversation visibility for a specific user (clear soft-delete marker)
  async restoreConversationForUser(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const userObjectId = new Types.ObjectId(userId);

    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': userObjectId },
        { $set: { 'participants.$.deletedAt': null } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .populate('lastMessage', 'content type createdAt senderId attachments isForwarded')
      .exec();
  }

  // Xóa lịch sử trò chuyện cho user (giữ conversation, ẩn messages cũ)
  async deleteHistoryForUser(conversationId: string, userId: string) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    const isInConversation = await this.isUserInConversation(conversationId, userId);
    if (!isInConversation) {
      throw new ForbiddenException('Bạn không phải thành viên của cuộc trò chuyện này');
    }

    const userObjectId = new Types.ObjectId(userId);

    // Đặt isDeleteHistory = now() để ẩn tất cả messages trước thời điểm này
    return await this.conversationModel
      .findOneAndUpdate(
        { _id: conversationId, 'participants.user': userObjectId },
        { $set: { 'participants.$.isDeleteHistory': new Date() } },
        { new: true }
      )
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }

  // Update group settings (only creator or deputy can change)
  async updateGroupSettings(
    conversationId: string,
    userId: string,
    settings: {
      onlyAdminCanChat?: boolean;
      allowMembersToAdd?: boolean;
      allowMembersToChangeName?: boolean;
      allowMembersToPin?: boolean;
      allowMembersToCreateNote?: boolean;
      allowMembersToCreatePoll?: boolean;
      requireApproval?: boolean;
      markAdminMessages?: boolean;
      allowNewMembersToReadHistory?: boolean;
    }
  ) {
    const conversation = await this.conversationModel.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (conversation.type !== 'GROUP') {
      throw new BadRequestException('Chỉ có thể thay đổi cài đặt nhóm');
    }

    const isCreator = conversation.creator?.toString() === userId;
    const isAdmin = await this.isUserAdmin(conversationId, userId);

    if (!isCreator && !isAdmin) {
      throw new ForbiddenException('Chỉ trưởng nhóm hoặc phó nhóm mới có thể thay đổi cài đặt');
    }

    const settingKeys = [
      'onlyAdminCanChat',
      'allowMembersToAdd',
      'allowMembersToChangeName',
      'allowMembersToPin',
      'allowMembersToCreateNote',
      'allowMembersToCreatePoll',
      'requireApproval',
      'markAdminMessages',
      'allowNewMembersToReadHistory',
    ] as const;

    const updateObj: any = {};
    for (const key of settingKeys) {
      if (settings[key] !== undefined) {
        updateObj[`settings.${key}`] = settings[key];
      }
    }

    return await this.conversationModel
      .findByIdAndUpdate(conversationId, { $set: updateObj }, { new: true })
      .populate('participants.user', 'firstName lastName username avatar')
      .exec();
  }
}
