export const LIST_DIAGRAMS_SQL = `SELECT diagram_name, version, diagram_type, prompt, created_at
       FROM scripts WHERE session_id = $1
       ORDER BY version DESC`;

export interface DiagramSummaryRow {
  diagram_name: string;
  version: number;
  diagram_type: 'class' | 'activity';
  prompt: string;
  created_at: Date;
}
