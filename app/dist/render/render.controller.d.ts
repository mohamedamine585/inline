import { RenderDto } from './render.dto';
import { RenderSceneDto } from './render-scene.dto';
import { RenderService } from './render.service';
export declare class RenderController {
    private readonly renderService;
    constructor(renderService: RenderService);
    render(dto: RenderDto): Promise<import("./render.service").RenderOutput>;
    renderScene(dto: RenderSceneDto): {
        svg: string;
    };
}
