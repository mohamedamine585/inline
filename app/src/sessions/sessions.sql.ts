export const LIST_SESSIONS_FOR_USER_SQL = `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                COUNT(m.id)::int AS message_count,
                MAX(m.created_at) AS last_activity,
                (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                  AS latest_script_version
         FROM inline_sessions s
         LEFT JOIN messages m ON m.session_id = s.id
         WHERE s.user_id = $1 AND s.deleted_at IS NULL
         GROUP BY s.id
         ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC`;

export const LIST_SESSIONS_FOR_GUEST_SQL = `SELECT s.id, s.title, s.created_at, s.last_seen_at,
              COUNT(m.id)::int AS message_count,
              MAX(m.created_at) AS last_activity,
              (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                AS latest_script_version
       FROM inline_sessions s
       LEFT JOIN messages m ON m.session_id = s.id
       WHERE s.id = $1 AND s.user_id IS NULL
         AND s.revoked_at IS NULL AND s.deleted_at IS NULL
       GROUP BY s.id`;

export const COUNT_SESSIONS_FOR_USER_SQL = `SELECT COUNT(*)::int AS total
           FROM inline_sessions s
           WHERE s.user_id = $1 AND s.deleted_at IS NULL
             AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
               OR EXISTS (
                 SELECT 1 FROM messages m
                 WHERE m.session_id = s.id
                   AND position(lower($2) in lower(m.content)) > 0
               ))`;

export const SEARCH_SESSIONS_FOR_USER_SQL = `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                  COUNT(m.id)::int AS message_count,
                  MAX(m.created_at) AS last_activity,
                  (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                    AS latest_script_version
           FROM inline_sessions s
           LEFT JOIN messages m ON m.session_id = s.id
           WHERE s.user_id = $1 AND s.deleted_at IS NULL
             AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
               OR EXISTS (
                 SELECT 1 FROM messages matched
                 WHERE matched.session_id = s.id
                   AND position(lower($2) in lower(matched.content)) > 0
               ))
           GROUP BY s.id
           ORDER BY COALESCE(MAX(m.created_at), s.created_at) DESC
           LIMIT $3 OFFSET $4`;

export const COUNT_SESSIONS_FOR_GUEST_SQL = `SELECT COUNT(*)::int AS total
         FROM inline_sessions s
         WHERE s.id = $1 AND s.user_id IS NULL AND s.deleted_at IS NULL
           AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
             OR EXISTS (
               SELECT 1 FROM messages m
               WHERE m.session_id = s.id
                 AND position(lower($2) in lower(m.content)) > 0
             ))`;

export const SEARCH_SESSIONS_FOR_GUEST_SQL = `SELECT s.id, s.title, s.created_at, s.last_seen_at,
                COUNT(m.id)::int AS message_count,
                MAX(m.created_at) AS last_activity,
                (SELECT MAX(sc.version) FROM scripts sc WHERE sc.session_id = s.id)
                  AS latest_script_version
         FROM inline_sessions s
         LEFT JOIN messages m ON m.session_id = s.id
         WHERE s.id = $1 AND s.user_id IS NULL AND s.deleted_at IS NULL
           AND ($2 = '' OR position(lower($2) in lower(s.title)) > 0
             OR EXISTS (
               SELECT 1 FROM messages matched
               WHERE matched.session_id = s.id
                 AND position(lower($2) in lower(matched.content)) > 0
             ))
         GROUP BY s.id
         LIMIT $3 OFFSET $4`;

export const USAGE_FOR_USER_SQL = `SELECT
           (SELECT COUNT(*)::int
            FROM inline_sessions
            WHERE user_id = $1 AND deleted_at IS NULL)
              AS conversation_count,
           (SELECT COUNT(*)::int
            FROM inline_activities a
            JOIN inline_sessions s ON s.id = a.session_id
            WHERE s.user_id = $1 AND a.action = 'diagram_generated')
              AS diagrams_generated,
           (SELECT COALESCE(SUM(t.input_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS input_tokens,
           (SELECT COALESCE(SUM(t.output_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS output_tokens,
           (SELECT COALESCE(SUM(t.total_tokens), 0)::text
            FROM token_consumption t
            JOIN inline_sessions s ON s.id = t.session_id
            WHERE s.user_id = $1)
              AS total_tokens`;

