import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CallGateway } from './call.gateway';
import { Message, MessageSchema } from '../chat/entities/message.entity';
import { Conversation, ConversationSchema } from '../conversation/entities/conversation.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Message.name, schema: MessageSchema },
      { name: Conversation.name, schema: ConversationSchema },
    ]),
  ],
  providers: [CallGateway],
  exports: [CallGateway],
})
export class CallModule {}
