import {
  BadGatewayException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { FunctionCall, FunctionDeclaration, Part } from '@google/genai';
import {
  GENERATE_TOOLS,
  type GenerateTool,
  type GenerateToolContext,
} from './tool.types';

/**
 * The set of tools available to the generate flow. Built once from every
 * provider registered under {@link GENERATE_TOOLS} (see `ToolsModule.forRoot`),
 * so a new tool is added by registering it, never by editing `GenerateService`.
 */
@Injectable()
export class ToolRegistryService {
  private readonly tools: GenerateTool[];
  private readonly toolsByName: ReadonlyMap<string, GenerateTool>;

  constructor(
    @Optional()
    @Inject(GENERATE_TOOLS)
    tools: GenerateTool[] | undefined,
  ) {
    this.tools = [...(tools ?? [])];
    const byName = new Map<string, GenerateTool>();
    for (const tool of this.tools) {
      const name = tool.declaration.name;
      if (!name) {
        throw new Error('Every generate tool must declare a name.');
      }
      if (byName.has(name)) {
        throw new Error(`Duplicate generate tool declaration: "${name}".`);
      }
      byName.set(name, tool);
    }
    this.toolsByName = byName;
  }

  /** Declarations to advertise to the model, in registration order. */
  declarations(): FunctionDeclaration[] {
    return this.tools.map((tool) => tool.declaration);
  }

  names(): string[] {
    return this.tools.map((tool) => tool.declaration.name as string);
  }

  has(name: string): boolean {
    return this.toolsByName.has(name);
  }

  /** Executes one model function call and wraps the result as a response part. */
  async execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<Part> {
    const name = call.name;
    if (!name) {
      throw new BadGatewayException(
        'Gemini returned a version tool call without a name.',
      );
    }
    const tool = this.toolsByName.get(name);
    if (!tool) {
      throw new BadGatewayException(
        `Gemini requested unsupported version tool "${name}".`,
      );
    }
    const response = await tool.execute(call, context);
    return { functionResponse: { name, id: call.id, response } };
  }
}
