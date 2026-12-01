import { ConfigService } from '@nestjs/config';
import { RenderService, RenderDiagnostic } from '../render/render.service';
export declare class GenerateService {
    private readonly renderer;
    private readonly client;
    private readonly model;
    constructor(renderer: RenderService, cfg: ConfigService);
    generate(prompt: string, type: 'class' | 'activity'): Promise<{
        yaml: string;
        diagnostics: RenderDiagnostic[];
        attempts: number;
    }>;
    private extractYaml;
}
