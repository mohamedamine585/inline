# inline-diagrams

[![npm version](https://img.shields.io/npm/v/inline-diagrams.svg)](https://www.npmjs.com/package/inline-diagrams)
[![CI/CD](https://github.com/mohamedamine585/inline/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/mohamedamine585/inline/actions/workflows/ci-cd.yml)
[![license](https://img.shields.io/npm/l/inline-diagrams.svg)](https://github.com/mohamedamine585/inline/blob/main/LICENSE)

Declarative diagrams-as-code engine that renders UML **class** and **activity**
diagrams from YAML (`.inline.yml`) to standalone SVG or a serializable JSON
scene graph.

It runs entirely in Node.js or the browser bundle of your choosing — no headless
browser, no Canvas, and no external diagram service. Layout is computed by
[Eclipse Layout Kernel](https://eclipse.dev/elk/) (`elkjs`), text measurement is
deterministic, and the output is plain SVG.

```bash
npm install inline-diagrams
```
## Three pain points it solves

1\. **UML-compliant diagramming.** Write UML class and activity diagrams as small, reviewable YAML documents and generate standards-compliant SVGs without a drawing tool, headless browser, or external diagram service. Class diagrams cover classes, interfaces, members, inheritance, realization, association, aggregation, composition, and dependency. Activity diagrams cover actions, guarded decisions, start/end nodes, forks, and joins.

2\. **Model isolated from style.** The `model` section contains only semantics: classes, members, relations, actions, and decisions. Colours, fonts, spacing, and per-node overrides live in a separate optional `style` section applied after layout. This keeps the model diff-friendly and allows diagrams to be re-themed without modifying their underlying structure.

3\. **Collision-minimizing layout and arrow routing.** Generate clean, readable diagrams with minimal visual collisions between nodes, edges, and arrow paths. Optimize node placement and connector routing to minimize overlapping arrows, edge crossings, and unnecessary intersections, even in dense diagrams with complex relationships.
### Also built in

- **Deterministic output** — no DOM or canvas means the same input produces the
  same SVG on every machine and in CI.
- **Two outputs, one pipeline** — get both the SVG and the intermediate scene
  graph, so you can post-process, inspect, or render it yourself.
- **Pluggable diagram types** — additional formats register through the
  `DiagramModule` API.
- **Source-mapped diagnostics** — parse and validation errors point back to the
  exact line and column in the YAML document.

## Quick start

```ts
import { render } from "inline-diagrams";

const source = `
meta:
  inline: 1
  type: class
  title: Order System

model:
  Customer:
    members:
      - id: UUID
      - name: String
      - placeOrder(): Order
  Order:
    members:
      - id: UUID
      - total: Money

  relations:
    - Customer 1 -> * Order : places
`;

const { svg, scene, diagnostics } = await render(source);

if (diagnostics.length > 0) {
  for (const diagnostic of diagnostics) console.error(diagnostic.message);
} else {
  // svg is a complete <svg> document; scene is a plain JSON scene graph.
}
```

Parse a document without rendering it:

```ts
import { createDiagnostics, loadInline } from "inline-diagrams";

const collector = createDiagnostics();
const loaded = loadInline(source, collector);

if (!loaded) {
  for (const diagnostic of collector.items) console.error(diagnostic.message);
}
```

## Diagram types

| Type | `meta.type` | Format version | Highlights |
| --- | --- | --- | --- |
| UML class | `class` | `1` | Classes, interfaces, members, inheritance, realization, association, aggregation, composition, dependency |
| UML activity | `activity` | `1` | Actions, decisions with guards, start/end, fork/join |
| UML use case | `usecase` | `2` | Actors, use cases, system boundary, components, include, extend, generalization |

Every document needs a `meta` section with `inline` and `type`, plus a `model`
section. Optional `layout` and `style` sections tune the output.

```yaml
meta:
  inline: 1
  type: activity
  title: Order fulfilment

model:
  nodes:
    - start
    - action: Receive order
    - decision: In stock?
    - action: Ship order
    - end: Done

  edges:
    - start --> Receive order
    - Receive order --> In stock?
    - In stock? -->[yes] Ship order
    - In stock? -->[no] Done
    - Ship order --> Done

layout:
  direction: TB
```

## API

| Export | Purpose |
| --- | --- |
| `render(source, options?)` | Parse, validate, lay out, and render a document to SVG. Returns `svg`, `scene`, and `diagnostics`. |
| `loadInline(source, diagnostics)` | Parse and validate a document without rendering. |
| `createDiagnostics()` | Create the diagnostics collector that `loadInline` writes to. |
| `renderSvg(scene)` | Serialize a scene graph to an SVG document. |
| `registerModule(module)` | Register a custom diagram type. |
| `listModuleTypes()` | List the registered diagram types. |
| `formatDiagnostic(diagnostic)` | Format a diagnostic for display. |

Types exported for custom modules and tooling: `SceneGraph`, `SceneNode`,
`EllipseNode`, `Diagnostic`, `DiagramModule`, and `LoadedInline`.

### Custom diagram types

```ts
import { registerModule, type DiagramModule } from "inline-diagrams";

const sequenceModule: DiagramModule<MyModel> = {
  type: "sequence",
  minFormatVersion: 2,
  buildModel(loaded) {
    // validate `loaded.model` and return a domain model, or null
  },
  async toScene(model, env) {
    // use env.measurer, env.layout, env.direction and return a SceneGraph
  },
};

registerModule(sequenceModule);
```

## Styling and layout

`layout.direction` accepts `TB`, `BT`, `LR`, and `RL`.
`layout.parent-child-layout` controls hierarchy orientation independently.

The optional `style` section is applied to the finished scene graph, so it can
target defaults (`box`, `arrow`), groups (`groups`), or individual nodes and
edges by source ID, with the most specific rule winning.

## Requirements

- Node.js 20 or newer (ESM and CommonJS builds are both provided)
- `elkjs` and `yaml` are installed as regular dependencies
- TypeScript types ship with the package

## Links

- [Architecture and full format reference](https://github.com/mohamedamine585/inline/blob/main/engine/README.md)
- [Examples](https://github.com/mohamedamine585/inline/tree/main/engine/examples)
- [Changelog](https://github.com/mohamedamine585/inline/blob/main/CHANGELOG.md)

## License

MIT © Mohamed Amine Tlili
