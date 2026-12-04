import type { SceneGraph } from 'inline-diagrams';
export interface RenderDiagnostic {
    severity: 'error' | 'warning' | 'info';
    message: string;
    code?: string;
    line?: number;
    col?: number;
}
export interface RenderOutput {
    svg: string | null;
    scene: SceneGraph | null;
    diagnostics: RenderDiagnostic[];
}
export declare class RenderService {
    render(source: string): Promise<RenderOutput>;
    renderScene(scene: SceneGraph): {
        svg: string;
    };
}
