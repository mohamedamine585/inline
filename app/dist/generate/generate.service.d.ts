import { ConfigService } from '@nestjs/config';
import { ToolRegistryService } from '../tools/tool-registry.service';
import { RenderService, RenderDiagnostic } from '../render/render.service';
export type GenerateResult = {
    outcome: 'diagram';
    yaml: string;
    diagnostics: RenderDiagnostic[];
    attempts: number;
    tokenUsage: TokenUsage;
} | {
    outcome: 'out_of_scope';
    message: string;
    attempts: number;
    tokenUsage: TokenUsage;
};
export interface TokenUsage {
    model: string;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
}
export declare function outOfScopeMessage(text: string): string | undefined;
export declare function generationRequest(prompt: string, currentSource?: string, repair?: {
    previousYaml: string;
    diagnostics: RenderDiagnostic[];
}): string;
export declare class GenerateService {
    private readonly renderer;
    private readonly tools;
    private readonly client;
    private readonly model;
    constructor(renderer: RenderService, cfg: ConfigService, tools: ToolRegistryService);
    generate(prompt: string, type: 'class' | 'activity', currentSource?: string, sessionId?: string, currentVersion?: number): Promise<GenerateResult>;
    private generateWithTools;
    private extractYaml;
}
