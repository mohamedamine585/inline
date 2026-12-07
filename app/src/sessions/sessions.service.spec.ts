import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { SessionsDataService } from './sessions-data.service';
import { SessionsService } from './sessions.service';

describe('SessionsService', () => {
  const query = vi.fn().mockResolvedValue({ rows: [] });
  const clientQuery = vi.fn().mockResolvedValue({ rows: [], rowCount: 1 });
  const release = vi.fn();
  const connect = vi.fn().mockResolvedValue({ query: clientQuery, release });
  const database = {
    inline: { query, connect },
  } as unknown as DatabaseService;
  const config = {
    get: vi.fn().mockReturnValue(undefined),
  } as unknown as ConfigService;
  const service = new SessionsService(
    new SessionsDataService(database),
    config,
  );

  beforeEach(() => {
    query.mockReset().mockResolvedValue({ rows: [] });
    clientQuery.mockReset().mockResolvedValue({ rows: [], rowCount: 1 });
    release.mockClear();
    connect.mockClear().mockResolvedValue({ query: clientQuery, release });
  });

  it('does not let an anonymous session read a different conversation', async () => {
    await expect(
      service.get('other-session', {
        sessionId: 'current-session',
        headers: {},
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(query).not.toHaveBeenCalled();
  });

  it('does not reveal a conversation that belongs to another account', async () => {
    await expect(
      service.get('private-session', {
        auth: {
          userId: 'current-user',
          sessionId: 'active-session',
          email: 'user@example.com',
        },
        headers: {},
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(query).toHaveBeenCalledOnce();
  });

  it('returns lifetime account usage scoped to the signed-in user', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          conversation_count: 2,
          diagrams_generated: 3,
          input_tokens: '120',
          output_tokens: '45',
          total_tokens: '165',
        },
      ],
    });

    await expect(
      service.usage({
        auth: {
          userId: 'current-user',
          sessionId: 'active-session',
          email: 'user@example.com',
        },
        headers: {},
      }),
    ).resolves.toMatchObject({
      signed_in: true,
      email: 'user@example.com',
      conversation_count: 2,
      diagrams_generated: 3,
      total_tokens: '165',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('user_id = $1'),
      ['current-user'],
    );
  });

  it('returns the saved profile name for the signed-in user', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          id: 'current-user',
          email: 'user@example.com',
          display_name: 'user-a1b2c3',
        },
      ],
    });

    await expect(
      service.getProfile({
        auth: {
          userId: 'current-user',
          sessionId: 'active-session',
          email: 'user@example.com',
        },
        headers: {},
      }),
    ).resolves.toMatchObject({ display_name: 'user-a1b2c3' });
    expect(query).toHaveBeenCalledWith(
      'SELECT id, email, display_name FROM inline_users WHERE id = $1',
      ['current-user'],
    );
  });

  it('trims and saves an updated profile name', async () => {
    query.mockResolvedValueOnce({
      rows: [
        { id: 'current-user', email: 'user@example.com', display_name: 'Mina' },
      ],
    });

    await expect(
      service.updateProfile(' Mina ', {
        auth: {
          userId: 'current-user',
          sessionId: 'active-session',
          email: 'user@example.com',
        },
        headers: {},
      }),
    ).resolves.toMatchObject({ display_name: 'Mina' });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE inline_users SET display_name = $1'),
      ['Mina', 'current-user'],
    );
  });

  it('returns guest usage scoped to the request IP', async () => {
    query.mockResolvedValueOnce({
      rows: [
        {
          conversation_count: 1,
          guest_diagrams_used: 2,
          input_tokens: '80',
          output_tokens: '20',
          total_tokens: '100',
        },
      ],
    });

    await expect(
      service.usage({ ip: '192.0.2.10', headers: {} }),
    ).resolves.toMatchObject({
      signed_in: false,
      guest_diagrams_used: 2,
      guest_diagram_limit: 3,
      total_tokens: '100',
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('ip_address = $1'),
      ['192.0.2.10'],
    );
  });

  it('searches and paginates conversation titles and messages for the signed-in user', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 14 }] })
      .mockResolvedValueOnce({
        rows: [{ id: 'conversation-id', title: 'Release planning' }],
      });

    await expect(
      service.search(
        {
          auth: {
            userId: 'current-user',
            sessionId: 'active-session',
            email: 'user@example.com',
          },
          headers: {},
        },
        ' release ',
        2,
        10,
      ),
    ).resolves.toEqual({
      items: [{ id: 'conversation-id', title: 'Release planning' }],
      total: 14,
      page: 2,
      pageSize: 10,
    });

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('position(lower($2) in lower(s.title))'),
      ['current-user', 'release'],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('LIMIT $3 OFFSET $4'),
      ['current-user', 'release', 10, 10],
    );
  });

  it('clamps history page size to the server maximum', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      service.search(
        {
          auth: {
            userId: 'current-user',
            sessionId: 'active-session',
            email: 'user@example.com',
          },
          headers: {},
        },
        '',
        0,
        100,
      ),
    ).resolves.toMatchObject({
      page: 1,
      pageSize: 50,
    });
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('LIMIT $3 OFFSET $4'),
      ['current-user', '', 50, 0],
    );
  });

  it('marks a conversation deleted, removes its content, and preserves lifetime usage', async () => {
    query.mockResolvedValueOnce({ rows: [{ user_id: 'current-user' }] });
    clientQuery.mockImplementation(async (sql: string) => {
      if (sql.includes('UPDATE inline_sessions')) {
        return {
          rows: [{ id: 'conversation-id', user_id: 'current-user' }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    });

    await expect(
      service.delete('conversation-id', {
        auth: {
          userId: 'current-user',
          sessionId: 'active-session',
          email: 'user@example.com',
        },
        headers: {},
      }),
    ).resolves.toEqual({ deleted: 1 });

    expect(
      clientQuery.mock.calls.some(([sql]) =>
        String(sql).includes('SET deleted_at = now()'),
      ),
    ).toBe(true);
    for (const table of ['messages', 'scripts']) {
      expect(
        clientQuery.mock.calls.some(([sql]) =>
          String(sql).includes(`DELETE FROM ${table}`),
        ),
      ).toBe(true);
    }
    expect(
      clientQuery.mock.calls.some(([sql]) =>
        String(sql).includes('DELETE FROM token_consumption'),
      ),
    ).toBe(false);
    expect(release).toHaveBeenCalledOnce();
  });
});
