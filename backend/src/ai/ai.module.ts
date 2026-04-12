import { Module, forwardRef } from '@nestjs/common';

import { AiService } from './ai.service';
import { AiConsumer } from './ai.consumer';
import { HttpModule } from '@nestjs/axios';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ChatModule } from '../chat/chat.module';
import { MongooseModule } from '@nestjs/mongoose';
import { Message, MessageSchema } from '../chat/entities/message.entity';
import { Conversation, ConversationSchema } from '../conversation/entities/conversation.entity';
import { Account, AccountSchema } from '../account/entities/account.entity';

@Module({
  imports: [
    HttpModule,
    forwardRef(() => ChatModule),

    MongooseModule.forFeature([
      { name: Message.name, schema: MessageSchema },
      { name: Conversation.name, schema: ConversationSchema },
      { name: Account.name, schema: AccountSchema },
    ]),
    ClientsModule.registerAsync([
      {
        name: 'AI_SERVICE',
        imports: [ConfigModule],
        useFactory: (configService: ConfigService) => ({
          transport: Transport.RMQ,
          options: {
            urls: [configService.get<string>('RABBITMQ_URL') || 'amqp://localhost:5672'],
            queue: 'ai_tasks',
            queueOptions: {
              durable: false,
            },
          },
        }),
        inject: [ConfigService],
      },

    ]),
  ],
  controllers: [AiConsumer],
  providers: [AiService],
  exports: [AiService, ClientsModule],

})
export class AiModule {}
