import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;
  private logger = new Logger('RedisService');

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    this.client = new Redis({
      host: this.configService.get<string>('REDIS_HOST') || 'localhost',
      port: this.configService.get<number>('REDIS_PORT') || 6379,
      password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
      db: this.configService.get<number>('REDIS_DB') || 0,
    });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('error', (err) => this.logger.error('Redis error', err));
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }

  /** Lưu session: key = "session:{sessionId}" → value = refreshToken */
  async setSession(sessionId: string, refreshToken: string, ttlSeconds: number): Promise<void> {
    await this.client.set(`session:${sessionId}`, refreshToken, 'EX', ttlSeconds);
  }

  /** Lấy refresh token từ Redis theo sessionId */
  async getSession(sessionId: string): Promise<string | null> {
    return this.client.get(`session:${sessionId}`);
  }

  /** Xóa session (logout) */
  async deleteSession(sessionId: string): Promise<void> {
    await this.client.del(`session:${sessionId}`);
  }

  // ==================== QR LOGIN ====================

  /** Tạo QR session: key = "qr:{uuid}" → value = JSON { status, userId? } */
  async setQRSession(uuid: string, data: { status: string; userId?: string; secureUuid?: string; originalUuid?: string }, ttlSeconds: number = 120): Promise<void> {
    await this.client.set(`qr:${uuid}`, JSON.stringify(data), 'EX', ttlSeconds);
  }

  /** Lấy QR session */
  async getQRSession(uuid: string): Promise<{ status: string; userId?: string; secureUuid?: string; originalUuid?: string } | null> {
    const raw = await this.client.get(`qr:${uuid}`);
    return raw ? JSON.parse(raw) : null;
  }

  /** Xóa QR session */
  async deleteQRSession(uuid: string): Promise<void> {
    await this.client.del(`qr:${uuid}`);
  }
}
