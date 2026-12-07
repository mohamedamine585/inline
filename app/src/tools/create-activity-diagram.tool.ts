import { Injectable } from '@nestjs/common';
import type { FunctionCall } from '@google/genai';
import {
  createDiagramDeclaration,
  executeCreateDiagram,
} from './create-diagram.shared';
import { ScriptsDataService } from './scripts-data.service';
import type {
  GenerateTool,
  GenerateToolContext,
  GenerateToolResponse,
} from './tool.types';

/** Creates a new activity diagram from the provided description. */
@Injectable()
export class CreateActivityDiagramTool implements GenerateTool {
  readonly declaration = createDiagramDeclaration('activity');

  constructor(private readonly scripts: ScriptsDataService) {}

  async execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    return executeCreateDiagram(
      this.scripts,
      'activity',
      call,
      context.sessionId,
    );
  }
}
