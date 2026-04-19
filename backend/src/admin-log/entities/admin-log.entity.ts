import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';

export type AdminLogDocument = HydratedDocument<AdminLog>;

export enum AdminAction {
  WARN_USER = 'WARN_USER',
  BLOCK_USER = 'BLOCK_USER',
  UNBLOCK_USER = 'UNBLOCK_USER',
  DELETE_USER = 'DELETE_USER',
  RESTRICT_USER = 'RESTRICT_USER',
  HIDE_POST = 'HIDE_POST',
  RESTORE_POST = 'RESTORE_POST',
  DELETE_POST = 'DELETE_POST',
  TOGGLE_POST_INTERACTIONS = 'TOGGLE_POST_INTERACTIONS',
  DELETE_COMMENT = 'DELETE_COMMENT',
  RESOLVE_REPORT = 'RESOLVE_REPORT',
  REJECT_REPORT = 'REJECT_REPORT',
  ESCALATE_REPORT = 'ESCALATE_REPORT',
  UPDATE_SETTINGS = 'UPDATE_SETTINGS',
}

export enum AdminLogTargetType {
  USER = 'USER',
  POST = 'POST',
  COMMENT = 'COMMENT',
  REPORT = 'REPORT',
  SYSTEM = 'SYSTEM',
}

@Schema({ timestamps: true })
export class AdminLog {
  _id: Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true })
  adminId: Types.ObjectId;

  @Prop({ enum: AdminAction, required: true })
  action: AdminAction;

  @Prop({ enum: AdminLogTargetType, required: true })
  targetType: AdminLogTargetType;

  @Prop({ type: mongoose.Schema.Types.ObjectId, default: null })
  targetId: Types.ObjectId | null;

  @Prop({ required: true })
  reason: string;

  @Prop({ type: Object, default: {} })
  details: Record<string, any>;

  @Prop()
  ipAddress: string;

  @Prop()
  createdAt: Date;

  @Prop()
  updatedAt: Date;
}

export const AdminLogSchema = SchemaFactory.createForClass(AdminLog);
