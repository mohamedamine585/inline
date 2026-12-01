import { RenderDto } from './render.dto';
import { RenderService } from './render.service';
export declare class RenderController {
    private readonly renderService;
    constructor(renderService: RenderService);
    render(dto: RenderDto): Promise<import("./render.service").RenderOutput>;
}
