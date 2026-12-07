import { ConfigService } from '@nestjs/config';
import { GenerateContentResponse, GoogleGenAI } from '@google/genai';
import type { Part } from '@google/genai';
import { DatabaseService } from '../database/database.service';
import { RenderService } from '../render/render.service';
import { CreateActivityDiagramTool } from '../tools/create-activity-diagram.tool';
import { CreateClassDiagramTool } from '../tools/create-class-diagram.tool';
import { ListDiagramsTool } from '../tools/list-diagrams.tool';
import { ListVersionsTool } from '../tools/list-versions.tool';
import { PickVersionTool } from '../tools/pick-version.tool';
import { ScriptsDataService } from '../tools/scripts-data.service';
import { ToolRegistryService } from '../tools/tool-registry.service';
import { GenerateService } from './generate.service';

function modelResponse(parts: Part[]): GenerateContentResponse {
  const response = new GenerateContentResponse();
  response.candidates = [{ content: { role: 'model', parts } }];
  response.usageMetadata = {
    promptTokenCount: 2,
    candidatesTokenCount: 3,
    totalTokenCount: 5,
  };
  return response;
}

describe('GenerateService version tools', () => {
  it('lists versions and loads only the requested version for the active session', async () => {
    const latestSource = 'meta:\n  inline: 1\n  type: class\n  title: Latest';
    const requestedSource =
      'meta:\n  inline: 1\n  type: class\n  title: Requested';
    const query = vi
      .fn()
      .mockResolvedValueOnce({
        rows: [
          {
            version: 2,
            diagram_type: 'class',
            prompt: 'Latest diagram',
            created_at: '2026-01-02T00:00:00.000Z',
          },
          {
            version: 1,
            diagram_type: 'class',
            prompt: 'Original diagram',
            created_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            version: 1,
            diagram_type: 'class',
            prompt: 'Original diagram',
            created_at: '2026-01-01T00:00:00.000Z',
            source: requestedSource,
          },
        ],
      });
    const database = { inline: { query } } as unknown as DatabaseService;
    const renderer = {
      render: vi.fn().mockResolvedValue({ diagnostics: [] }),
    } as unknown as RenderService;
    const config = {
      get: vi.fn((key: string) =>
        key === 'GEMINI_API_KEY' ? 'test-key' : undefined,
      ),
    } as unknown as ConfigService;
    const scripts = new ScriptsDataService(database);
    const tools = new ToolRegistryService([
      new CreateClassDiagramTool(scripts),
      new CreateActivityDiagramTool(scripts),
      new ListDiagramsTool(scripts),
      new ListVersionsTool(scripts),
      new PickVersionTool(scripts),
    ]);
    const service = new GenerateService(renderer, config, tools);
    const client = new GoogleGenAI({ apiKey: 'test-key' });
    const generateContent = vi
      .spyOn(client.models, 'generateContent')
      .mockResolvedValueOnce(
        modelResponse([{ functionCall: { name: 'list_versions', args: {} } }]),
      )
      .mockResolvedValueOnce(
        modelResponse([
          { functionCall: { name: 'pick_version', args: { version: 1 } } },
        ]),
      )
      .mockResolvedValueOnce(modelResponse([{ text: requestedSource }]));
    Object.defineProperty(service, 'client', { value: client });

    const result = await service.generate(
      'Use version 1 as the starting point.',
      'class',
      latestSource,
      'active-session',
      2,
    );

    expect(result).toMatchObject({ outcome: 'diagram', yaml: requestedSource });
    expect(result.tokenUsage).toMatchObject({
      inputTokens: 6,
      outputTokens: 9,
      totalTokens: 15,
    });
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('ORDER BY version DESC'),
      ['active-session'],
    );
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('version = $2'),
      ['active-session', 1],
    );

    const initialRequest = generateContent.mock.calls[0]?.[0];
    expect(initialRequest?.config?.systemInstruction).toContain(
      'diagram.inline.yml_V2',
    );
    expect(
      initialRequest?.config?.tools?.[0]?.functionDeclarations?.map(
        ({ name }) => name,
      ),
    ).toEqual([
      'create_class_diagram',
      'create_activity_diagram',
      'list_diagrams',
      'list_versions',
      'pick_version',
    ]);

    const pickRequest = generateContent.mock.calls[2]?.[0];
    expect(Array.isArray(pickRequest?.contents)).toBe(true);
    if (Array.isArray(pickRequest?.contents)) {
      expect(pickRequest.contents[4]).toMatchObject({
        role: 'user',
        parts: [
          {
            functionResponse: {
              name: 'pick_version',
              response: {
                output: {
                  diagram_name: 'diagram.inline.yml_V1',
                  source: requestedSource,
                },
              },
            },
          },
        ],
      });
    }
  });
});
