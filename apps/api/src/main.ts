import 'reflect-metadata';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

// load root .env when running from monorepo
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const prefix = process.env.API_PREFIX || '/api';
  app.setGlobalPrefix(prefix.replace(/^\//, ''));
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()) || ['http://localhost:3000'],
    credentials: true,
  });
  const port = Number(process.env.API_PORT || 3001);
  await app.listen(port);
  console.log(`[api] listening on http://localhost:${port}${prefix}`);
}

bootstrap();
