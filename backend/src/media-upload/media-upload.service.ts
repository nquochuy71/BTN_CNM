import { DeleteObjectCommand, PutObjectCommand, S3Client, S3ClientConfig } from '@aws-sdk/client-s3';
import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { extname } from 'path';

export type MediaUploadPurpose = 'chat' | 'avatar' | 'background' | 'post';
export type MediaUploadMediaType = 'IMAGE' | 'VIDEO' | 'RAW';

export interface MediaUploadResult {
  url: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  mediaType: MediaUploadMediaType;
  purpose: MediaUploadPurpose;
}

export interface DeleteMediaDto {
  publicId: string;
  mediaType?: MediaUploadMediaType;
}

interface PurposeUploadPolicy {
  allowVideo: boolean;
  allowRaw: boolean;
  maxFileSize: number;
  maxFiles: number;
  defaultPrefix: string;
}

const MEDIA_UPLOAD_PURPOSES: MediaUploadPurpose[] = ['chat', 'avatar', 'background', 'post'];

const PURPOSE_UPLOAD_POLICY: Record<MediaUploadPurpose, PurposeUploadPolicy> = {
  chat: {
    allowVideo: true,
    allowRaw: true,
    maxFileSize: 50 * 1024 * 1024,
    maxFiles: 10,
    defaultPrefix: 'chat_attachments',
  },
  avatar: {
    allowVideo: false,
    allowRaw: false,
    maxFileSize: 50 * 1024 * 1024,
    maxFiles: 1,
    defaultPrefix: 'avatars',
  },
  background: {
    allowVideo: false,
    allowRaw: false,
    maxFileSize: 50 * 1024 * 1024,
    maxFiles: 1,
    defaultPrefix: 'profile_backgrounds',
  },
  post: {
    allowVideo: true,
    allowRaw: true,
    maxFileSize: 50 * 1024 * 1024,
    maxFiles: 10,
    defaultPrefix: 'post_attachments',
  },
};

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/ogg',
  'video/3gpp',
]);

const MIME_EXTENSION_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-matroska': '.mkv',
  'video/ogg': '.ogv',
  'video/3gpp': '.3gp',
};

@Injectable()
export class MediaUploadService {
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly region: string;
  private readonly publicBaseUrl?: string;
  private readonly endpoint?: string;
  private readonly prefixByPurpose: Record<MediaUploadPurpose, string>;

  constructor(private readonly configService: ConfigService) {
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY');

    this.bucketName =
      this.configService.get<string>('AWS_S3_BUCKET_NAME') ||
      this.configService.get<string>('BUCKET_NAME') ||
      '';

    this.region =
      this.configService.get<string>('AWS_REGION') ||
      this.configService.get<string>('AWS_S3_REGION') ||
      'ap-southeast-1';

    this.publicBaseUrl = this.normalizeBaseUrl(
      this.configService.get<string>('AWS_S3_PUBLIC_BASE_URL')
    );

    this.endpoint = this.normalizeBaseUrl(this.configService.get<string>('AWS_S3_ENDPOINT'));

    const s3Config: S3ClientConfig = {
      region: this.region,
    };

    if (accessKeyId && secretAccessKey) {
      s3Config.credentials = {
        accessKeyId,
        secretAccessKey,
      };
    }

    if (this.endpoint) {
      s3Config.endpoint = this.endpoint;
    }

    if (this.configService.get<string>('AWS_S3_FORCE_PATH_STYLE') === 'true') {
      s3Config.forcePathStyle = true;
    }

    // Recommended for better stability with various S3 environments and avoiding signature issues
    (s3Config as any).requestChecksumCalculation = 'WHEN_REQUIRED';
    (s3Config as any).responseChecksumValidation = 'WHEN_REQUIRED';

    this.s3Client = new S3Client(s3Config);

    this.prefixByPurpose = {
      chat: this.resolvePurposePrefix(
        'AWS_S3_CHAT_PREFIX',
        PURPOSE_UPLOAD_POLICY.chat.defaultPrefix
      ),
      avatar: this.resolvePurposePrefix(
        'AWS_S3_AVATAR_PREFIX',
        PURPOSE_UPLOAD_POLICY.avatar.defaultPrefix
      ),
      background: this.resolvePurposePrefix(
        'AWS_S3_BACKGROUND_PREFIX',
        PURPOSE_UPLOAD_POLICY.background.defaultPrefix
      ),
      post: this.resolvePurposePrefix(
        'AWS_S3_POST_PREFIX',
        PURPOSE_UPLOAD_POLICY.post.defaultPrefix
      ),
    };
  }

  parsePurpose(purpose?: string): MediaUploadPurpose {
    const normalized = (purpose || '').trim().toLowerCase();
    if (!this.isMediaUploadPurpose(normalized)) {
      throw new BadRequestException(
        `Invalid purpose. Valid values are: ${MEDIA_UPLOAD_PURPOSES.join(', ')}`
      );
    }

    return normalized;
  }

