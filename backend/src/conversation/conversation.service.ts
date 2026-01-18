import { Injectable } from '@nestjs/common';
import { CreateConversationDto } from './dto/create-conversation.dto';
import {
  UpdateConversationDto,
  UpdateNicknameDto,
  UpdateQuickReactionDto,
  MuteConversationDto,
} from './dto/update-conversation.dto';
import { Model, Types } from 'mongoose';
import { Conversation, ConversationDocument } from 'src/conversation/entities/conversation.entity';
import { InjectModel } from '@nestjs/mongoose';
import { Message } from 'src/chat/entities/message.entity';

@Injectable()
export class ConversationService {
  constructor(
    @InjectModel(Conversation.name) private readonly conversationModel: Model<ConversationDocument>,
    @InjectModel(Message.name) private readonly messageModel: Model<Message>
  ) {}

  async create(createConversationDto: CreateConversationDto) {
    const converstation = await this.conversationModel.create(createConversationDto);
    return await converstation.save();
  }

  async findAll() {
    return await this.conversationModel.find().exec();
  }

  async findConversationByUserId(userId: string) {
    const conversations = await this.conversationModel
      .find({
        'participants.user': userId,
      })
      .populate('participants.user', 'firstName lastName username avatar status lastActive')
      .populate('lastMessage', 'content type createdAt senderId')
      .exec();

    // Calculate unread count for each conversation
    const result = await Promise.all(
      conversations.map(async (conv) => {
        const participant = conv.participants.find(
          (p) => (p.user as any)._id.toString() === userId
        );
        const lastReadAt = participant?.lastReadAt || new Date(0);

        const unreadCount = await this.messageModel.countDocuments({
          conversationId: conv._id.toString(),
          createdAt: { $gt: lastReadAt },
          senderId: { $ne: new Types.ObjectId(userId) },
        });

        return {
          ...conv.toObject(),
          unreadCount,
        };
      })
    );

    return result;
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
        { _id: conversationId, 'participants.user': userId },
        { $set: { 'participants.$.lastReadAt': new Date() } }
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
}
