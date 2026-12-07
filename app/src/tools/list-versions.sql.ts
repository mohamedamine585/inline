export const LIST_VERSIONS_SQL = `SELECT version, diagram_type, prompt, created_at
       FROM scripts WHERE diagram_name = $1
       ORDER BY version DESC`;

export interface ScriptVersionSummaryRow {
  version: number;
  diagram_type: 'class' | 'activity';
  prompt: string;
  created_at: Date | string;
}
