import { Module } from '@nestjs/common';
import { RelationshipService } from './relationship.service';
import { RelationshipController } from './relationship.controller';
import { MongooseModule } from '@nestjs/mongoose';
import { Relationship, RelationshipSchema } from '../relationship/entities/relationship.entity';
import { Account, AccountSchema } from '../account/entities/account.entity';
import { Conversation, ConversationSchema } from '../conversation/entities/conversation.entity';
import { RelationshipGateway } from '../relationship/relationship.gateway';
import { AccountModule } from '../account/account.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Relationship.name, schema: RelationshipSchema },
      { name: Account.name, schema: AccountSchema },
      { name: Conversation.name, schema: ConversationSchema },
    ]),
    AccountModule,
    NotificationModule,
  ],
  controllers: [RelationshipController],
  providers: [RelationshipGateway, RelationshipService],
  exports: [RelationshipService],
})
export class RelationshipModule {}
