import { Injectable } from '@nestjs/common';
import { render } from 'inline-diagrams';

export interface RenderDiagnostic {
  severity: 'error' | 'warning' | 'info';
  message: string;
  code?: string;
  line?: number;
  col?: number;
}

export interface RenderOutput {
  svg: string | null;
  diagnostics: RenderDiagnostic[];
}

@Injectable()
export class RenderService {
  // ADAPT THIS METHOD to the real return shape of the engine's render().
  async render(source: string): Promise<RenderOutput> {
    try {
      const result: any = await render(source);
      return {
        svg: result.svg ?? null,
        diagnostics: result.diagnostics ?? [],
      };
    } catch (e) {
      return {
        svg: null,
        diagnostics: [{ severity: 'error', message: (e as Error).message }],
      };
    }
  }
}