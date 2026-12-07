export const INSERT_SCRIPT_SQL = `INSERT INTO scripts (session_id, diagram_type, prompt, source)
     VALUES ($1, $2, $3, $4)
     RETURNING version`;
