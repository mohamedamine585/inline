export const LIST_TOKEN_CONSUMPTION_SQL = `SELECT id, model, input_tokens, output_tokens, total_tokens, created_at
       FROM token_consumption WHERE session_id = $1
       ORDER BY created_at, id`;

export interface TokenConsumptionRow {
  id: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  created_at: Date | string;
}
