import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { SCHEMA_SQL } from './schema.sql';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  readonly inline: Pool;

  constructor(config: ConfigService) {
    this.inline = new Pool({
      connectionString:
        config.get<string>('DATABASE_URL') ??
        'postgres://postgres:postgres@localhost:5432/inline_db',
      ssl:
        config.get<string>('DATABASE_SSL') === 'true'
          ? { rejectUnauthorized: true }
          : undefined,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.inline.query(SCHEMA_SQL);
  }

  async onModuleDestroy(): Promise<void> {
    await this.inline.end();
  }
}
