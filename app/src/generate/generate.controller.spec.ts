import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import type { SessionRequest } from '../sessions/session.types';
import { GenerateController } from './generate.controller';
import { GenerateDataService } from './generate-data.service';
import { GenerateService } from './generate.service';

describe('GenerateController guest quota', () => {
  const query = vi.fn();
  const generate = vi.fn().mockResolvedValue({
    outcome: 'out_of_scope',
    message: 'Unsupported request.',
    attempts: 1,
    tokenUsage: {
      model: 'test',
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    },
  });
  const controller = new GenerateController(
    { generate } as unknown as GenerateService,
    new GenerateDataService({
      inline: { query },
    } as unknown as DatabaseService),
  );
  const response = { cookie: vi.fn() };
  const dto = { prompt: 'Create a diagram', type: 'class' as const };

  beforeEach(() => {
    query.mockReset().mockResolvedValue({ rows: [] });
    generate.mockClear();
    response.cookie.mockClear();
  });

  it('does not reserve guest quota for a signed-in user', async () => {
    const request: SessionRequest = {
      ip: '192.0.2.10',
      sessionId: 'active-session',
      auth: {
        userId: 'user-id',
        sessionId: 'active-session',
        email: 'user@example.com',
      },
      headers: {},
    };

    await controller.generate(dto, request, response as unknown as Response);

    expect(
      query.mock.calls.some(([sql]) => String(sql).includes('trial_usage')),
    ).toBe(false);
  });

  it('reserves and releases guest quota using the IP-specific guest counter', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO trial_usage'))
        return { rows: [{ diagrams_used: 1 }] };
      return { rows: [] };
    });
    const request: SessionRequest = { ip: '192.0.2.10', headers: {} };

    await controller.generate(dto, request, response as unknown as Response);

    expect(
      query.mock.calls.some(
        ([sql]) =>
          String(sql).includes('diagrams_used < 3') &&
          String(sql).includes('ON CONFLICT (ip_address)'),
      ),
    ).toBe(true);
    expect(
      query.mock.calls.some(([sql]) =>
        String(sql).includes('SET diagrams_used = GREATEST'),
      ),
    ).toBe(true);
  });

  it('rejects a guest after the IP has reached its three-diagram limit', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('INSERT INTO trial_usage')) return { rows: [] };
      return { rows: [] };
    });
    const request: SessionRequest = { ip: '192.0.2.10', headers: {} };

    await expect(
      controller.generate(dto, request, response as unknown as Response),
    ).rejects.toMatchObject({
      response: 'The free trial allows 3 diagrams per IP address.',
      status: 429,
    });
    expect(generate).not.toHaveBeenCalled();
  });
});
