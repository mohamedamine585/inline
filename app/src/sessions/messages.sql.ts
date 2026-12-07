export const LIST_MESSAGES_SQL = `SELECT id, role, content, created_at
       FROM messages WHERE session_id = $1
       ORDER BY created_at, id`;

export const INSERT_MESSAGE_SQL = `INSERT INTO messages (id, session_id, role, content)
       VALUES ($1, $2, 'user', $3)
       RETURNING id, role, content, created_at`;

export interface MessageRow {
  id: string;
  role: string;
  content: string;
  created_at: Date | string;
}
