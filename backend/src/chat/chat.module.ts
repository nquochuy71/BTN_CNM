import { Module, forwardRef } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';


import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ConversationReadStatus,
  ConversationReadStatusSchema,
} from './entities/conversation-read-status.entity';
import { Conversation, ConversationSchema } from '../conversation/entities/conversation.entity';
import { Message, MessageSchema } from './entities/message.entity';
import { Account, AccountSchema } from '../account/entities/account.entity';
import { AuthModule } from '../auth/auth.module';
import { ConversationModule } from '../conversation/conversation.module';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
import { RelationshipModule } from '../relationship/relationship.module';
import { CommentModule } from '../comment/comment.module';
import { ReactionModule } from '../reaction/reaction.module';
import { HttpModule } from '@nestjs/axios';
import { ChatGateway } from './chat.gateway';
import { MediaUploadModule } from '../media-upload/media-upload.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Conversation.name, schema: ConversationSchema },
      { name: Message.name, schema: MessageSchema },
      { name: Account.name, schema: AccountSchema },
      { name: ConversationReadStatus.name, schema: ConversationReadStatusSchema },
    ]),
    AuthModule,
    ConversationModule,
    CloudinaryModule,
    RelationshipModule,
    CommentModule,
    ReactionModule,
    HttpModule,
    MediaUploadModule,
    forwardRef(() => AiModule),
  ],

  controllers: [ChatController],
  providers: [ChatGateway, ChatService],
  exports: [ChatGateway, ChatService],
})

export class ChatModule {}
