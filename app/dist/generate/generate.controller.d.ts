import { GenerateDto } from './generate.dto';
import { GenerateService } from './generate.service';
export declare class GenerateController {
    private readonly generateService;
    constructor(generateService: GenerateService);
    generate(dto: GenerateDto): Promise<{
        yaml: string;
        diagnostics: import("../render/render.service").RenderDiagnostic[];
        attempts: number;
    }>;
}
