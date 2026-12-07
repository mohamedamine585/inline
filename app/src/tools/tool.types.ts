import type { FunctionCall, FunctionDeclaration } from '@google/genai';

/**
 * Token under which {@link GenerateTool mounted tool providers are collected.
 * Tools are registered through `ToolsModule.forRoot({ tools: [...] })`; the
 * registry injects every provider bound to this token (in registration order).
 */
export const GENERATE_TOOLS = Symbol('GENERATE_TOOLS');

/** Per-call data handed to a tool when the model invokes it. */
export interface GenerateToolContext {
  sessionId: string;
}

/**
 * The `response` payload returned to the model for one function call, e.g.
 * `{ output: { ... } }` on success or `{ error: '...' }` on a handled failure.
 */
export type GenerateToolResponse = Record<string, unknown>;

/**
 * A single pluggable model-callable tool: the declaration advertised to the
 * model plus the handler executed when the model calls it.
 */
export interface GenerateTool {
  readonly declaration: FunctionDeclaration;
  execute(
    call: FunctionCall,
    context: GenerateToolContext,
  ): Promise<GenerateToolResponse>;
}
