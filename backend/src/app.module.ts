import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AccountModule } from './account/account.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
// import { JwtStrategy } from 'src/auth/jwt.strategy';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { RelationshipModule } from './relationship/relationship.module';
import { ConversationModule } from './conversation/conversation.module';
import { ChatModule } from './chat/chat.module';
import { PostModule } from './post/post.module';
import { CloudinaryModule } from './cloudinary/cloudinary.module';
import { CommentModule } from './comment/comment.module';
import { ReactionModule } from './reaction/reaction.module';
import { HashtagModule } from './hashtag/hashtag.module';
import { CallModule } from './call/call.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { StoryModule } from './story/story.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { JwtStrategy } from './auth/jwt.strategy';
import { LocalStrategy } from './auth/passport/local.strategy';
import { GoogleStrategy } from './auth/passport/google.strategy';
import { MediaUploadModule } from './media-upload/media-upload.module';
import { AiModule } from './ai/ai.module';
import { AdminModule } from './admin/admin.module';
import { ReportModule } from './report/report.module';
import { AdminLogModule } from './admin-log/admin-log.module';
import { SetupModule } from './setup/setup.module';
import { ThemeModule } from './theme/theme.module';
import { NotificationModule } from './notification/notification.module';

const mongooseAutoPopulate = require('mongoose-autopopulate');
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('MONGODB_URI'),
        connectionFactory: (connection: Connection) => {
          connection.plugin(mongooseAutoPopulate);
          return connection;
        },
      }),
      inject: [ConfigService],
    }),
    AccountModule,
    AuthModule,
    RelationshipModule,
    ConversationModule,
    ChatModule,
    MediaUploadModule,
    PostModule,
    CloudinaryModule,
    CommentModule,
    ReactionModule,
    HashtagModule,
    CallModule,
    StoryModule,
    RedisModule,
    AiModule,
    AdminModule,
    ReportModule,
    AdminLogModule,
    SetupModule,
    ThemeModule,
    NotificationModule,
  ],

  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    JwtStrategy,
    LocalStrategy,
    GoogleStrategy,
  ],
})
export class AppModule {}
