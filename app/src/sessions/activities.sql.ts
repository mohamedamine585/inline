export const LIST_ACTIVITY_SQL = `SELECT id, action, ip_address, user_agent, details, created_at
       FROM inline_activities WHERE session_id = $1
       ORDER BY created_at, id`;

export const INSERT_ACTIVITY_SQL = `INSERT INTO inline_activities (id, user_id, session_id, action, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)`;

export const INSERT_SCRIPT_SAVED_ACTIVITY_SQL = `INSERT INTO inline_activities
           (id, user_id, session_id, action, ip_address, user_agent, details)
         VALUES ($1, $2, $3, 'script_saved', $4, $5, $6)`;

export const INSERT_CONVERSATION_DELETED_ACTIVITY_SQL = `INSERT INTO inline_activities
               (id, user_id, session_id, action, ip_address, user_agent)
             VALUES ($1, $2, $3, 'conversation_deleted', $4, $5)`;

export const DELETE_MESSAGES_FOR_SESSIONS_SQL =
  'DELETE FROM messages WHERE session_id = ANY($1::uuid[])';

export interface ActivityRow {
  id: string;
  action: string;
  ip_address: string | null;
  user_agent: string | null;
  details: Record<string, unknown>;
  created_at: Date | string;
}
