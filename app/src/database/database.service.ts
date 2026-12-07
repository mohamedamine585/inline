import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

const schema = `
  CREATE TABLE IF NOT EXISTS inline_users (
    id uuid PRIMARY KEY,
    email text NOT NULL UNIQUE,
    display_name text NOT NULL DEFAULT (
      'user-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6)
    ),
    created_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE inline_users
    ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT (
      'user-' || substr(md5(random()::text || clock_timestamp()::text), 1, 6)
    );
  CREATE TABLE IF NOT EXISTS inline_sessions (
    id uuid PRIMARY KEY,
    user_id uuid REFERENCES inline_users(id) ON DELETE SET NULL,
    token_hash text UNIQUE,
    title text NOT NULL DEFAULT 'New conversation',
    ip_address inet,
    user_agent text,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    deleted_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE inline_sessions
    ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT 'New conversation';
  ALTER TABLE inline_sessions
    ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
  CREATE INDEX IF NOT EXISTS inline_sessions_user_created_idx
    ON inline_sessions(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS inline_activities (
    id uuid PRIMARY KEY,
    user_id uuid REFERENCES inline_users(id) ON DELETE SET NULL,
    session_id uuid REFERENCES inline_sessions(id) ON DELETE SET NULL,
    action text NOT NULL,
    ip_address inet,
    user_agent text,
    details jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS inline_activities_user_created_idx
    ON inline_activities(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS token_consumption (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES inline_sessions(id) ON DELETE CASCADE,
    model text NOT NULL,
    input_tokens integer NOT NULL DEFAULT 0,
    output_tokens integer NOT NULL DEFAULT 0,
    total_tokens integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS messages (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES inline_sessions(id) ON DELETE CASCADE,
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS messages_session_created_idx
    ON messages(session_id, created_at);
  CREATE TABLE IF NOT EXISTS scripts (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES inline_sessions(id) ON DELETE CASCADE,
    diagram_name text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    diagram_type text NOT NULL CHECK (diagram_type IN ('class', 'activity')),
    prompt text NOT NULL,
    source text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(session_id, version)
  );
  CREATE TABLE IF NOT EXISTS trial_usage (
    ip_address inet PRIMARY KEY,
    diagrams_used integer NOT NULL CHECK (diagrams_used BETWEEN 0 AND 3),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
`;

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
    await this.inline.query(schema);
  }

  async onModuleDestroy(): Promise<void> {
    await this.inline.end();
  }
}
