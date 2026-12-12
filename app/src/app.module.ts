import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { McpModule } from '@nestjs/mcp';
import { RenderModule } from './render/render.module';
import { GenerateModule } from './generate/generate.module';
import { HealthController } from './health/health.controller';
import { DatabaseModule } from './database/database.module';
import { SessionsModule } from './sessions/sessions.module';
import { InlineMcpModule } from './mcp/inline-mcp.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env', '../.env'] }),
    DatabaseModule,
    SessionsModule,
    RenderModule,
    GenerateModule,
    McpModule.forRoot({
      name: 'inline-diagrams',
      version: '1.0.0',
      instructions:
        'Inline authors UML diagrams in YAML (class, activity, use case). ' +
        'Call inline_syntax_reference before writing a diagram, inline_validate after every edit, ' +
        'and inline_render when the document is valid. Use inline_example for a starting point.',
    }),
    InlineMcpModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}