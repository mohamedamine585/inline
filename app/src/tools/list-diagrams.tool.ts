import { Injectable } from '@nestjs/common';
import { Type } from '@google/genai';
import type { FunctionCall } from '@google/genai';
import { ScriptsDataService } from './scripts-data.service';
import type {
  GenerateTool,
  GenerateToolContext,
  GenerateToolResponse,
} from './tool.types';

/** Lists saved diagrams for the current conversation. */
@Injectable()
export class ListDiagramsTool implements GenerateTool {
  readonly declaration = {
    name: 'list_diagrams',
    description: 'List saved diagrams for the current conversation.',
    parameters: { type: Type.OBJECT, properties: {} },
  };

  constructor(private readonly scripts: ScriptsDataService) {}

  async execute(
    _call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    const rows = await this.scripts.listDiagrams(context.sessionId);
    return {
      output: {
        diagrams: rows.map((script) => ({
          diagram_name: script.diagram_name,
          version: script.version,
          diagram_type: script.diagram_type,
          prompt: script.prompt.slice(0, 160),
          created_at: script.created_at,
        })),
      },
    };
  }
}
