import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MediaUploadController } from './media-upload.controller';
import { MediaUploadService } from './media-upload.service';

@Module({
  imports: [ConfigModule],
  controllers: [MediaUploadController],
  providers: [MediaUploadService],
  exports: [MediaUploadService],
})
export class MediaUploadModule {}