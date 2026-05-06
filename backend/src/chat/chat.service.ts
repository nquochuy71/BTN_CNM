import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReactMessageDto } from './dto/react-message.dto';
import { EditMessageDto } from './dto/edit-message.dto';
import {
  ConversationReadStatus,
  ConversationReadStatusDocument,
} from './entities/conversation-read-status.entity';
import { Conversation, ConversationDocument } from '../conversation/entities/conversation.entity';
import { Message, MessageType } from './entities/message.entity';

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(Conversation.name) private readonly conversationModel: Model<ConversationDocument>,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>,
    @InjectModel(ConversationReadStatus.name)
    private readonly conversationReadStatusModel: Model<ConversationReadStatusDocument>
  ) {}

  async sendMessage(createMessageDto: CreateMessageDto) {
    const message = await this.messageModel.create(createMessageDto);
    return message.save();
  }

  findAll() {
    return `This action returns all chat`;
  }

  async findAllMessagesByConversationId(
    conversationId: string,
    page: number = 1,
    limit: number = 15,
    before?: string, // cursor: load messages before this messageId
    userId?: string,
    after?: string // cursor: load messages after this messageId (for forward pagination)
  ) {
    // Use $or to match both ObjectId and string conversationId (handles legacy data)
    const objectId = new Types.ObjectId(conversationId);
    const query: Record<string, unknown> = {
      $or: [{ conversationId: objectId }, { conversationId: conversationId }],
    };

    // Get deleteHistory timestamp for this user in the conversation
    let userDeleteHistoryAt: Date | null = null;
    if (userId) {
      const conversation = await this.conversationModel.findById(conversationId);
      if (conversation) {
        const participant = conversation.participants.find(
          (p: any) => p.user && p.user._id.toString() === userId
        );
        if (participant && (participant as any).isDeleteHistory) {
          userDeleteHistoryAt = (participant as any).isDeleteHistory;
        }
      }
    }

    // Only deleteHistory should hide historical messages.
    // conversation.deletedAt is used to hide the conversation from list, not to erase message history.
    const hideMessagesBefore: Date | null = userDeleteHistoryAt;

    // Determine sort direction based on cursor type
    let sortDirection: 1 | -1 = -1; // default: newest first (before cursor)

    // Apply cursor limit if provided
    if (before) {
      const cursorMessage = await this.messageModel.findById(before);
      if (cursorMessage) {
        // Paginate based on createdAt
        query.createdAt = { $lt: cursorMessage.createdAt };
      }
    } else if (after) {
      const cursorMessage = await this.messageModel.findById(after);
      if (cursorMessage) {
        // Load messages AFTER this cursor (newer messages)
        query.createdAt = { $gt: cursorMessage.createdAt };
        sortDirection = 1; // ascending order for 'after' cursor
      }
    }

    // Apply soft delete filter (only return messages newer than deletedAt/isDeleteHistory)
    if (hideMessagesBefore) {
      query.createdAt = query.createdAt || {};
      (query.createdAt as Record<string, Date>).$gt = hideMessagesBefore;
    }

    const [messages, total] = await Promise.all([
      this.messageModel
        .find(query)
        .sort({ createdAt: sortDirection })
        .limit(limit)
        .populate('replyTo', 'content type senderId attachments createdAt')
        .populate('senderId', 'firstName lastName username avatar role')
        .populate('pollData.options.voters', '_id firstName lastName avatar')
        .populate('originalSenderId', '_id firstName lastName avatar')
        .populate({
          path: 'postId',
          select: '_id content media userId createdAt totalReacts totalComments totalShares privacy',
          populate: { path: 'userId', select: '_id firstName lastName username avatar' },
        })
        .lean(),
      this.messageModel.countDocuments(query), // Also count with query filter
    ]);

    // Always return oldest-first order for UI
    const sortedMessages = sortDirection === -1 ? messages.reverse() : messages;

    return {
      data: sortedMessages,
      pagination: {
        page,
        limit,
        total,
        hasMore: messages.length === limit, // has more older messages (before)
        hasMoreAfter: after ? messages.length === limit : false, // has more newer messages (after)
      },
    };
  }

  // Get messages surrounding a target message (for search result navigation)
  async getMessagesAround(conversationId: string, messageId: string, limit: number = 30) {
    const convId = new Types.ObjectId(conversationId);
    const targetMessage = await this.messageModel.findById(messageId).lean();
    if (!targetMessage) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    const half = Math.floor(limit / 2);
    const targetDate = (targetMessage as any).updatedAt || targetMessage.createdAt;

    // Get messages before target
    const beforeMessages = await this.messageModel
      .find({
        $or: [{ conversationId: convId }, { conversationId: conversationId }],
        createdAt: { $lt: targetMessage.createdAt },
      })
      .sort({ createdAt: -1 })
      .limit(half)
      .populate('replyTo', 'content type senderId attachments createdAt')
      .populate('senderId', 'firstName lastName username avatar role')
      .populate('pollData.options.voters', '_id firstName lastName avatar')
      .populate('originalSenderId', '_id firstName lastName avatar')
      .populate({
        path: 'postId',
        select: '_id content media userId createdAt totalReacts totalComments totalShares privacy',
        populate: { path: 'userId', select: '_id firstName lastName username avatar' },
      })
      .lean();

    // Get messages after target (including target itself)
    const afterMessages = await this.messageModel
      .find({
        $or: [{ conversationId: convId }, { conversationId: conversationId }],
        createdAt: { $gte: targetMessage.createdAt },
      })
      .sort({ createdAt: 1 })
      .limit(half + 1) // +1 to include target
      .populate('replyTo', 'content type senderId attachments createdAt')
      .populate('senderId', 'firstName lastName username avatar role')
      .populate('pollData.options.voters', '_id firstName lastName avatar')
      .populate('originalSenderId', '_id firstName lastName avatar')
      .populate({
        path: 'postId',
        select: '_id content media userId createdAt totalReacts totalComments totalShares privacy',
        populate: { path: 'userId', select: '_id firstName lastName username avatar' },
      })
      .lean();

    // Combine: before (reversed to chronological) + after
    const messages = [...beforeMessages.reverse(), ...afterMessages];

    // Check if there are more messages in each direction
    const total = await this.messageModel.countDocuments({
      $or: [{ conversationId: convId }, { conversationId: conversationId }],
    });

    const hasMoreBefore = beforeMessages.length === half;
    const hasMoreAfter = afterMessages.length === half + 1;

    return {
      data: messages,
      targetMessageId: messageId,
      pagination: {
        total,
        hasMoreBefore,
        hasMoreAfter,
      },
    };
  }

  async findOne(id: string) {
    return await this.messageModel.findById(id).exec();
  }

  async findMessageById(id: string) {
    return await this.messageModel
      .findById(id)
      .populate('senderId', 'firstName lastName username avatar')
      .exec();
  }

  update(id: string, updateMessageDto: UpdateMessageDto) {
    return `This action updates a #${id} chat`;
  }

  async deleteMessage(messageId: string, userId: string) {
    const message = await this.messageModel.findById(messageId);
    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    // Kiểm tra người gửi
    if (message.senderId && message.senderId.toString() !== userId) {
      throw new ForbiddenException('Bạn chỉ có thể xóa tin nhắn của mình');
    }

    return await this.messageModel
      .findByIdAndUpdate(
        messageId,
        {
          $set: {
            isDeleted: true,
            deletedAt: new Date(),
            content: 'Tin nhắn đã bị xóa',
            attachments: [],
          },
        },
        { new: true }
      )
      .populate('senderId', 'firstName lastName _id avatar')
      .exec();
  }

  async reactToMessage(reactMessageDto: ReactMessageDto) {
    const { messageId, userId, emotionType } = reactMessageDto;
    const userObjectId = new Types.ObjectId(userId);

    // Remove existing reaction of this user
    await this.messageModel.updateOne(
      { _id: messageId },
      {
        $pull: {
          emotions: { userId: userObjectId },
        },
      }
    );

    if (emotionType) {
      await this.messageModel.updateOne(
        { _id: messageId },
        {
          $push: {
            emotions: { userId: userObjectId, emotionType },
          },
        }
      );
    }
    return this.messageModel
      .findById(messageId)
      .populate('emotions.userId', 'username avatar fullname')
      .lean();
  }
  /**
   * Remove reaction from a message
   */
  async removeReaction(messageId: string, userId: string) {
    const userObjectId = new Types.ObjectId(userId);

    await this.messageModel.updateOne(
      { _id: messageId },
      { $pull: { emotions: { userId: userObjectId } } }
    );
    return this.messageModel.findById(messageId).lean();
  }
  async editMessage(messageId: string, userId: string, newContent: string) {
    const message = await this.messageModel.findById(messageId);
    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    // Kiểm tra người gửi
    if (message.senderId && message.senderId.toString() !== userId) {
      throw new ForbiddenException('Bạn chỉ có thể chỉnh sửa tin nhắn của mình');
    }

    // Kiểm tra thời gian (15 phút)
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    if (message.createdAt < fifteenMinutesAgo) {
      throw new BadRequestException('Chỉ có thể chỉnh sửa tin nhắn trong vòng 15 phút');
    }

    // Kiểm tra tin nhắn đã bị xóa chưa
    if (message.isDeleted) {
      throw new BadRequestException('Tin nhắn đã bị xóa');
    }

    return await this.messageModel
      .findByIdAndUpdate(
        messageId,
        {
          $set: {
            content: newContent,
            isEdited: true,
          },
        },
        { new: true }
      )
      .populate('senderId', 'firstName lastName _id avatar')
      .exec();
  }

  /**
   * Thu hồi tin nhắn với mọi người
   * - Chỉ người gửi mới được thu hồi
   * - Đánh dấu isRecalled = true
   */
  async recallMessageForEveryone(messageId: string, userId: string) {
    const message = await this.messageModel.findById(messageId);
    if (!message) {
      throw new Error('Message not found');
    }
    if (message.senderId.toString() !== userId) {
      throw new Error('Bạn không phải người gửi tin nhắn này');
    }
    if (message.isRecalled) {
      throw new Error('Tin nhắn đã được thu hồi');
    }

    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
    if (message.createdAt < fifteenMinutesAgo) {
      throw new BadRequestException('Chỉ có thể thu hồi tin nhắn trong vòng 15 phút');
    }

    // Cập nhật tin nhắn
    message.isRecalled = true;
    message.recalledBy = new Types.ObjectId(userId);
    message.recalledAt = new Date();
    message.content = 'Tin nhắn đã được thu hồi'; // Thay thế nội dung

    return message.save();
  }

  /**
   * Thu hồi tin nhắn phía mình (chỉ ẩn với người gọi)
   * - Ai cũng có thể ẩn tin nhắn phía mình
   */
  async recallMessageForSelf(messageId: string, userId: string) {
    const message = await this.messageModel.findById(messageId);
    if (!message) {
      throw new Error('Message not found');
    }

    const userObjectId = new Types.ObjectId(userId);

    // Kiểm tra xem đã ẩn chưa
    const alreadyHidden = message.hiddenFor?.some((id) => id.toString() === userId);
    if (alreadyHidden) {
      throw new Error('Tin nhắn đã được ẩn với bạn');
    }

    // Thêm userId vào danh sách hiddenFor
    await this.messageModel.updateOne(
      { _id: messageId },
      { $addToSet: { hiddenFor: userObjectId } }
    );

    return this.messageModel.findById(messageId).lean();
  }
  async markAsRead(conversationId: string, userId: string, messageId?: string) {
    if (!Types.ObjectId.isValid(conversationId) || !Types.ObjectId.isValid(userId)) {
      throw new BadRequestException('Invalid ID');
    }

    const userObjectId = new Types.ObjectId(userId);
    const convObjectId = new Types.ObjectId(conversationId);

    let targetMessageId: Types.ObjectId | undefined;

    if (messageId && Types.ObjectId.isValid(messageId)) {
      const messageExists = await this.messageModel.findOne({
        _id: new Types.ObjectId(messageId),
        $or: [{ conversationId: convObjectId }, { conversationId: conversationId }],
        isDeleted: { $ne: true },
      });
      if (messageExists) {
        targetMessageId = messageExists._id;
      }
    }

    if (!targetMessageId) {
      // If no specific message, find the latest message in conversation
      const latestMsg = await this.messageModel
        .findOne({
          $or: [{ conversationId: convObjectId }, { conversationId: conversationId }],
          isDeleted: { $ne: true },
        })
        .sort({ createdAt: -1 })
        .lean();
      if (latestMsg) {
        targetMessageId = latestMsg._id;
      } else {
        return { modifiedCount: 0 };
      }
    }

    // Update all messages from OTHER senders to READ status
    const updateResult = await this.messageModel.updateMany(
      {
        $or: [{ conversationId: convObjectId }, { conversationId: conversationId }],
        senderId: { $ne: userObjectId },
        status: { $in: ['SENT', 'DELIVERED'] },
        isDeleted: { $ne: true },
      },
      { $set: { status: 'READ' } }
    );

    const result = await this.conversationReadStatusModel
      .findOneAndUpdate(
        { conversationId: convObjectId, userId: userObjectId },
        {
          $set: {
            lastReadMessageId: targetMessageId,
            lastReadAt: new Date(),
          },
        },
        { upsert: true, new: true }
      )
      .populate('userId', 'firstName lastName _id avatar')
      .lean();

    return {
      modifiedCount: Number(updateResult.modifiedCount || 0),
      conversationId,
      readBy: userId,
      lastReadMessageId: targetMessageId,
      readStatus: result,
    };
  }

  // Get read status for conversation
  async getReadStatus(conversationId: string) {
    return await this.conversationReadStatusModel
      .find({ conversationId: new Types.ObjectId(conversationId) })
      .populate('userId', 'firstName lastName _id avatar')
      .populate('lastReadMessageId', 'createdAt')
      .lean();
  }

  async sendSystemMessage(conversationId: string, content: string) {
    const message = await this.messageModel.create({
      conversationId,
      senderId: new Types.ObjectId(), // System không có sender thực
      type: 'SYSTEM',
      content,
    });
    const saved = await message.save();
    console.log('✅ System message created:', saved._id, content);

    // Update lastMessage + lastMessageAt để conversation sort đúng
    await this.conversationModel
      .updateOne(
        { _id: conversationId },
        { $set: { lastMessage: saved._id, lastMessageAt: new Date() } }
      )
      .exec();

    return saved;
  }

  /**
   * Bulk insert system messages cho 1 conversation. Dùng khi có nhiều system message
   * sinh cùng lúc (vd: update nhiều settings 1 lần). 2 DB call cố định thay vì N×2.
   */
  async sendSystemMessages(conversationId: string, contents: string[]) {
    if (!contents || contents.length === 0) return [];
    const docs = contents.map((content) => ({
      conversationId,
      senderId: new Types.ObjectId(),
      type: 'SYSTEM' as const,
      content,
    }));
    const inserted = await this.messageModel.insertMany(docs, { ordered: false });
    const last = inserted[inserted.length - 1];
    if (last) {
      await this.conversationModel
        .updateOne(
          { _id: conversationId },
          { $set: { lastMessage: last._id, lastMessageAt: new Date() } },
        )
        .exec();
    }
    return inserted;
  }

  // Get media messages (images/videos) for a conversation with pagination
  async findMediaMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters: { senderId?: string; startDate?: Date; endDate?: Date } = {}
  ) {
    const skip = (page - 1) * limit;

    const convId = new Types.ObjectId(conversationId);

    const query: Record<string, unknown> = {
      $and: [
        { $or: [{ conversationId: convId }, { conversationId }] },
        { isDeleted: { $ne: true } },
        {
          $or: [
            { type: 'IMAGE' },
            { type: 'VIDEO' },
            { 'attachments.mediaType': { $in: ['IMAGE', 'VIDEO'] } },
          ],
        },
      ],
    };

    if (filters.senderId && Types.ObjectId.isValid(filters.senderId)) {
      (query.$and as Record<string, unknown>[]).push({
        $or: [
          { senderId: new Types.ObjectId(filters.senderId) },
          { senderId: filters.senderId },
        ],
      });
    }
    if (filters.startDate || filters.endDate) {
      query.createdAt = {};
      if (filters.startDate) (query.createdAt as Record<string, Date>).$gte = filters.startDate;
      if (filters.endDate) (query.createdAt as Record<string, Date>).$lte = filters.endDate;
    }

    const [messages, total] = await Promise.all([
      this.messageModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'firstName lastName _id avatar username')
        .lean(),
      this.messageModel.countDocuments(query),
    ]);

    return {
      data: messages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  }

  // Get file messages (documents/RAW files) for a conversation with pagination
  async findFileMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters: { senderId?: string; startDate?: Date; endDate?: Date; search?: string } = {}
  ) {
    const skip = (page - 1) * limit;

    const convId = new Types.ObjectId(conversationId);

    const query: Record<string, unknown> = {
      $and: [
        { $or: [{ conversationId: convId }, { conversationId }] },
        { isDeleted: { $ne: true } },
        { $or: [{ type: 'FILE' }, { 'attachments.mediaType': 'RAW' }] },
      ],
    };

    if (filters.senderId && Types.ObjectId.isValid(filters.senderId)) {
      (query.$and as Record<string, unknown>[]).push({
        $or: [
          { senderId: new Types.ObjectId(filters.senderId) },
          { senderId: filters.senderId },
        ],
      });
    }
    if (filters.startDate || filters.endDate) {
      query.createdAt = {};
      if (filters.startDate) (query.createdAt as Record<string, Date>).$gte = filters.startDate;
      if (filters.endDate) (query.createdAt as Record<string, Date>).$lte = filters.endDate;
    }
    if (filters.search && filters.search.trim()) {
      (query.$and as Record<string, unknown>[]).push({
        'attachments.fileName': { $regex: filters.search.trim(), $options: 'i' },
      });
    }

    const [messages, total] = await Promise.all([
      this.messageModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'firstName lastName _id avatar username')
        .lean(),
      this.messageModel.countDocuments(query),
    ]);

    return {
      data: messages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  }

  // Get messages containing links/URLs
  async findLinkMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 20,
    filters: { senderId?: string; startDate?: Date; endDate?: Date; search?: string } = {}
  ) {
    const skip = (page - 1) * limit;

    const convId = new Types.ObjectId(conversationId);

    const query: Record<string, unknown> = {
      $and: [
        { $or: [{ conversationId: convId }, { conversationId }] },
        { isDeleted: { $ne: true } },
        { isRecalled: { $ne: true } },
        { content: { $regex: 'https?://', $options: 'i' } },
      ],
    };

    if (filters.senderId && Types.ObjectId.isValid(filters.senderId)) {
      (query.$and as Record<string, unknown>[]).push({
        $or: [
          { senderId: new Types.ObjectId(filters.senderId) },
          { senderId: filters.senderId },
        ],
      });
    }
    if (filters.startDate || filters.endDate) {
      const createdAt: Record<string, Date> = {};
      if (filters.startDate) createdAt.$gte = filters.startDate;
      if (filters.endDate) createdAt.$lte = filters.endDate;
      (query.$and as Record<string, unknown>[]).push({ createdAt });
    }
    if (filters.search && filters.search.trim()) {
      (query.$and as Record<string, unknown>[]).push({
        content: { $regex: filters.search.trim(), $options: 'i' },
      });
    }

    const [messages, total] = await Promise.all([
      this.messageModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'firstName lastName _id avatar username')
        .lean(),
      this.messageModel.countDocuments(query),
    ]);

    return {
      data: messages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  }

  // Search messages in a conversation with filters (backend-side filtering)
  async searchMessages(
    conversationId: string,
    searchQuery: string,
    filters: {
      senderId?: string;
      startDate?: Date;
      endDate?: Date;
    } = {},
    page: number = 1,
    limit: number = 20
  ) {
    const skip = (page - 1) * limit;

    const convId = new Types.ObjectId(conversationId);

    const query: Record<string, unknown> = {
      $or: [{ conversationId: convId }, { conversationId }],
      isDeleted: { $ne: true },
      isRecalled: { $ne: true },
      type: { $ne: MessageType.SYSTEM },
    };

    // Text search using regex (case-insensitive)
    if (searchQuery && searchQuery.trim()) {
      query.content = { $regex: searchQuery.trim(), $options: 'i' };
    }

    // Filter by sender
    if (filters.senderId && Types.ObjectId.isValid(filters.senderId)) {
      query.senderId = new Types.ObjectId(filters.senderId);
    }

    // Filter by date range
    if (filters.startDate || filters.endDate) {
      const dateFilter: Record<string, Date> = {};
      if (filters.startDate) {
        dateFilter.$gte = filters.startDate;
      }
      if (filters.endDate) {
        dateFilter.$lte = filters.endDate;
      }
      query.createdAt = dateFilter;
    }

    const [messages, total] = await Promise.all([
      this.messageModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('senderId', 'firstName lastName _id avatar username')
        .lean(),
      this.messageModel.countDocuments(query),
    ]);

    return {
      data: messages,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  }

  // Get recent messages for AI chat context
  async getRecentMessagesForContext(conversationId: string, limit: number = 15) {
    return await this.messageModel
      .find({
        conversationId,
        isDeleted: { $ne: true },
      })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('senderId', 'firstName lastName')
      .lean();
  }

  // Update message status to delivered when user connects
  async markAsDelivered(conversationId: string, userId: string) {
    const userObjectId = new Types.ObjectId(userId);

    await this.messageModel.updateMany(
      {
        conversationId: new Types.ObjectId(conversationId),
        senderId: { $ne: userObjectId },
        status: 'SENT',
        isDeleted: { $ne: true },
      },
      {
        $set: { status: 'DELIVERED' },
      }
    );
  }

  // Create system message (for notifications like theme change, etc.)
  async createMessage(data: {
    conversationId: string;
    senderId: string;
    type: string;
    content: string;
  }) {
    const messageData: any = {
      conversationId: new Types.ObjectId(data.conversationId),
      type: data.type,
      content: data.content,
    };

    if (data.senderId === 'system' || data.type === 'SYSTEM') {
      const conversation = await this.conversationModel.findById(data.conversationId);
      if (conversation && conversation.participants.length > 0) {
        messageData.senderId = conversation.participants[0].user;
      }
    } else {
      messageData.senderId = new Types.ObjectId(data.senderId);
    }

    const message = await this.messageModel.create(messageData);
    return message;
  }

  // Update a single message's status
  async updateMessageStatus(messageId: string, status: string) {
    return await this.messageModel.findByIdAndUpdate(
      messageId,
      { $set: { status } },
      { new: true }
    );
  }
}
