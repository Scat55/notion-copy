import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cookieParser from 'cookie-parser';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = app.get(ConfigService);

  // --- API versioning ---
  // Глобальный префикс для всех версий API
  const globalPrefix = `app/${config.get<string>('VERSION_API')}`;
  app.setGlobalPrefix(globalPrefix);

  // --- ValidationPipe ---
  // Безопасные DTO: transform, whitelist, forbidNonWhitelisted
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true, // автоматическое приведение типов
      whitelist: true, // лишние поля отбрасываются
      forbidNonWhitelisted: true, // лишние поля кидают ошибку
    }),
  );

  // --- CORS ---
  // Разрешаем несколько фронтендов через ALLOW_ORIGIN env
  const allowedOrigins = config.get<string>('ALLOW_ORIGIN')?.split(',') ?? [
    'http://localhost:5173',
  ];
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    exposedHeaders: ['set-cookie'],
  });

  // --- Port ---
  const port = config.getOrThrow<number>('APPLICATION_PORT');
  const mode = config.getOrThrow<string>('NODE_ENV');

  app.use(cookieParser());
  await app.listen(port);

  console.log(`🚀 Backend started at http://localhost:${port}/${globalPrefix}`);
  console.log(mode);
}

bootstrap();
