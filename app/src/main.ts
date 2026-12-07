import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  app.set('trust proxy', trustProxyHops > 0 ? trustProxyHops : false);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const webOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:4001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: webOrigins, credentials: true });
  const port = Number(process.env.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  await app.listen(port);
}
void bootstrap();