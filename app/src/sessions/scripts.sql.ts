export const LIST_SCRIPTS_SQL = `SELECT id, version, diagram_type, prompt, created_at
       FROM scripts WHERE session_id = $1
       ORDER BY version DESC`;

export const FIND_SCRIPT_SQL = `SELECT id, version, diagram_type, prompt, source, created_at
       FROM scripts WHERE session_id = $1 AND version = $2`;

export const NEXT_SCRIPT_VERSION_SQL =
  'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM scripts WHERE session_id = $1';

export const INSERT_SCRIPT_VERSION_SQL = `INSERT INTO scripts (id, session_id, version, diagram_type, prompt, source)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, version, diagram_type, prompt, source, created_at`;

export const DELETE_SCRIPTS_FOR_SESSIONS_SQL =
  'DELETE FROM scripts WHERE session_id = ANY($1::uuid[])';

export interface ScriptSummaryRow {
  id: string;
  version: number;
  diagram_type: 'class' | 'activity';
  prompt: string;
  created_at: Date | string;
}

export interface ScriptRow extends ScriptSummaryRow {
  source: string;
}
