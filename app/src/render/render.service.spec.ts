import type { SceneGraph } from 'inline-diagrams';
import { RenderService } from './render.service';

const useCaseScene: SceneGraph = {
  version: 1,
  width: 220,
  height: 120,
  background: '#ffffff',
  root: [
    {
      kind: 'group',
      id: 'usecase:Pay',
      sourceId: 'Pay',
      role: 'usecase',
      label: 'Use case: Pay',
      children: [
        {
          kind: 'ellipse',
          id: 'usecase:Pay:shape',
          sourceId: 'Pay',
          cx: 110,
          cy: 60,
          rx: 70,
          ry: 28,
          style: { fill: '#f3f7fd', stroke: '#91a6c3', strokeWidth: 1.5 },
        },
        {
          kind: 'text',
          id: 'usecase:Pay:label',
          sourceId: 'Pay',
          x: 110,
          y: 65,
          text: 'Pay',
          style: { fill: '#26364a', fontSize: 13, textAnchor: 'middle' },
        },
      ],
    },
  ],
};

describe('RenderService.renderScene', () => {
  it('re-renders a validated use case ellipse scene', () => {
    const service = new RenderService();

    const { svg } = service.renderScene(useCaseScene);

    expect(svg).toContain('<ellipse cx="110" cy="60" rx="70" ry="28"');
    expect(svg).toContain('data-source-id="Pay"');
    expect(svg).toContain('>Pay</text>');
  });
});
