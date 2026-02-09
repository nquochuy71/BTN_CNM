import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';

export interface DeleteMediaDto {
  publicId: string;
  mediaType: 'IMAGE' | 'VIDEO';
}

@Injectable()
export class CloudinaryService implements OnModuleInit {
  constructor(private configService: ConfigService) {}

  onModuleInit() {
    cloudinary.config({
      cloud_name: this.configService.get<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.configService.get<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.get<string>('CLOUDINARY_API_SECRET'),
    });
  }

  async uploadFile(file: Express.Multer.File): Promise<{
    url: string;
    publicId: string;
    fileName: string;
    fileSize: number;
    mediaType: 'IMAGE' | 'VIDEO' | 'RAW';
  }> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: 'chat_attachments',
          resource_type: 'auto',
        },
        (err, result) => {
          if (err) {
            reject(err);
          } else if (!result) {
            reject(new Error('Upload failed: No result returned from Cloudinary'));
          } else {
            const mediaType =
              result.resource_type === 'image'
                ? 'IMAGE'
                : result.resource_type === 'video'
                  ? 'VIDEO'
                  : 'RAW';
            resolve({
              url: result.secure_url,
              publicId: result.public_id,
              fileName: file.originalname,
              fileSize: file.size,
              mediaType,
            });
          }
        }
      );

      uploadStream.end(file.buffer);
    });
  }

  /**
   * Upload a single media file to Cloudinary
   */
  async uploadMedia(
    fileBuffer: Buffer,
    filename: string,
    mediaType: 'IMAGE' | 'VIDEO' | 'RAW' = 'IMAGE'
  ): Promise<{ url: string; publicId: string }> {
    const resourceType = mediaType === 'VIDEO' ? 'video' : mediaType === 'RAW' ? 'raw' : 'image';

    // Get file extension
    const fileExtension = filename.includes('.')
      ? filename.substring(filename.lastIndexOf('.'))
      : '';
    // Generate a safe public_id with extension
    const safeFilename = `${Date.now()}_${Math.random().toString(36).substring(7)}${fileExtension}`;

    return new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            resource_type: resourceType,
            folder: 'chat_attachments',
            public_id: safeFilename,
            use_filename: false,
            unique_filename: false,
          },
          (error, result) => {
            if (error) {
              reject(error);
            } else if (result) {
              let url = result.secure_url;

              // For RAW files, just add fl_attachment to force download
              // File will be downloaded with the publicId name (which includes extension)
              if (mediaType === 'RAW') {
                url = url.replace('/upload/', '/upload/fl_attachment/');
              }

              resolve({
                url: url,
                publicId: result.public_id,
              });
            }
          }
        )
        .end(fileBuffer);
    });
  }

  /**
   * Upload multiple media files to Cloudinary
   */
  async uploadMultipleMedia(
    files: { buffer: Buffer; originalname: string; mimetype: string; size: number }[]
  ): Promise<
    {
      url: string;
      publicId: string;
      mediaType: 'IMAGE' | 'VIDEO' | 'RAW';
      fileName: string;
      fileSize: number;
    }[]
  > {
    const uploadPromises = files.map(async (file) => {
      let mediaType: 'IMAGE' | 'VIDEO' | 'RAW' = 'IMAGE';

      if (file.mimetype.startsWith('video/')) {
        mediaType = 'VIDEO';
      } else if (
        file.mimetype.startsWith('application/') ||
        file.mimetype.startsWith('text/') ||
        file.mimetype.includes('pdf') ||
        file.mimetype.includes('document') ||
        file.mimetype.includes('sheet') ||
        file.mimetype.includes('presentation') ||
        file.originalname.match(/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|zip|rar)$/i)
      ) {
        mediaType = 'RAW';
      }

      // Decode fileName properly - originalname is already UTF-8 from multer
      const fileName = decodeURIComponent(file.originalname);

      const result = await this.uploadMedia(file.buffer, fileName, mediaType);
      return {
        ...result,
        mediaType,
        fileName: fileName,
        fileSize: file.size,
      };
    });

    return Promise.all(uploadPromises);
  }

  /**
   * Delete a single media file from Cloudinary
   */
  async deleteMedia(publicId: string, mediaType: 'IMAGE' | 'VIDEO' = 'IMAGE'): Promise<boolean> {
    try {
      const resourceType = mediaType === 'VIDEO' ? 'video' : 'image';
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
      });
      return result.result === 'ok';
    } catch (error) {
      console.error(`Failed to delete media ${publicId}:`, error);
      return false;
    }
  }

  /**
   * Delete multiple media files from Cloudinary
   * Uses parallel processing for better performance
   */
  async deleteMultipleMedia(
    mediaItems: DeleteMediaDto[]
  ): Promise<{ publicId: string; success: boolean }[]> {
    const deletePromises = mediaItems.map(async (item) => {
      const success = await this.deleteMedia(item.publicId, item.mediaType);
      return { publicId: item.publicId, success };
    });

    return Promise.all(deletePromises);
  }

  /**
   * Delete all media by public IDs (for cleanup operations)
   */
  async bulkDelete(publicIds: string[], resourceType: 'image' | 'video' = 'image'): Promise<any> {
    try {
      const result = await cloudinary.api.delete_resources(publicIds, {
        resource_type: resourceType,
      });
      return result;
    } catch (error) {
      console.error('Bulk delete failed:', error);
      throw error;
    }
  }
}
