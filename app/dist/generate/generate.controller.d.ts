import { GenerateDto } from './generate.dto';
import { GenerateService } from './generate.service';
export declare class GenerateController {
    private readonly generateService;
    constructor(generateService: GenerateService);
    generate(dto: GenerateDto): Promise<import("./generate.service").GenerateResult>;
}
