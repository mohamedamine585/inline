import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

const authSchema = `
  CREATE TABLE IF NOT EXISTS auth_users (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    email_verified_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS auth_credentials (
    user_id uuid PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE,
    verification_token_hash text,
    verification_expires_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS auth_audit (
    id uuid PRIMARY KEY,
    user_id uuid,
    action text NOT NULL,
    ip_address inet,
    user_agent text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS auth_audit_user_created_idx
    ON auth_audit(user_id, created_at DESC);
`;

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  readonly auth: Pool;
  readonly inline: Pool;

  constructor(config: ConfigService) {
    const ssl =
      config.get<string>('DATABASE_SSL') === 'true'
        ? { rejectUnauthorized: true }
        : undefined;
    this.auth = new Pool({
      connectionString:
        config.get<string>('AUTH_DATABASE_URL') ??
        'postgres://postgres:postgres@localhost:5432/auth_db',
      ssl,
    });
    this.inline = new Pool({
      connectionString:
        config.get<string>('DATABASE_URL') ??
        'postgres://postgres:postgres@localhost:5432/inline_db',
      ssl,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.auth.query(authSchema);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.auth.end(), this.inline.end()]);
  }
}
