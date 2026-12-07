import { Type } from '@google/genai';
import type { FunctionCall } from '@google/genai';
import { ToolRegistryService } from './tool-registry.service';
import type {
  GenerateTool,
  GenerateToolContext,
  GenerateToolResponse,
} from './tool.types';

const echoTool: GenerateTool = {
  declaration: {
    name: 'echo',
    description: 'Echoes the supplied text back.',
    parameters: {
      type: Type.OBJECT,
      properties: { text: { type: Type.STRING } },
      required: ['text'],
    },
  },
  async execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    return {
      output: { text: call.args?.['text'], sessionId: context.sessionId },
    };
  },
};

describe('ToolRegistryService', () => {
  it('advertises declarations in registration order', () => {
    const registry = new ToolRegistryService([echoTool]);

    expect(registry.declarations().map(({ name }) => name)).toEqual(['echo']);
    expect(registry.names()).toEqual(['echo']);
    expect(registry.has('echo')).toBe(true);
    expect(registry.has('missing')).toBe(false);
  });

  it('dispatches a call to its tool and wraps the response as a part', async () => {
    const registry = new ToolRegistryService([echoTool]);

    await expect(
      registry.execute(
        { name: 'echo', id: 'call-1', args: { text: 'hello' } },
        { sessionId: 'session-1' },
      ),
    ).resolves.toEqual({
      functionResponse: {
        name: 'echo',
        id: 'call-1',
        response: { output: { text: 'hello', sessionId: 'session-1' } },
      },
    });
  });

  it('rejects unnamed and unsupported calls', async () => {
    const registry = new ToolRegistryService([echoTool]);

    await expect(
      registry.execute({}, { sessionId: 'session-1' }),
    ).rejects.toThrow('without a name');
    await expect(
      registry.execute({ name: 'missing' }, { sessionId: 'session-1' }),
    ).rejects.toThrow('unsupported version tool "missing"');
  });

  it('rejects duplicate tool names at startup', () => {
    expect(() => new ToolRegistryService([echoTool, echoTool])).toThrow(
      'Duplicate generate tool declaration: "echo"',
    );
  });

  it('can be built with no tools', () => {
    const registry = new ToolRegistryService(undefined);

    expect(registry.declarations()).toEqual([]);
    expect(registry.has('echo')).toBe(false);
  });
});
