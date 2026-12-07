import { Injectable } from '@nestjs/common';
import { Type } from '@google/genai';
import type { FunctionCall } from '@google/genai';
import { ScriptsDataService } from './scripts-data.service';
import type {
  GenerateTool,
  GenerateToolContext,
  GenerateToolResponse,
} from './tool.types';

/** Loads one saved diagram source version when the user explicitly requests it. */
@Injectable()
export class PickVersionTool implements GenerateTool {
  readonly declaration = {
    name: 'pick_version',
    description:
      'Load a saved diagram source version when the user explicitly requests one.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        version: {
          type: Type.INTEGER,
          description: 'The saved version number to load.',
        },
      },
      required: ['version'],
    },
  };

  constructor(private readonly scripts: ScriptsDataService) {}

  async execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    const requestedVersion = call.args?.['version'];
    if (
      typeof requestedVersion !== 'number' ||
      !Number.isSafeInteger(requestedVersion) ||
      requestedVersion < 1
    ) {
      return { error: 'version must be a positive integer.' };
    }
    const script = await this.scripts.pickVersion(
      context.sessionId,
      requestedVersion,
    );
    return script
      ? {
          output: {
            diagram_name: `diagram.inline.yml_V${script.version}`,
            version: script.version,
            diagram_type: script.diagram_type,
            source: script.source,
          },
        }
      : {
          error: `Version ${requestedVersion} was not found. Use list_versions() to see available versions.`,
        };
  }
}
