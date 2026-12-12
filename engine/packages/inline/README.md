# inline-diagrams

Declarative diagrams-as-code engine that renders UML class, activity, and use case
diagrams from YAML (`.inline.yml`) to standalone SVG or a serializable scene graph.

The package bundles the parser, diagram modules, ELK layout, and SVG renderer, so
a single dependency is enough:

```bash
npm install inline-diagrams
```

## Usage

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

### API

| Export | Purpose |
| --- | --- |
| `render(source)` | Parse, validate, lay out, and render a document to SVG. |
| `loadInline(source, diagnostics)` | Parse and validate a document without rendering. |
| `createDiagnostics()` | Create the diagnostics collector that `loadInline` writes to. |
| `renderSvg(scene)` | Serialize a scene graph to an SVG document. |
| `registerModule(module)` | Register a custom diagram type. |
| `listModuleTypes()` | List the registered diagram types. |
| `formatDiagnostic(diagnostic)` | Format a diagnostic for display. |

Types exported for custom modules and tooling: `SceneGraph`, `SceneNode`,
`EllipseNode`, `Diagnostic`, `DiagramModule`, and `LoadedInline`.

## Diagram types

| Type | `meta.type` | Format version |
| --- | --- | --- |
| UML class | `class` | `1` |
| UML activity | `activity` | `1` |
| UML use case | `usecase` | `2` |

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

## Requirements

- Node.js 20 or newer
- `elkjs` and `yaml` are installed as regular dependencies

## Links

- [Format and architecture documentation](https://github.com/mohamedamine585/inline/blob/main/engine/README.md)
- [Examples](https://github.com/mohamedamine585/inline/tree/main/engine/examples)

## License

MIT
