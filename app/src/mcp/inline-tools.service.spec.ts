import { describe, expect, it } from 'vitest';
import { InlineToolsService } from './inline-tools.service';

const CLASS_SOURCE = `meta:
  inline: 1
  type: class
model:
  Order:
    members:
      - "+ id: UUID"
  Line:
    members:
      - "+ qty: int"
  relations:
    - Order 1 *-- * Line
`;

describe('InlineToolsService', () => {
  const tools = new InlineToolsService();

  it('lists every diagram type with its format version', () => {
    const result = tools.listDiagramTypes();
    expect(result.types).toEqual([
      { type: 'class', minFormatVersion: 1 },
      { type: 'activity', minFormatVersion: 1 },
      { type: 'usecase', minFormatVersion: 2 },
    ]);
  });

  it('validates a correct document', async () => {
    await expect(tools.validate({ source: CLASS_SOURCE })).resolves.toContain('valid');
  });

  it('returns source-mapped diagnostics for an invalid document', async () => {
    const output = await tools.validate({
      source: CLASS_SOURCE.replace('*--', '==>'),
    });
    expect(output).toContain('E_BAD_RELATION');
    expect(output).toMatch(/input:\d+:\d+/);
  });

  it('renders SVG and scene JSON', async () => {
    const svg = await tools.renderDiagram({ source: CLASS_SOURCE, format: 'svg' });
    expect(svg).toContain('<svg');
    expect(svg).toContain('class:Order');

    const scene = await tools.renderDiagram({ source: CLASS_SOURCE, format: 'scene' });
    expect(JSON.parse(scene)).toMatchObject({ version: 1 });

    const both = await tools.renderDiagram({ source: CLASS_SOURCE, format: 'both' });
    expect(both).toContain('<svg');
    expect(both).toContain('Scene JSON:');
  });

  it('explains a failed render instead of throwing', async () => {
    const output = await tools.renderDiagram({
      source: 'meta:\n  inline: 1\n  type: unknown\nmodel: {}\n',
      format: 'svg',
    });
    expect(output).toContain('Render failed');
    expect(output).toContain('E_UNKNOWN_TYPE');
  });

  it('serves syntax, examples, and the authoring prompt for every type', () => {
    for (const type of ['class', 'activity', 'usecase'] as const) {
      expect(tools.syntaxReference({ type })).toContain(type === 'usecase' ? 'inline: 2' : 'inline: 1');
      expect(tools.example({ type })).toContain('meta:');
    }
    expect(tools.syntaxReference({})).toContain('Use case diagram');
    expect(tools.syntaxResource()).toContain('Class diagram');
    expect(tools.authorPrompt({ request: 'A library system' })).toContain('inline_validate');
  });
});
