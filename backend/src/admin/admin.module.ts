import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminGuard } from './guards/admin.guard';
import { Account, AccountSchema } from '../account/entities/account.entity';
import { Post, PostSchema } from '../post/entities/post.entity';
import { Comment, CommentSchema } from '../comment/entities/comment.entity';
import { Story, StorySchema } from '../story/entities/story.entity';
import { ReportModule } from '../report/report.module';
import { AdminLogModule } from '../admin-log/admin-log.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Account.name, schema: AccountSchema },
      { name: Post.name, schema: PostSchema },
      { name: Comment.name, schema: CommentSchema },
      { name: Story.name, schema: StorySchema },
    ]),
    ReportModule,
    AdminLogModule,
    NotificationModule,
  ],
  controllers: [AdminController],
  providers: [AdminService, AdminGuard],
  exports: [AdminService],
})
export class AdminModule {}
