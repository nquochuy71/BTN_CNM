import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface QRSessionData {
  status: string;
  userId?: string;
  secureUuid?: string;
  originalUuid?: string;
}

export interface PlatformSession {
  refreshToken: string;
  platform: string; // 'web' | 'mobile'
  lastActivity: number; // Unix timestamp ms
  loginNonce: string; // unique per login, used for real-time session kick
  userAgent?: string;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;
  private logger = new Logger('RedisService');

  constructor(private configService: ConfigService) {}

  onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    const redisPassword = this.configService.get<string>('REDIS_PASSWORD') || undefined;
    const redisDb = this.configService.get<string>('REDIS_DB');
    const redisTlsOptions = this.configService.get<string>('REDIS_TLS') === 'true' ? { tls: {} } : {};

    this.client = redisUrl
      ? new Redis(redisUrl, {
          ...(redisPassword ? { password: redisPassword } : {}),
          ...(redisDb ? { db: Number(redisDb) } : {}),
          ...redisTlsOptions,
        })
      : new Redis({
          host: this.configService.get<string>('REDIS_HOST') || 'localhost',
          port: Number(this.configService.get<string>('REDIS_PORT') || 6379),
          password: redisPassword,
          db: Number(redisDb || 0),
          ...redisTlsOptions,
        });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('error', (err) => this.logger.error('Redis error', err));
  }

  onModuleDestroy() {
    this.client?.disconnect();
  }

  // ==================== PLATFORM SESSION ====================

  /** Lưu session theo platform: key = "session:{userId}:{platform}" */
  async setPlatformSession(
    userId: string,
    platform: string,
    session: PlatformSession,
    ttlSeconds: number
  ): Promise<void> {
    await this.client.set(
      `session:${userId}:${platform}`,
      JSON.stringify(session),
      'EX',
      ttlSeconds
    );
  }

  /** Lấy session theo platform */
  async getPlatformSession(userId: string, platform: string): Promise<PlatformSession | null> {
    const raw = await this.client.get(`session:${userId}:${platform}`);
    return raw ? JSON.parse(raw) : null;
  }

  /** Xóa session theo platform */
  async deletePlatformSession(userId: string, platform: string): Promise<void> {
    await this.client.del(`session:${userId}:${platform}`);
  }

  /** Cập nhật lastActivity cho session */
  async updateSessionActivity(userId: string, platform: string): Promise<void> {
    const session = await this.getPlatformSession(userId, platform);
    if (session) {
      session.lastActivity = Date.now();
      const ttl = await this.client.ttl(`session:${userId}:${platform}`);
      if (ttl > 0) {
        await this.setPlatformSession(userId, platform, session, ttl);
      }
    }
  }

  /** Xóa tất cả session của user */
  async deleteAllSessions(userId: string): Promise<void> {
    await this.client.del(`session:${userId}:web`);
    await this.client.del(`session:${userId}:mobile`);
    // Legacy key cleanup
    await this.client.del(`session:${userId}`);
  }

  // ==================== LEGACY SESSION (backward compat) ====================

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

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const payload = JSON.stringify(value);
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(key, payload, 'EX', ttlSeconds);
      return;
    }

    await this.client.set(key, payload);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async deleteKey(key: string): Promise<void> {
    await this.client.del(key);
  }

  async addSetMembers(key: string, members: string[], ttlSeconds?: number): Promise<void> {
    if (members.length === 0) return;
    await this.client.sadd(key, ...members);
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.expire(key, ttlSeconds);
    }
  }

  async removeSetMember(key: string, member: string): Promise<void> {
    await this.client.srem(key, member);
  }

  async getSetMembers(key: string): Promise<string[]> {
    return this.client.smembers(key);
  }

  /** Lưu OTP theo key nghiệp vụ */
  async setOtp(key: string, otp: string, ttlSeconds: number): Promise<void> {
    await this.client.set(`otp:${key}`, otp, 'EX', ttlSeconds);
  }

  /** Lấy OTP theo key nghiệp vụ */
  async getOtp(key: string): Promise<string | null> {
    return this.client.get(`otp:${key}`);
  }

  /** Xóa OTP theo key nghiệp vụ */
  async deleteOtp(key: string): Promise<void> {
    await this.client.del(`otp:${key}`);
  }

  // ==================== QR LOGIN ====================

  /** Tạo QR session: key = "qr:{uuid}" → value = JSON { status, userId? } */
  async setQRSession(uuid: string, data: QRSessionData, ttlSeconds: number = 120): Promise<void> {
    await this.client.set(`qr:${uuid}`, JSON.stringify(data), 'EX', ttlSeconds);
  }

  /** Lấy QR session */
  async getQRSession(uuid: string): Promise<QRSessionData | null> {
    const raw = await this.client.get(`qr:${uuid}`);
    return raw ? JSON.parse(raw) : null;
  }

  /** Xóa QR session */
  async deleteQRSession(uuid: string): Promise<void> {
    await this.client.del(`qr:${uuid}`);
  }

  // ==================== RATE LIMITING ====================

  /**
   * Tăng bộ đếm rate limit. Trả về số lần hiện tại.
   * Key tự động hết hạn sau windowSeconds.
   */
  async incrementRateLimit(key: string, windowSeconds: number): Promise<number> {
    const redisKey = `rate:${key}`;
    const current = await this.client.incr(redisKey);
    if (current === 1) {
      await this.client.expire(redisKey, windowSeconds);
    }
    return current;
  }

  /**
   * Kiểm tra rate limit. Trả về true nếu vẫn còn trong giới hạn.
   */
  async checkRateLimit(key: string, maxAttempts: number): Promise<boolean> {
    const redisKey = `rate:${key}`;
    const current = await this.client.get(redisKey);
    return !current || parseInt(current, 10) < maxAttempts;
  }
}
