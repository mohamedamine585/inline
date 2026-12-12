import { Test, type TestingModule } from '@nestjs/testing';
import { McpModule } from '@nestjs/mcp';
import { connectMcpClient } from '@nestjs/mcp/testing';
import type { Client } from '@modelcontextprotocol/client';
import { InlineMcpModule } from './inline-mcp.module';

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

describe('Inline MCP server', () => {
  let moduleRef: TestingModule;
  let client: Client;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        McpModule.forRoot({ name: 'inline-diagrams', version: '0.1.0' }),
        InlineMcpModule,
      ],
    }).compile();
    client = await connectMcpClient(moduleRef);
  });

  afterAll(async () => {
    await client.close();
    await moduleRef.close();
  });

  it('lists the Inline tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining([
        'inline_list_diagram_types',
        'inline_syntax_reference',
        'inline_example',
        'inline_validate',
        'inline_render',
      ]),
    );
  });

  it('validates and renders through the protocol', async () => {
    const validated = await client.callTool({
      name: 'inline_validate',
      arguments: { source: CLASS_SOURCE },
    });
    expect(validated.isError).toBeFalsy();
    expect(validated.content).toEqual([
      { type: 'text', text: expect.stringContaining('valid') },
    ]);

    const rendered = await client.callTool({
      name: 'inline_render',
      arguments: { source: CLASS_SOURCE, format: 'svg' },
    });
    expect(rendered.isError).toBeFalsy();
    expect((rendered.content[0] as { text: string }).text).toContain('<svg');
  });

  it('serves the syntax resource and authoring prompt', async () => {
    const { contents } = await client.readResource({ uri: 'inline://syntax' });
    expect((contents[0] as { text: string }).text).toContain('Class diagram');

    const { messages } = await client.getPrompt({
      name: 'author-inline-diagram',
      arguments: { request: 'A shop checkout' },
    });
    expect(messages[0]?.content).toMatchObject({
      type: 'text',
      text: expect.stringContaining('inline_validate'),
    });
  });
});
