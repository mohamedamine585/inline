export const RESERVE_TRIAL_USAGE_SQL = `INSERT INTO trial_usage (ip_address, diagrams_used)
           VALUES ($1, 1)
           ON CONFLICT (ip_address) DO UPDATE SET
             diagrams_used = trial_usage.diagrams_used + 1,
             updated_at = now()
           WHERE trial_usage.diagrams_used < 3
           RETURNING diagrams_used`;

export const RELEASE_TRIAL_USAGE_SQL = `UPDATE trial_usage
       SET diagrams_used = GREATEST(diagrams_used - 1, 0), updated_at = now()
       WHERE ip_address = $1`;

export const INSERT_SESSION_SQL = `INSERT INTO inline_sessions
             (id, user_id, token_hash, title, ip_address, user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, now() + ($7 * interval '1 day'))`;

export const TOUCH_SESSION_SQL = `UPDATE inline_sessions
           SET last_seen_at = now(),
               title = CASE
                 WHEN title = 'New conversation' THEN LEFT($2, 120)
                 ELSE title
               END
           WHERE id = $1`;

export const INSERT_USER_MESSAGE_SQL = `INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'user', $3)`;

export const INSERT_ASSISTANT_MESSAGE_SQL = `INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'assistant', $3)`;

export const INSERT_TOKEN_CONSUMPTION_SQL = `INSERT INTO token_consumption
           (id, session_id, model, input_tokens, output_tokens, total_tokens)
         VALUES ($1, $2, $3, $4, $5, $6)`;

export const NEXT_SCRIPT_VERSION_SQL =
  'SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM scripts WHERE session_id = $1';

export const INSERT_SCRIPT_SQL = `INSERT INTO scripts (id, session_id, version, diagram_type, prompt, source)
           VALUES ($1, $2, $3, $4, $5, $6)`;

export const INSERT_DIAGRAM_GENERATED_ACTIVITY_SQL = `INSERT INTO inline_activities
             (id, user_id, session_id, action, ip_address, user_agent, details)
           VALUES ($1, $2, $3, 'diagram_generated', $4, $5, $6)`;
