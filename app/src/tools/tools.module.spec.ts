import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from '@google/genai';
import type { FunctionDeclaration } from '@google/genai';
import { DatabaseModule } from '../database/database.module';
import { DatabaseService } from '../database/database.service';
import { ToolRegistryService } from './tool-registry.service';
import { ToolsModule } from './tools.module';
import type { GenerateTool } from './tool.types';

/** A tool defined by a consumer of ToolsModule, without touching the registry. */
@Injectable()
class ShoutTool implements GenerateTool {
  readonly declaration: FunctionDeclaration = {
    name: 'shout',
    description: 'Shouts the supplied text back in upper case.',
    parameters: {
      type: Type.OBJECT,
      properties: { text: { type: Type.STRING } },
    },
  };

  async execute(call: { args?: Record<string, unknown> }) {
    const text = call.args?.['text'];
    return {
      output: { text: typeof text === 'string' ? text.toUpperCase() : '' },
    };
  }
}

describe('ToolsModule (pluggable)', () => {
  it('registers the built-in tools by default', async () => {
    const module = await Test.createTestingModule({
      imports: [DatabaseModule, ToolsModule.forRoot()],
    })
      .overrideProvider(DatabaseService)
      .useValue({ inline: { query: vi.fn() } })
      .compile();
    try {
      const registry = module.get(ToolRegistryService);

      expect(registry.names()).toEqual([
        'create_class_diagram',
        'create_activity_diagram',
        'list_diagrams',
        'list_versions',
        'pick_version',
      ]);
    } finally {
      await module.close();
    }
  });

  it('exposes only custom tools when built-ins are disabled', async () => {
    const module = await Test.createTestingModule({
      imports: [
        ToolsModule.forRoot({ includeBuiltins: false, tools: [ShoutTool] }),
      ],
    }).compile();
    try {
      const registry = module.get(ToolRegistryService);

      expect(registry.names()).toEqual(['shout']);
      await expect(
        registry.execute(
          { name: 'shout', args: { text: 'hello' } },
          { sessionId: 'session-1' },
        ),
      ).resolves.toMatchObject({
        functionResponse: { response: { output: { text: 'HELLO' } } },
      });
    } finally {
      await module.close();
    }
  });

  it('appends custom tools after the built-ins', async () => {
    const module = await Test.createTestingModule({
      imports: [DatabaseModule, ToolsModule.forRoot({ tools: [ShoutTool] })],
    })
      .overrideProvider(DatabaseService)
      .useValue({ inline: { query: vi.fn() } })
      .compile();
    try {
      const registry = module.get(ToolRegistryService);

      expect(registry.names()).toEqual([
        'create_class_diagram',
        'create_activity_diagram',
        'list_diagrams',
        'list_versions',
        'pick_version',
        'shout',
      ]);
    } finally {
      await module.close();
    }
  });
});
