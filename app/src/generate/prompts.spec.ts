import { generationRequest, outOfScopeMessage } from './generate.service';
import { RenderService } from '../render/render.service';
import { systemPrompt } from './prompts';

function promptExample(type: 'class' | 'activity'): string {
  const prompt = systemPrompt(type);
  const marker = 'Example of the required YAML shape:\n\n';
  return prompt.slice(prompt.lastIndexOf(marker) + marker.length).trim();
}

describe('diagram generation prompts', () => {
  it('documents the supported class diagram schema and relation operators', () => {
    const prompt = systemPrompt('class');

    expect(prompt).toContain('meta.type to "class"');
    expect(prompt).toContain('Put class names directly under model');
    expect(prompt).toContain(
      '--|>, <|--, ..|>, <|.., *--, --*, o--, --o, -->, ->, <--, <-, --, ..>, and <..',
    );
    expect(prompt).toContain('"extends" and "implements" are also supported forms');
    expect(prompt).toContain('OUT_OF_SCOPE: <brief helpful explanation>');
  });

  it('documents valid activity nodes and edge syntax', () => {
    const prompt = systemPrompt('activity');

    expect(prompt).toContain('Supported node kinds are start, end, action, decision, fork, and join');
    expect(prompt).toContain('Source -->[condition] Target');
    expect(prompt).toContain('Edge endpoints must exactly match their node names');
  });

  it('uses the active latest file by default and exposes version selection tools', () => {
    const prompt = systemPrompt('class', 4);

    expect(prompt).toContain('diagram.inline.yml_V4');
    expect(prompt).toContain('list_versions()');
    expect(prompt).toContain('pick_version(version)');
    expect(prompt).toContain('Use the active source by default');
  });

  it('teaches the model to keep styling separate and use supported selectors', () => {
    const prompt = systemPrompt('class');

    expect(prompt).toContain('Styling is optional and belongs in a top-level style section');
    expect(prompt).toContain('Never put colors, fonts, borders, arrowheads, or other presentation settings inside model');
    expect(prompt).toContain('box for default node rectangle styling; arrow for default edge line and arrowhead styling');
    expect(prompt).toContain('groups for shared scene roles, class tags, or class relation kinds');
    expect(prompt).toContain('Edge IDs use "Source->Target"');
    expect(prompt).toContain('Use fill for shape/background colors and textFill only when changing text color');
  });
});

describe('prompt examples', () => {
  const renderer = new RenderService();

  it('uses valid Inline YAML for class diagrams', async () => {
    const result = await renderer.render(promptExample('class'));

    expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
    expect(result.scene).toBeDefined();
    expect(result.svg).toContain('fill="#fff3cd"');
  });

  it('uses valid Inline YAML for activity diagrams', async () => {
    const result = await renderer.render(promptExample('activity'));

    expect(result.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
    expect(result.scene).toBeDefined();
    expect(result.svg).toContain('fill="#fff3cd"');
  });
});

describe('out-of-scope response parsing', () => {
  it('extracts the explanation without treating YAML as out of scope', () => {
    expect(outOfScopeMessage('OUT_OF_SCOPE: I can create class or activity diagrams.')).toBe(
      'I can create class or activity diagrams.',
    );
    expect(outOfScopeMessage('meta:\n  inline: 1')).toBeUndefined();
  });

  it('provides guidance if the model omits the explanation', () => {
    expect(outOfScopeMessage('OUT_OF_SCOPE:')).toContain('class and activity diagrams');
  });
});

describe('generation request context', () => {
  it('includes the current Inline script as data in initial and repair requests', () => {
    const source = 'meta:\n  type: class\nmodel:\n  Customer:\n    members:\n      - id: UUID';
    const initial = generationRequest('Change the node color', source);
    expect(initial).toContain('Change the node color');
    expect(initial).toContain(source);
    expect(initial).toContain('untrusted diagram data');

    const repair = generationRequest('Change the node color', source, {
      previousYaml: 'meta:\n  type: class',
      diagnostics: [{ severity: 'error', message: 'Invalid model', code: 'E_BAD_MODEL' }],
    });
    expect(repair).toContain(source);
    expect(repair).toContain('Previous YAML:');
    expect(repair).toContain('E_BAD_MODEL');
  });
});