export const USAGE_FOR_GUEST_SQL = `SELECT
             COALESCE((SELECT diagrams_used FROM trial_usage WHERE ip_address = $1), 0)::int
               AS guest_diagrams_used,
             (SELECT COUNT(*)::int FROM inline_sessions
              WHERE ip_address = $1 AND user_id IS NULL
                AND revoked_at IS NULL AND deleted_at IS NULL)
               AS conversation_count,
             (SELECT COALESCE(SUM(t.input_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS input_tokens,
             (SELECT COALESCE(SUM(t.output_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS output_tokens,
             (SELECT COALESCE(SUM(t.total_tokens), 0)::text
              FROM token_consumption t
              JOIN inline_sessions s ON s.id = t.session_id
              WHERE s.ip_address = $1 AND s.user_id IS NULL)
               AS total_tokens`;

export const INSERT_SESSION_SQL = `INSERT INTO inline_sessions
         (id, user_id, token_hash, title, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, now() + ($7 * interval '1 day'))
       RETURNING id, title, created_at, last_seen_at`;

export const ACTIVATE_SESSION_SQL = `UPDATE inline_sessions
       SET token_hash = $1, expires_at = now() + ($2 * interval '1 day'),
           revoked_at = NULL, last_seen_at = now(), ip_address = $3, user_agent = $4
       WHERE id = $5
       RETURNING id, title, created_at, last_seen_at`;

export const FIND_SESSION_SQL = `SELECT id, title, created_at, last_seen_at
       FROM inline_sessions WHERE id = $1`;

export const RENAME_SESSION_SQL = `UPDATE inline_sessions SET title = $1
       WHERE id = $2
       RETURNING id, title, created_at, last_seen_at`;

export const LIST_SESSION_IDS_FOR_USER_SQL = `SELECT id FROM inline_sessions
         WHERE user_id = $1 AND deleted_at IS NULL`;

export const FIND_SESSION_OWNER_FOR_USER_SQL = `SELECT user_id FROM inline_sessions
         WHERE id = $1 AND user_id = $2
           AND deleted_at IS NULL`;

export const FIND_SESSION_OWNER_FOR_GUEST_SQL = `SELECT user_id FROM inline_sessions
       WHERE id = $1 AND user_id IS NULL
         AND revoked_at IS NULL AND deleted_at IS NULL`;

export const FIND_SESSION_AUTH_SQL = `SELECT s.user_id, s.id AS session_id, u.email, s.deleted_at
       FROM inline_sessions s
       LEFT JOIN inline_users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.expires_at > now() AND s.revoked_at IS NULL`;

export const TOUCH_SESSION_LAST_SEEN_SQL =
  'UPDATE inline_sessions SET last_seen_at = now() WHERE id = $1';

export const SOFT_DELETE_SESSIONS_SQL = `UPDATE inline_sessions SET deleted_at = now()
         WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL
         RETURNING id, user_id`;

export interface SessionSummaryRow {
  id: string;
  title: string;
  created_at: Date | string;
  last_seen_at: Date | string;
  message_count: number;
  last_activity: Date | string | null;
  latest_script_version: number | null;
}

export interface SessionRow {
  id: string;
  title: string;
  created_at: Date | string;
  last_seen_at: Date | string;
}

export interface SessionOwnerRow {
  user_id: string | null;
}

export interface SessionAuthRow {
  user_id: string | null;
  session_id: string;
  email: string | null;
  deleted_at: Date | null;
}

export interface SignedInUsageRow {
  conversation_count: number;
  diagrams_generated: number;
  input_tokens: string;
  output_tokens: string;
  total_tokens: string;
}

export interface GuestUsageRow {
  conversation_count: number;
  guest_diagrams_used: number;
  input_tokens: string;
  output_tokens: string;
  total_tokens: string;
}