  async uploadFile(
    file: Express.Multer.File,
    purpose: MediaUploadPurpose
  ): Promise<MediaUploadResult> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }

    if (!file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('File buffer is empty');
    }

    this.ensureS3Config();

    const policy = PURPOSE_UPLOAD_POLICY[purpose];
    if (!policy) {
      throw new BadRequestException('Unsupported upload purpose');
    }

    if (file.size > policy.maxFileSize) {
      throw new BadRequestException(
        `File too large for purpose "${purpose}". Max size is ${Math.floor(
          policy.maxFileSize / (1024 * 1024)
        )}MB.`
      );
    }

    const mediaType = this.detectMediaType(file.mimetype, policy.allowVideo, policy.allowRaw);
    if (!mediaType) {
      throw new BadRequestException(
        `Unsupported file type "${file.mimetype}" for purpose "${purpose}".`
      );
    }

    const objectKey = this.buildObjectKey(file, purpose, mediaType);

    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.bucketName,
          Key: objectKey,
          Body: file.buffer,
          ContentType: file.mimetype,
          ContentLength: file.size,
        })
      );
    } catch (error: any) {
      console.error('S3 upload failed:', {
        message: error.message,
        code: error.Code || error.$metadata?.httpStatusCode,
        bucket: this.bucketName,
        key: objectKey,
        region: this.region,
        stack: error.stack,
      });
      throw new InternalServerErrorException(`Failed to upload file to S3: ${error.message}`);
    }

    return {
      url: this.buildPublicUrl(objectKey),
      publicId: objectKey,
      fileName: file.originalname,
      fileSize: file.size,
      mediaType,
      purpose,
    };
  }

  async uploadMultiple(
    files: Express.Multer.File[],
    purpose: MediaUploadPurpose
  ): Promise<MediaUploadResult[]> {
    if (!files || files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    const policy = PURPOSE_UPLOAD_POLICY[purpose];
    if (!policy) {
      throw new BadRequestException('Unsupported upload purpose');
    }

    if (files.length > policy.maxFiles) {
      throw new BadRequestException(
        `Too many files for purpose "${purpose}". Max files is ${policy.maxFiles}.`
      );
    }

    return Promise.all(files.map((file) => this.uploadFile(file, purpose)));
  }

  async deleteMedia(publicId: string): Promise<boolean> {
    if (!publicId) {
      return true;
    }

    this.ensureS3Config();

    try {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: this.resolveObjectKey(publicId),
        })
      );
      return true;
    } catch (error) {
      console.error(`Failed to delete S3 object ${publicId}:`, error);
      return false;
    }
  }

  async deleteMultipleMedia(
    mediaItems: DeleteMediaDto[]
  ): Promise<{ publicId: string; success: boolean }[]> {
    const deletePromises = mediaItems.map(async (item) => {
      const success = await this.deleteMedia(item.publicId);
      return { publicId: item.publicId, success };
    });

    return Promise.all(deletePromises);
  }

  private ensureS3Config() {
    if (!this.bucketName) {
      throw new InternalServerErrorException(
        'Missing S3 bucket config. Please set AWS_S3_BUCKET_NAME or BUCKET_NAME.'
      );
    }
  }

  private detectMediaType(
    mimetype: string,
    allowVideo: boolean,
    allowRaw: boolean
  ): MediaUploadMediaType | null {
    const normalizedMimeType = (mimetype || '').toLowerCase();

    if (ALLOWED_IMAGE_MIME_TYPES.has(normalizedMimeType)) {
      return 'IMAGE';
    }

    if (allowVideo && ALLOWED_VIDEO_MIME_TYPES.has(normalizedMimeType)) {
      return 'VIDEO';
    }

    if (allowRaw && normalizedMimeType) {
      return 'RAW';
    }

    return null;
  }

  private buildObjectKey(
    file: Express.Multer.File,
    purpose: MediaUploadPurpose,
    mediaType: MediaUploadMediaType
  ): string {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');

    const extension = this.resolveExtension(file, mediaType);
    const prefix = this.prefixByPurpose[purpose];

    return `${prefix}/${year}/${month}/${mediaType.toLowerCase()}/${randomUUID()}${extension}`;
  }

  private resolveExtension(file: Express.Multer.File, mediaType: MediaUploadMediaType): string {
    const originalExt = extname(file.originalname || '').toLowerCase();
    if (originalExt) {
      return originalExt;
    }

    const mappedExtension = MIME_EXTENSION_MAP[(file.mimetype || '').toLowerCase()];
    if (mappedExtension) {
      return mappedExtension;
    }

    if (mediaType === 'VIDEO') return '.mp4';
    if (mediaType === 'RAW') return '.bin';
    return '.jpg';
  }

  private buildPublicUrl(objectKey: string): string {
    const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');

    if (this.publicBaseUrl) {
      return `${this.publicBaseUrl}/${encodedKey}`;
    }

    if (this.endpoint) {
      return `${this.endpoint}/${this.bucketName}/${encodedKey}`;
    }

    return `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${encodedKey}`;
  }

  private resolveObjectKey(publicId: string): string {
    const trimmedPublicId = publicId.trim();

    if (!/^https?:\/\//i.test(trimmedPublicId)) {
      return trimmedPublicId.replace(/^\/+/, '');
    }

    try {
      const url = new URL(trimmedPublicId);
      const pathParts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

      if (pathParts[0] === this.bucketName) {
        return pathParts.slice(1).join('/');
      }

      return pathParts.join('/');
    } catch {
      return trimmedPublicId;
    }
  }

  private resolvePurposePrefix(configKey: string, fallbackPrefix: string): string {
    const configuredPrefix = this.configService.get<string>(configKey);
    return this.normalizePrefix(configuredPrefix || fallbackPrefix);
  }

  private normalizePrefix(value: string): string {
    return value.replace(/^\/+/, '').replace(/\/+$/, '');
  }

  private normalizeBaseUrl(value?: string): string | undefined {
    if (!value) {
      return undefined;
    }

    return value.trim().replace(/\/+$/, '');
  }

  private isMediaUploadPurpose(value: string): value is MediaUploadPurpose {
    return MEDIA_UPLOAD_PURPOSES.includes(value as MediaUploadPurpose);
  }
}
