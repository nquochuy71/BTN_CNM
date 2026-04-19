import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import mongoose, { HydratedDocument, Types } from 'mongoose';

export type ReportDocument = HydratedDocument<Report>;

export enum ReportCategory {
  SPAM = 'SPAM',
  HARASSMENT = 'HARASSMENT',
  HATE_SPEECH = 'HATE_SPEECH',
  VIOLENCE = 'VIOLENCE',
  NUDITY = 'NUDITY',
  FALSE_INFO = 'FALSE_INFO',
  SCAM = 'SCAM',
  COPYRIGHT = 'COPYRIGHT',
  IMPERSONATION = 'IMPERSONATION',
  OTHER = 'OTHER',
}

export enum ReportTargetType {
  POST = 'POST',
  COMMENT = 'COMMENT',
  USER = 'USER',
  STORY = 'STORY',
}

export enum ReportStatus {
  PENDING = 'PENDING',
  REVIEWING = 'REVIEWING',
  RESOLVED = 'RESOLVED',
  REJECTED = 'REJECTED',
  ESCALATED = 'ESCALATED',
}

export enum ReportPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum ReportResolutionAction {
  WARN = 'WARN',
  HIDE_CONTENT = 'HIDE_CONTENT',
  DELETE_CONTENT = 'DELETE_CONTENT',
  BLOCK_USER = 'BLOCK_USER',
  DELETE_USER = 'DELETE_USER',
  DISMISS = 'DISMISS',
}

@Schema({ timestamps: true })
export class Report {
  _id: Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true })
  reporterId: Types.ObjectId;

  @Prop({ enum: ReportTargetType, required: true })
  targetType: ReportTargetType;

  @Prop({ type: mongoose.Schema.Types.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account' })
  targetOwnerId: Types.ObjectId;

  @Prop({ enum: ReportCategory, required: true })
  category: ReportCategory;

  @Prop({ required: true })
  reason: string;

  @Prop({ type: [String], default: [] })
  evidence: string[];

  @Prop({ enum: ReportStatus, default: ReportStatus.PENDING })
  status: ReportStatus;

  @Prop({ enum: ReportPriority, default: ReportPriority.LOW })
  priority: ReportPriority;

  @Prop({
    type: {
      action: { type: String, enum: Object.values(ReportResolutionAction) },
      note: String,
      adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
      resolvedAt: Date,
    },
    default: null,
  })
  resolution: {
    action: ReportResolutionAction;
    note: string;
    adminId: Types.ObjectId;
    resolvedAt: Date;
  } | null;

  @Prop({ type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null })
  assignedAdminId: Types.ObjectId | null;

  @Prop()
  createdAt: Date;

  @Prop()
  updatedAt: Date;
}

export const ReportSchema = SchemaFactory.createForClass(Report);
