import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { MediaUploadService } from './media-upload.service';

const MEDIA_UPLOAD_MAX_FILE_SIZE = 50 * 1024 * 1024;
const MEDIA_UPLOAD_MAX_FILES = 10;
const mediaUploadMulterOptions = {
  storage: memoryStorage(),
  limits: {
    fileSize: MEDIA_UPLOAD_MAX_FILE_SIZE,
    files: MEDIA_UPLOAD_MAX_FILES,
  },
};

@Controller('media')
export class MediaUploadController {
  constructor(private readonly mediaUploadService: MediaUploadService) {}

  @Post('/upload')
  @UseInterceptors(FileInterceptor('file', mediaUploadMulterOptions))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('purpose') bodyPurpose?: string,
    @Query('purpose') queryPurpose?: string
  ) {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    const purpose = this.mediaUploadService.parsePurpose(bodyPurpose || queryPurpose);
    return this.mediaUploadService.uploadFile(file, purpose);
  }

  @Post('/upload-multiple')
  @UseInterceptors(FilesInterceptor('files', MEDIA_UPLOAD_MAX_FILES, mediaUploadMulterOptions))
  async uploadMultiple(
    @UploadedFiles() files: Express.Multer.File[],
    @Body('purpose') bodyPurpose?: string,
    @Query('purpose') queryPurpose?: string
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    const purpose = this.mediaUploadService.parsePurpose(bodyPurpose || queryPurpose);
    return this.mediaUploadService.uploadMultiple(files, purpose);
  }
}