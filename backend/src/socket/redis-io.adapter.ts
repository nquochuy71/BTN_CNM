import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis, { RedisOptions } from 'ioredis';
import { ServerOptions } from 'socket.io';

export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;

  constructor(private readonly appContext: INestApplicationContext) {
    super(appContext);
  }

  async connectToRedis(): Promise<void> {
    const configService = this.appContext.get(ConfigService);
    const redisUrl = configService.get<string>('REDIS_URL');
    const redisOptions = redisUrl
      ? this.buildRedisUrlOptions(configService)
      : this.buildRedisHostOptions(configService);

    this.pubClient = redisUrl ? new Redis(redisUrl, redisOptions) : new Redis(redisOptions);
    this.subClient = this.pubClient.duplicate();

    this.pubClient.on('error', (error) => this.logger.error('Redis pub client error', error));
    this.subClient.on('error', (error) => this.logger.error('Redis sub client error', error));

    await Promise.all([this.pubClient.ping(), this.subClient.ping()]);
    this.adapterConstructor = createAdapter(this.pubClient, this.subClient);

    this.logger.log('Socket.IO Redis adapter connected');
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, options);

    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }

    return server;
  }

  async close(server: any): Promise<void> {
    await Promise.allSettled([this.pubClient?.quit(), this.subClient?.quit()]);
    await super.close(server);
  }

  private buildRedisUrlOptions(configService: ConfigService): RedisOptions {
    const password = configService.get<string>('REDIS_PASSWORD') || undefined;
    const db = configService.get<string>('REDIS_DB');
    const tlsEnabled = configService.get<string>('REDIS_TLS') === 'true';

    return {
      ...(password ? { password } : {}),
      ...(db ? { db: Number(db) } : {}),
      lazyConnect: false,
      maxRetriesPerRequest: null,
      ...(tlsEnabled ? { tls: {} } : {}),
    };
  }

  private buildRedisHostOptions(configService: ConfigService): RedisOptions {
    const port = Number(configService.get<string>('REDIS_PORT') || 6379);
    const db = Number(configService.get<string>('REDIS_DB') || 0);
    const password = configService.get<string>('REDIS_PASSWORD') || undefined;
    const tlsEnabled = configService.get<string>('REDIS_TLS') === 'true';

    return {
      host: configService.get<string>('REDIS_HOST') || 'localhost',
      port,
      password,
      db,
      lazyConnect: false,
      maxRetriesPerRequest: null,
      ...(tlsEnabled ? { tls: {} } : {}),
    };
  }
}
