import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
} from '@nestjs/common';
import { CloudinaryService, DeleteMediaDto } from './cloudinary.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';

class DeleteMediaRequestDto {
  media: DeleteMediaDto[];
}

@Controller('cloudinary')
export class CloudinaryController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  /**
   * Upload single file to Cloudinary
   */
  @Post('upload')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new Error('No file provided');
    }
    return this.cloudinaryService.uploadFile(file);
  }

  /**
   * Upload multiple files to Cloudinary
   */
  @Post('upload-multiple')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FilesInterceptor('files', 10)) // max 10 files
  async uploadMultiple(@UploadedFiles() files: Express.Multer.File[]) {
    if (!files || files.length === 0) {
      throw new Error('No files provided');
    }
    const results = await Promise.all(files.map((file) => this.cloudinaryService.uploadFile(file)));
    return results;
  }

  /**
   * Delete multiple media files from Cloudinary
   * Protected route - requires authentication
   */
  @Post('delete')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteMedia(@Body() body: DeleteMediaRequestDto) {
    if (!body.media || body.media.length === 0) {
      return { success: true, results: [] };
    }

    const results = await this.cloudinaryService.deleteMultipleMedia(body.media);

    const allSuccess = results.every((r) => r.success);
    const failedCount = results.filter((r) => !r.success).length;

    return {
      success: allSuccess,
      message: allSuccess
        ? `Successfully deleted ${results.length} media files`
        : `Deleted ${results.length - failedCount} files, ${failedCount} failed`,
      results,
    };
  }
}
