import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReactionService } from './reaction.service';
import { ReactionController } from './reaction.controller';
import { ReactionGateway } from './reaction.gateway';
import { Reaction, ReactionSchema } from './entities/reaction.entity';
import { Post, PostSchema } from '../post/entities/post.entity';
import { Comment, CommentSchema } from '../comment/entities/comment.entity';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Reaction.name, schema: ReactionSchema },
      { name: Post.name, schema: PostSchema },
      { name: Comment.name, schema: CommentSchema },
    ]),
    NotificationModule,
  ],
  controllers: [ReactionController],
  providers: [ReactionService, ReactionGateway],
  exports: [ReactionService],
})
export class ReactionModule {}
