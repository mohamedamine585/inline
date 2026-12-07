export const BEGIN_TRANSACTION_SQL = 'BEGIN';
export const COMMIT_TRANSACTION_SQL = 'COMMIT';
export const ROLLBACK_TRANSACTION_SQL = 'ROLLBACK';
export const ADVISORY_LOCK_SQL = 'SELECT pg_advisory_xact_lock(hashtext($1))';
