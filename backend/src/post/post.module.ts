import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { PostService } from './post.service';
import { PostController } from './post.controller';
import { Post, PostSchema } from './entities/post.entity';
import { HashtagModule } from '../hashtag/hashtag.module';
import { MediaUploadModule } from '../media-upload/media-upload.module';
import { ReactionModule } from '../reaction/reaction.module';
import { Reaction, ReactionSchema } from '../reaction/entities/reaction.entity';
import { ConfigModule } from '@nestjs/config';
import { RelationshipModule } from '../relationship/relationship.module';
import { Account, AccountSchema } from '../account/entities/account.entity';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Post.name, schema: PostSchema },
      { name: Reaction.name, schema: ReactionSchema },
      { name: Account.name, schema: AccountSchema },
    ]),
    HashtagModule,
    MediaUploadModule,
    ReactionModule,
    ConfigModule,
    RelationshipModule,
    NotificationModule,
  ],
  controllers: [PostController],
  providers: [PostService],
  exports: [PostService],
})
export class PostModule {}
