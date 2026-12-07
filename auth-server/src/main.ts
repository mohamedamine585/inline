import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AuthModule } from './auth.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AuthModule);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const config = app.get(ConfigService);
  const trustProxyHops = Number(config.get<string>('TRUST_PROXY_HOPS') ?? 0);
  app.set('trust proxy', trustProxyHops > 0 ? trustProxyHops : false);
  const origins = (config.get<string>('WEB_ORIGIN') ?? 'http://localhost:4001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, credentials: true });
  const port = Number(config.get<string>('AUTH_PORT') ?? 3002);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('AUTH_PORT must be an integer between 1 and 65535.');
  }
  await app.listen(port);
}

void bootstrap();
