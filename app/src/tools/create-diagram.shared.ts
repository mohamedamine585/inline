import { Type } from '@google/genai';
import type { FunctionCall } from '@google/genai';
import type { ScriptsDataService } from './scripts-data.service';
import type { GenerateToolResponse } from './tool.types';

export type DiagramType = 'class' | 'activity';

export function createDiagramDeclaration(diagramType: DiagramType) {
  return {
    name:
      diagramType === 'class'
        ? 'create_class_diagram'
        : 'create_activity_diagram',
    description: `Create a new ${diagramType} diagram from the provided description.`,
    parameters: {
      type: Type.OBJECT,
      properties: {
        diagramName: {
          type: Type.STRING,
          description: 'The diagramName of the new class diagram to create.',
        },
        content: {
          type: Type.STRING,
          description: 'The content of the new class diagram to create.',
        },
      },
    },
  };
}

export async function executeCreateDiagram(
  scripts: ScriptsDataService,
  diagramType: DiagramType,
  call: FunctionCall,
  sessionId: string,
): Promise<GenerateToolResponse> {
  const diagramName = call.args?.['diagramName'];
  const content = call.args?.['content'];
  if (typeof diagramName !== 'string' || typeof content !== 'string') {
    return { error: 'diagramName and content must be strings.' };
  }
  const newVersion = await scripts.insertScript({
    sessionId,
    diagramType,
    prompt: content.slice(0, 160),
    source: content,
  });
  return {
    output: {
      diagram_name: `${diagramType}_diagram.inline.yml_V${newVersion}`,
      version: newVersion,
      diagram_type: diagramType,
    },
  };
}
