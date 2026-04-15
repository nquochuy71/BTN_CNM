import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument } from 'mongoose';
import { Account } from '../../account/entities/account.entity';
export type ConversationDocument = HydratedDocument<Conversation>;

@Schema({ timestamps: true })
export class Conversation {
  _id: mongoose.Schema.Types.ObjectId;

  @Prop({ enum: ['GROUP', 'DIRECT', 'CHATBOT', 'ALONE'], required: true })
  type: string; // 'GROUP' | 'DIRECT' | 'CHATBOT' | 'ALONE'

  @Prop({ default: false })
  isBlocked: boolean;

  @Prop()
  nickname?: string; // Biệt danh trong cuộc trò chuyện nhóm

  @Prop({ type: String, default: '👍' })
  quickReaction?: string;

  @Prop({ type: String })
  theme?: string;

  // UnreadCount cho từng user: Map<userId, count>
  @Prop({ type: Map, of: Number, default: {} })
  unreadCount: Map<string, number>;

  @Prop({ type: String })
  avatar?: string; // Dành cho nhóm

  @Prop({
    type: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: Account.name },
        joinedAt: Date,
        isAdmin: Boolean,
        fullName: String,
        avatar: String,
        nickname: String,
        kickedAt: Date, // Thời điểm thành viên bị kick (null nếu chưa bị kick)
        leftAt: Date, // Thời điểm thành viên tự rời nhóm (null nếu chưa rời)
        lastReadAt: Date, // Thời điểm đọc tin nhắn cuối cùng
        isMuted: Boolean, // Tắt thông báo cho participant này
        isPinned: Boolean, // Ghim hội thoại cho user này
        pinnedAt: Date, // Thời điểm ghim
        deletedAt: Date, // Thời điểm user xóa hội thoại (soft delete)
        isDeleteHistory: Date, // Thời điểm user xóa lịch sử trò chuyện (messages trước thời điểm này sẽ bị ẩn)
      },
    ],
  })
  participants: [
    {
      user: mongoose.Schema.Types.ObjectId;
      nickname?: string;
      joinedAt: Date;
      isAdmin: boolean;
      kickedAt?: Date; // Thời điểm thành viên bị kick
      leftAt?: Date; // Thời điểm thành viên tự rời nhóm
      lastReadAt?: Date; // Thời điểm đọc tin nhắn cuối cùng
      isMuted?: boolean; // Tắt thông báo
      isPinned?: boolean; // Ghim hội thoại
      pinnedAt?: Date; // Thời điểm ghim
      deletedAt?: Date; // Thời điểm xóa hội thoại
      isDeleteHistory?: Date; // Thời điểm xóa lịch sử trò chuyện
    },
  ];

  @Prop()
  expireBlockAt?: Date;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: Account.name })
  creator?: mongoose.Schema.Types.ObjectId; // Người tạo nhóm (admin đầu tiên)

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Message' })
  lastMessage?: mongoose.Schema.Types.ObjectId; // Tin nhắn cuối cùng

  @Prop({ type: Date })
  lastMessageAt?: Date; // Thời gian tin nhắn cuối cùng

  @Prop({ type: Boolean, default: false })
  isActive: boolean; // Trạng thái hoạt động của cuộc trò chuyện

  @Prop()
  createdAt: Date;

  @Prop()
  updatedAt: Array<Date>;

  @Prop({ default: false })
  isDeleted: boolean;

  @Prop()
  deletedAt: Date;

  // Group settings
  @Prop({
    type: {
      allowMembersToAdd: { type: Boolean, default: true }, // Cho phép thành viên thêm người mới
      onlyAdminCanChat: { type: Boolean, default: false }, // Chỉ admin mới được nhắn tin
      requireApproval: { type: Boolean, default: false }, // Yêu cầu duyệt trước khi tham gia nhóm
      allowMembersToChangeName: { type: Boolean, default: true }, // Cho phép thành viên thay đổi tên & ảnh nhóm
      allowMembersToPin: { type: Boolean, default: true }, // Cho phép ghim tin nhắn, ghi chú, bình chọn
      allowMembersToCreateNote: { type: Boolean, default: true }, // Cho phép tạo mới ghi chú, nhắc hẹn
      allowMembersToCreatePoll: { type: Boolean, default: true }, // Cho phép tạo mới bình chọn
      markAdminMessages: { type: Boolean, default: false }, // Đánh dấu tin nhắn từ trưởng/phó nhóm
      allowNewMembersToReadHistory: { type: Boolean, default: true }, // Cho phép thành viên mới đọc tin nhắn gần nhất
    },
    default: {
      allowMembersToAdd: true,
      onlyAdminCanChat: false,
      requireApproval: false,
      allowMembersToChangeName: true,
      allowMembersToPin: true,
      allowMembersToCreateNote: true,
      allowMembersToCreatePoll: true,
      markAdminMessages: false,
      allowNewMembersToReadHistory: true,
    },
  })
  settings: {
    allowMembersToAdd: boolean;
    onlyAdminCanChat: boolean;
    requireApproval: boolean;
    allowMembersToChangeName: boolean;
    allowMembersToPin: boolean;
    allowMembersToCreateNote: boolean;
    allowMembersToCreatePoll: boolean;
    markAdminMessages: boolean;
    allowNewMembersToReadHistory: boolean;
  };

  // Danh sách yêu cầu tham gia nhóm (chờ duyệt)
  @Prop({
    type: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: Account.name },
        description: String,
        requestedAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  })
  joinRequests: [
    {
      user: mongoose.Schema.Types.ObjectId;
      description?: string;
      requestedAt: Date;
    },
  ];

  // Danh sách user đã tắt thông báo cho conversation này
  @Prop({ type: [{ type: mongoose.Schema.Types.ObjectId, ref: Account.name }], default: [] })
  mutedBy: mongoose.Schema.Types.ObjectId[];

  // Pinned message (only 1 allowed at a time)
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Message' })
  pinnedMessage?: mongoose.Schema.Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: Account.name })
  pinnedBy?: mongoose.Schema.Types.ObjectId;

  @Prop({ type: Date })
  pinnedAt?: Date;
}

export const ConversationSchema = SchemaFactory.createForClass(Conversation);

// Indexes cho tối ưu truy vấn
ConversationSchema.index({ 'participants.user': 1 }); // Tìm conversations theo user
ConversationSchema.index({ type: 1 }); // Lọc theo loại conversation
ConversationSchema.index({ lastMessageAt: -1 }); // Sắp xếp theo tin nhắn mới nhất
ConversationSchema.index({ creator: 1, type: 1 }); // Tìm conversations do user tạo theo loại
ConversationSchema.index({ 'participants.user': 1, type: 1 }); // Tìm conversations theo user + loại (ALONE, CHATBOT)
