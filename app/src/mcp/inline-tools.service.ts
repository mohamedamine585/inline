import { Injectable } from '@nestjs/common';
import { Prompt, Resource, Tool } from '@nestjs/mcp';
import { formatDiagnostic, listModuleTypes, render } from 'inline-diagrams';
import * as z from 'zod';

/** Minimum `meta.inline` format version required by each diagram type. */
const FORMAT_VERSIONS: Record<string, number> = { class: 1, activity: 1, usecase: 2 };

const SYNTAX: Record<string, string> = {
  class: `Class diagram (meta.inline: 1)
model:
  ClassName:
    tags: [entity]              # optional style groups
    stereotype: interface       # optional («interface», «abstract», …)
    members:
      - "+ id: UUID"            # attribute
      - "+ placeOrder(): Order" # method
  relations:
    - Child --|> Parent         # inheritance
    - Account ..|> Payable      # realization
    - Bank 1 *-- * Branch      # composition
    - Customer 1 o-- * Account # aggregation
    - Customer 1 -> * Order : places  # association with multiplicities
    - Payment ..> Transaction  # dependency
layout:
  direction: TB                # TB, LR, BT, RL
  parent-child-layout: TB      # optional hierarchy orientation`,
  activity: `Activity diagram (meta.inline: 1)
model:
  nodes:
    - start
    - action: Receive Order
    - decision: In Stock?
    - fork: Split work            # parallel split
    - join: Merge work           # parallel merge
    - end: Completed
  edges:
    - start --> Receive Order
    - In Stock? -->[yes] Ship Order
    - In Stock? -->[no] Reorder Stock
    - Reorder Stock --> Receive Order   # loop
layout:
  direction: TB`,
  usecase: `Use case diagram (meta.inline: 2)
model:
  system: Online Shop              # optional system boundary
  actors: [Customer, Administrator]
  usecases: [Browse catalog, Place order, Pay]
  components: [Payment Gateway]    # third-party systems, drawn right
  relations:
    - Customer --> Browse catalog
    - Customer -- Place order      # undirected association
    - Place order ..> Pay : include
    - Express checkout ..> Place order : extend
    - Administrator --|> Customer  # generalization
layout:
  direction: LR
  parent-child-layout: LR`,
};

const EXAMPLES: Record<string, string> = {
  class: `meta:
  inline: 1
  type: class
  title: Library

model:
  Book:
    members:
      - "+ isbn: ISBN"
      - "+ title: String"
  Member:
    members:
      - "+ id: UUID"
  Loan:
    members:
      - "+ dueAt: Date"
  relations:
    - Member 1 -> * Loan : borrows
    - Loan *-- 1 Book

layout:
  direction: TB`,
  activity: `meta:
  inline: 1
  type: activity
  title: Review

model:
  nodes:
    - start
    - action: Submit document
    - decision: Approved?
    - action: Publish
    - action: Revise
    - end
  edges:
    - start --> Submit document
    - Submit document --> Approved?
    - Approved? -->[yes] Publish
    - Approved? -->[no] Revise
    - Revise --> Submit document
    - Publish --> end

layout:
  direction: TB`,
  usecase: `meta:
  inline: 2
  type: usecase
  title: Shop

model:
  system: Shop
  actors: [Customer]
  usecases: [Browse catalog, Pay]
  components: [Payment Gateway]
  relations:
    - Customer --> Browse catalog
    - Customer --> Pay
    - Pay --> Payment Gateway

layout:
  direction: LR`,
};

const SYNTAX_ALL = Object.values(SYNTAX).join('\n\n');
const DIAGRAM_TYPES = ['class', 'activity', 'usecase'] as const;

/**
 * MCP tools that let any AI agent author, validate, and render Inline diagrams.
 * The methods are plain functions, so they are also unit-testable without the
 * MCP transport.
 */
