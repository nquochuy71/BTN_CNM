import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

export enum NotificationType {
  // Post notifications
  POST_COMMENTED = 'POST_COMMENTED',
  POST_REACTED = 'POST_REACTED',
  POST_SHARED = 'POST_SHARED',
  // Comment notifications
  COMMENT_REPLIED = 'COMMENT_REPLIED',
  COMMENT_REACTED = 'COMMENT_REACTED',
  // Relationship notifications
  FRIEND_REQUEST = 'FRIEND_REQUEST',
  FRIEND_ACCEPTED = 'FRIEND_ACCEPTED',
  // Group notifications
  GROUP_INVITATION = 'GROUP_INVITATION',
  GROUP_REQUEST_APPROVED = 'GROUP_REQUEST_APPROVED',
  GROUP_REQUEST_REJECTED = 'GROUP_REQUEST_REJECTED',
  GROUP_ROLE_CHANGED = 'GROUP_ROLE_CHANGED',
  GROUP_OWNERSHIP_TRANSFERRED = 'GROUP_OWNERSHIP_TRANSFERRED',
  // Tag
  TAG_IN_POST = 'TAG_IN_POST',
  // System
  SYSTEM = 'SYSTEM',
}

export enum NotificationStatus {
  UNREAD = 'UNREAD',
  READ = 'READ',
}

@Schema({ timestamps: true })
export class Notification {
  _id: Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true, index: true })
  recipientId: Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null })
  senderId: Types.ObjectId | null;

  @Prop({ enum: NotificationType, required: true })
  type: NotificationType;

  @Prop({ enum: NotificationStatus, default: NotificationStatus.UNREAD })
  status: NotificationStatus;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  message: string;

  // Optional references
  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null })
  postId: Types.ObjectId | null;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null })
  commentId: Types.ObjectId | null;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', default: null })
  groupId: Types.ObjectId | null;

  // For GROUP_INVITATION actions
  @Prop({ type: String, enum: ['PENDING', 'ACCEPTED', 'REJECTED'], default: null })
  actionStatus: string | null;

  @Prop({ type: mongoose.Schema.Types.Mixed, default: null })
  metadata: Record<string, any> | null;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  createdAt: Date;

  @Prop()
  updatedAt: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Compound index for efficient query: "get unread notifications for user, sorted by newest"
NotificationSchema.index({ recipientId: 1, status: 1, createdAt: -1 });
NotificationSchema.index({ recipientId: 1, isActive: 1, createdAt: -1 });
