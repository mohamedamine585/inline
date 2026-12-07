export const PICK_VERSION_SQL = `SELECT version, diagram_type, prompt, created_at, source
       FROM scripts WHERE session_id = $1 AND version = $2`;

export interface ScriptVersionRow {
  version: number;
  diagram_type: 'class' | 'activity';
  prompt: string;
  created_at: Date | string;
  source?: string;
}
