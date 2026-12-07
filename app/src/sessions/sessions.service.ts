import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SessionsDataService } from './sessions-data.service';
import type { SessionRequest } from './session.types';

const SESSION_TTL_DAYS = 30;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionsService {
  private readonly secureCookies: boolean;

  constructor(
    private readonly data: SessionsDataService,
    config: ConfigService,
  ) {
    const cookieSecure = config.get<string>('COOKIE_SECURE');
    this.secureCookies =
      cookieSecure === 'true' ||
      (config.get<string>('NODE_ENV') === 'production' &&
        cookieSecure !== 'false');
  }

  async list(request: SessionRequest) {
    if (request.auth) {
      return this.data.listSessionsForUser(request.auth.userId);
    }

    if (!request.sessionId) return [];
    return this.data.listSessionsForGuest(request.sessionId);
  }

  async search(
    request: SessionRequest,
    query: string,
    page: number,
    pageSize: number,
  ) {
    const searchTerm = query.trim().slice(0, 120);
    const currentPage = Math.max(1, page);
    const limit = Math.min(50, Math.max(1, pageSize));
    const offset = (currentPage - 1) * limit;

    if (request.auth) {
      const [total, items] = await Promise.all([
        this.data.countSessionsForUser(request.auth.userId, searchTerm),
        this.data.searchSessionsForUser(
          request.auth.userId,
          searchTerm,
          limit,
          offset,
        ),
      ]);
      return { items, total, page: currentPage, pageSize: limit };
    }

    if (!request.sessionId) {
      return { items: [], total: 0, page: currentPage, pageSize: limit };
    }
    const [total, items] = await Promise.all([
      this.data.countSessionsForGuest(request.sessionId, searchTerm),
      this.data.searchSessionsForGuest(
        request.sessionId,
        searchTerm,
        limit,
        offset,
      ),
    ]);
    return { items, total, page: currentPage, pageSize: limit };
  }

  async usage(request: SessionRequest) {
    if (request.auth) {
      const usage = await this.data.getUsageForUser(request.auth.userId);
      return {
        signed_in: true,
        email: request.auth.email,
        ...usage,
        guest_diagrams_used: null,
        guest_diagram_limit: null,
      };
    }

    const ip = this.ipAddress(request);
    const usage = ip ? await this.data.getUsageForGuest(ip) : undefined;
    const diagramsUsed = usage?.guest_diagrams_used ?? 0;
    return {
      signed_in: false,
      email: null,
      conversation_count: usage?.conversation_count ?? 0,
      diagrams_generated: diagramsUsed,
      input_tokens: usage?.input_tokens ?? '0',
      output_tokens: usage?.output_tokens ?? '0',
      total_tokens: usage?.total_tokens ?? '0',
      guest_diagrams_used: diagramsUsed,
      guest_diagram_limit: 3,
    };
  }

  async getProfile(request: SessionRequest) {
    if (!request.auth)
      throw new UnauthorizedException('Sign in to view your profile.');
    const profile = await this.data.findUserProfile(request.auth.userId);
    if (!profile) throw new NotFoundException('Profile not found.');
    return profile;
  }

  async updateProfile(displayName: string, request: SessionRequest) {
    if (!request.auth)
      throw new UnauthorizedException('Sign in to update your profile.');
    const normalizedName = displayName.trim();
    if (!normalizedName)
      throw new BadRequestException('Username cannot be blank.');
    const profile = await this.data.updateUserDisplayName(
      request.auth.userId,
      normalizedName,
    );
    if (!profile) throw new NotFoundException('Profile not found.');
    return profile;
  }

  async create(title: string | undefined, request: SessionRequest) {
    const sessionId = randomUUID();
    const token = randomBytes(32).toString('hex');
    const ip = this.ipAddress(request);
    const userAgent = this.userAgent(request);
    const session = await this.data.createSession({
      id: sessionId,
      userId: request.auth?.userId ?? null,
      tokenHash: hashToken(token),
      title: title?.trim() || 'New conversation',
      ipAddress: ip,
      userAgent,
      ttlDays: SESSION_TTL_DAYS,
    });
    await this.writeActivity(
      request.auth?.userId ?? null,
      sessionId,
      'conversation_created',
      ip,
      userAgent,
    );
    return { session, token };
  }

  async activate(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const token = randomBytes(32).toString('hex');
    const session = await this.data.activateSession({
      id,
      tokenHash: hashToken(token),
      ttlDays: SESSION_TTL_DAYS,
      ipAddress: this.ipAddress(request),
      userAgent: this.userAgent(request),
    });
    if (!session) throw new NotFoundException('Conversation not found.');
    await this.writeActivity(
      request.auth?.userId ?? null,
      id,
      'conversation_activated',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return { session, token };
  }

  async get(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.data.findSession(id);
  }

  async rename(id: string, title: string, request: SessionRequest) {
    const session = await this.requireOwnedSession(id, request);
    const renamed = await this.data.renameSession(id, title.trim());
    await this.writeActivity(
      session.user_id,
      id,
      'conversation_renamed',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return renamed;
  }

  async delete(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.deleteSessions([id], request);
  }

  async deleteAll(request: SessionRequest) {
    let sessionIds: string[] = [];
    if (request.auth) {
      sessionIds = await this.data.listSessionIdsForUser(request.auth.userId);
    } else if (request.sessionId) {
      await this.requireOwnedSession(request.sessionId, request);
      sessionIds = [request.sessionId];
    }
    return this.deleteSessions(sessionIds, request);
  }

  async listMessages(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.data.listMessages(id);
  }

  async addMessage(id: string, content: string, request: SessionRequest) {
    const session = await this.requireOwnedSession(id, request);
    const message = await this.data.insertMessage({
      id: randomUUID(),
      sessionId: id,
      content,
    });
    await this.writeActivity(
      session.user_id,
      id,
      'message_added',
      this.ipAddress(request),
      this.userAgent(request),
    );
    return message;
  }

  async listActivity(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.data.listActivity(id);
  }

  async listScripts(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.data.listScripts(id);
  }

  async listTokenConsumption(id: string, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    return this.data.listTokenConsumption(id);
  }

  async getScript(id: string, version: number, request: SessionRequest) {
    await this.requireOwnedSession(id, request);
    const script = await this.data.findScript(id, version);
    if (!script) throw new NotFoundException('Script version not found.');
    return script;
  }

  async addScript(
    id: string,
    type: 'class' | 'activity',
    source: string,
    prompt: string,
    request: SessionRequest,
  ) {
    const session = await this.requireOwnedSession(id, request);
    return this.data.addScriptVersion({
      id: randomUUID(),
      sessionId: id,
      userId: session.user_id,
      type,
      prompt,
      source,
      ipAddress: this.ipAddress(request),
      userAgent: this.userAgent(request),
    });
  }

  private async deleteSessions(ids: string[], request: SessionRequest) {
    if (!ids.length) return { deleted: 0 };
    const deleted = await this.data.deleteSessions(
      ids,
      this.ipAddress(request),
      this.userAgent(request),
    );
    return { deleted };
  }

  sessionCookieOptions() {
    return {
      httpOnly: true,
      secure: this.secureCookies,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    };
  }

  private async requireOwnedSession(id: string, request: SessionRequest) {
    if (request.auth) {
      const session = await this.data.findSessionOwnerForUser(
        id,
        request.auth.userId,
      );
      if (!session) throw new NotFoundException('Conversation not found.');
      return session;
    }

    if (!request.sessionId || request.sessionId !== id) {
      throw new UnauthorizedException('Sign in to access this conversation.');
    }
    const session = await this.data.findSessionOwnerForGuest(id);
    if (!session) throw new NotFoundException('Conversation not found.');
    return session;
  }

  private async writeActivity(
    userId: string | null,
    sessionId: string,
    action: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<void> {
    await this.data.insertActivity({
      id: randomUUID(),
      userId,
      sessionId,
      action,
      ipAddress: ip,
      userAgent,
    });
  }

  private ipAddress(request: SessionRequest): string | null {
    return request.ip ?? request.socket?.remoteAddress ?? null;
  }

  private userAgent(request: SessionRequest): string | null {
    const value = request.headers['user-agent'];
    return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
  }
}
