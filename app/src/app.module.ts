import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RenderModule } from './render/render.module';
import { GenerateModule } from './generate/generate.module';
import { HealthController } from './health/health.controller';
import { DatabaseModule } from './database/database.module';
import { SessionsModule } from './sessions/sessions.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env', '../.env'] }),
    DatabaseModule,
    SessionsModule,
    RenderModule,
    GenerateModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}