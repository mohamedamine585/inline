import { Injectable } from '@nestjs/common';
import { Type } from '@google/genai';
import type { FunctionCall } from '@google/genai';
import { ScriptsDataService } from './scripts-data.service';
import type {
  GenerateTool,
  GenerateToolContext,
  GenerateToolResponse,
} from './tool.types';

/** Lists saved diagram source versions for the current conversation, newest first. */
@Injectable()
export class ListVersionsTool implements GenerateTool {
  readonly declaration = {
    name: 'list_versions',
    description:
      'List saved diagram source versions for the current conversation, newest first.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        diagramName: {
          type: Type.STRING,
          description:
            'The diagramName of the saved diagram source version to load.',
        },
      },
    },
  };

  constructor(private readonly scripts: ScriptsDataService) {}

  async execute(
    _call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    const rows = await this.scripts.listVersions(context.sessionId);
    const latestVersion = rows[0]?.version ?? null;
    return {
      output: {
        latest_version: latestVersion,
        versions: rows.map((script) => ({
          diagram_name: `diagram.inline.yml_V${script.version}`,
          version: script.version,
          diagram_type: script.diagram_type,
          prompt: script.prompt.slice(0, 160),
          created_at: script.created_at,
          latest: script.version === latestVersion,
        })),
      },
    };
  }
}
