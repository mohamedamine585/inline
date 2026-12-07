export const FIND_USER_PROFILE_SQL =
  'SELECT id, email, display_name FROM inline_users WHERE id = $1';

export const UPDATE_USER_DISPLAY_NAME_SQL = `UPDATE inline_users SET display_name = $1
       WHERE id = $2
       RETURNING id, email, display_name`;

export interface UserProfileRow {
  id: string;
  email: string;
  display_name: string;
}
