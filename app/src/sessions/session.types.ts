export interface AuthIdentity {
  userId: string;
  sessionId: string;
  email: string;
}

export interface SessionRequest {
  auth?: AuthIdentity;
  sessionId?: string;
  ip?: string;
  socket?: { remoteAddress?: string };
  headers: Record<string, string | string[] | undefined>;
}
