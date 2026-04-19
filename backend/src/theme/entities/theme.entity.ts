import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ThemeDocument = Theme & Document;

@Schema({ timestamps: true })
export class Theme {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  icon: string;

  @Prop({ required: true })
  background: string;

  @Prop({ default: false })
  isGlobal: boolean;

  @Prop({ type: Types.ObjectId, ref: 'Account', default: null })
  creator: Types.ObjectId;
}

export const ThemeSchema = SchemaFactory.createForClass(Theme);
