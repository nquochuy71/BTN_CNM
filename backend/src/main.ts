import * as dns from 'dns';
// Bắt buộc Node.js dùng DNS của Google để phân giải SRV records (Sửa triệt để lỗi ECONNREFUSED mạng)
dns.setServers(['8.8.8.8', '8.8.4.4']);

import { NestFactory, Reflector } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';
import { AllExceptionsFilter } from '../core/exception.filter';
import { TransformInterceptor } from '../core/transform.interceptor';
import { Transport } from '@nestjs/microservices';
import { RedisIoAdapter } from './socket/redis-io.adapter';

function validateCriticalConfig(configService: ConfigService) {
  const requiredKeys = [
    'JWT_ACCESS_TOKEN_SECRET',
    'JWT_REFRESH_TOKEN_SECRET',
    'MONGODB_URI',
    'RABBITMQ_URL',
  ];

  const missingKeys = requiredKeys.filter((key) => !configService.get<string>(key));
  if (missingKeys.length > 0) {
    throw new Error(`Missing required environment variables: ${missingKeys.join(', ')}`);
  }

  if (configService.get<string>('NODE_ENV') === 'production') {
    const unsafeSecrets = ['secret', 'changeme', 'your-secret-key'];
    const jwtAccessSecret = configService.get<string>('JWT_ACCESS_TOKEN_SECRET') || '';
    const jwtRefreshSecret = configService.get<string>('JWT_REFRESH_TOKEN_SECRET') || '';

    if (unsafeSecrets.includes(jwtAccessSecret) || unsafeSecrets.includes(jwtRefreshSecret)) {
      throw new Error('JWT secrets must be unique production values shared by every backend EC2');
    }

    if (!configService.get<string>('SETUP_SECRET_KEY')) {
      throw new Error('SETUP_SECRET_KEY is required in production');
    }

    if (!configService.get<string>('REDIS_URL') && !configService.get<string>('REDIS_HOST')) {
      throw new Error('Missing Redis configuration: set REDIS_URL or REDIS_HOST');
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const reflector = app.get(Reflector);
  validateCriticalConfig(configService);

  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  // Connect RabbitMQ Microservice
  app.connectMicroservice({
    transport: Transport.RMQ,
    options: {
      urls: [configService.get<string>('RABBITMQ_URL')],
      queue: 'ai_tasks',
      queueOptions: {
        durable: false,
      },
    },
  });

  // Config CORS
  app.enableCors({
    origin: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    preflightContinue: false,
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe());

  // app.useGlobalGuards(new JwtAuthGuard(reflector));

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new TransformInterceptor(reflector));

  //Cookies
  app.use(cookieParser());

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: ['1', '2'],
  });

  // Start microservices
  await app.startAllMicroservices();

  await app.listen(configService.get('PORT') as string);
}
bootstrap();