@Injectable()
export class InlineToolsService {
  @Tool({
    name: 'inline_list_diagram_types',
    description: 'List the diagram types Inline supports and the meta.inline format version each requires.',
    annotations: { readOnlyHint: true },
  })
  listDiagramTypes() {
    return {
      types: listModuleTypes().map((type) => ({
        type,
        minFormatVersion: FORMAT_VERSIONS[type] ?? 1,
      })),
    };
  }

  @Tool({
    name: 'inline_syntax_reference',
    description:
      'Get the Inline YAML syntax for class, activity, or use case diagrams. Call this before writing a diagram.',
    inputSchema: z.object({
      type: z.enum(DIAGRAM_TYPES).optional().describe('Diagram type; omit for every reference'),
    }),
    annotations: { readOnlyHint: true },
  })
  syntaxReference({ type }: { type?: (typeof DIAGRAM_TYPES)[number] }) {
    return type ? SYNTAX[type]! : SYNTAX_ALL;
  }

  @Tool({
    name: 'inline_example',
    description: 'Get a small, valid Inline YAML example for a diagram type.',
    inputSchema: z.object({
      type: z.enum(DIAGRAM_TYPES).describe('Diagram type'),
    }),
    annotations: { readOnlyHint: true },
  })
  example({ type }: { type: (typeof DIAGRAM_TYPES)[number] }) {
    return EXAMPLES[type]!;
  }

  @Tool({
    name: 'inline_validate',
    description:
      'Validate an Inline YAML document and return its diagnostics without rendering. Use after every edit.',
    inputSchema: z.object({
      source: z.string().describe('Complete Inline YAML document'),
    }),
    annotations: { readOnlyHint: true },
  })
  async validate({ source }: { source: string }) {
    const result = await render(source);
    if (result.diagnostics.length === 0) return 'No diagnostics. The document is valid.';
    return result.diagnostics.map((diagnostic) => formatDiagnostic(diagnostic)).join('\n');
  }

  @Tool({
    name: 'inline_render',
    description:
      'Render an Inline YAML document to SVG, to the scene graph JSON, or both. Returns diagnostics when rendering fails.',
    inputSchema: z.object({
      source: z.string().describe('Complete Inline YAML document'),
      format: z
        .enum(['svg', 'scene', 'both'])
        .default('svg')
        .describe('svg for the vector image, scene for layout JSON, both for both'),
    }),
    annotations: { readOnlyHint: true },
  })
  async renderDiagram({ source, format }: { source: string; format: 'svg' | 'scene' | 'both' }) {
    const result = await render(source);
    if (!result.svg || !result.scene) {
      const diagnostics = result.diagnostics.map((diagnostic) => formatDiagnostic(diagnostic)).join('\n');
      return `Render failed:\n${diagnostics || 'Unknown rendering error.'}`;
    }
    if (format === 'svg') return result.svg;
    if (format === 'scene') return JSON.stringify(result.scene, null, 2);
    return `${result.svg}\n\nScene JSON:\n${JSON.stringify(result.scene, null, 2)}`;
  }

  @Resource({
    uri: 'inline://syntax',
    name: 'Inline YAML syntax',
    description: 'Syntax reference for class, activity, and use case diagrams',
    mimeType: 'text/markdown',
  })
  syntaxResource() {
    return SYNTAX_ALL;
  }

  @Prompt({
    name: 'author-inline-diagram',
    description: 'Draft an Inline diagram, validate it, and render it',
    argsSchema: z.object({
      request: z.string().describe('What the diagram should show'),
      type: z.enum(DIAGRAM_TYPES).optional().describe('Preferred diagram type'),
    }),
  })
  authorPrompt({ request, type }: { request: string; type?: (typeof DIAGRAM_TYPES)[number] }) {
    return [
      `Create an Inline diagram for: ${request}`,
      type ? `Use diagram type "${type}".` : 'Choose the most suitable diagram type.',
      'Workflow: call inline_syntax_reference, write the YAML, call inline_validate, fix every error, then call inline_render.',
      'Inline YAML has a meta section (inline version and type), a model section, and an optional layout section.',
      'Return only the final YAML when you are done.',
    ].join('\n');
  }
}
