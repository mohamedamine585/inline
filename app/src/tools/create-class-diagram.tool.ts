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

/** Creates a new class diagram from the provided description. */
@Injectable()
export class CreateClassDiagramTool implements GenerateTool {
  readonly declaration = createDiagramDeclaration('class');

  constructor(private readonly scripts: ScriptsDataService) {}

  async execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse> {
    return executeCreateDiagram(this.scripts, 'class', call, context.sessionId);
  }
}
