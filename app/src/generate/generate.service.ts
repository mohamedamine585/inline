import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Anthropic from '@anthropic-ai/sdk';
import { RenderService, RenderDiagnostic } from '../render/render.service';
import { systemPrompt } from './prompts';

const MAX_ATTEMPTS = 3;

@Injectable()
export class GenerateService {
  private readonly client: Anthropic;
  private readonly model: string;

  constructor(
    private readonly renderer: RenderService,
    cfg: ConfigService,
  ) {
    this.client = new Anthropic({ apiKey: cfg.getOrThrow('ANTHROPIC_API_KEY') });
    this.model = cfg.getOrThrow('ANTHROPIC_MODEL');
  }

  async generate(prompt: string, type: 'class' | 'activity') {
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: prompt }];
    let yaml = '';
    let diagnostics: RenderDiagnostic[] = [];

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const res = await this.client.messages.create({
        model: this.model,
        max_tokens: 2000,
        system: systemPrompt(type),
        messages,
      });

      yaml = this.extractYaml(
        res.content.map((b) => (b.type === 'text' ? b.text : '')).join(''),
      );

      ({ diagnostics } = await this.renderer.render(yaml));
      const errors = diagnostics.filter((d) => d.severity === 'error');
      if (errors.length === 0) return { yaml, diagnostics, attempts: attempt };

      messages.push(
        { role: 'assistant', content: yaml },
        {
          role: 'user',
          content: `The YAML has errors. Fix them and return only the corrected YAML.\n${JSON.stringify(errors)}`,
        },
      );
    }

    return { yaml, diagnostics, attempts: MAX_ATTEMPTS };
  }

  private extractYaml(text: string): string {
    const fenced = text.match(/```(?:ya?ml)?\s*([\s\S]*?)```/);
    return (fenced ? fenced[1] : text).trim();
  }
}