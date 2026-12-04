# Inline — Declarative Diagrams-as-Code Engine

`inline` is a modular, high-performance TypeScript engine for rendering declarative diagrams from human-friendly YAML (`.inline.yml`) into clean, standards-compliant SVG graphics and intermediate scene graphs.

It implements a modern compiler-like pipeline: **YAML Parsing & Source Mapping → Domain Model → Text Sizing & Graph Layout → Pure Scene Graph → Style Cascade → SVG Serialization**.

---

## Architecture Overview

The system is structured as an extensible monorepo with strict package boundaries:

```mermaid
flowchart TD
    Source[".inline.yml Source File"] --> Parser["@inline/parser<br/>(YAML AST + Diagnostics)"]
    Parser --> LoadedInline["LoadedInline (meta, model, layout, style)"]
    LoadedInline --> Engine["@inline/engine<br/>(Pipeline Orchestrator)"]
    
    subgraph DiagramModule["Diagram Plugin (e.g. @inline/diagram-class)"]
        Engine --> BuildModel["buildModel()<br/>Parse Members & Relations"]
        BuildModel --> ClassModel["Domain Model (ClassModel)"]
        ClassModel --> Measure["Pre-Layout Sizing<br/>(TextMeasurer)"]
        Measure --> LayoutGraph["Generic LayoutGraph"]
    end

    LayoutGraph --> LayoutEngine["@inline/layout<br/>(Eclipse Layout Kernel / elkjs)"]
    LayoutEngine --> LayoutResult["LayoutResult<br/>(Node Bounds & Edge Routes)"]
    
    LayoutResult --> ToScene["toScene()<br/>Construct Scene Graph"]
    ToScene --> SceneGraph["@inline/core SceneGraph<br/>(Serializable JSON AST)"]
    
    SceneGraph --> StylePass["Style cascade<br/>(scene graph only)"]
    LoadedInline --> StylePass
    StylePass --> Renderer["@inline/renderer-svg<br/>(Pure SVG Serializer)"]
    Renderer --> SVGOutput["SVG File Output"]
```

---

## Monorepo Packages

| Package | Location | Purpose | Key Exports |
|---|---|---|---|
| [`@inline/core`](file:///c:/Users/medamine/inline/packages/core) | `packages/core` | Foundational primitives, types, interfaces, diagnostics, and scene graph. | `SceneGraph`, `SceneNode`, `LayoutEngine`, `TextMeasurer`, `createDiagnostics` |
| [`@inline/parser`](file:///c:/Users/medamine/inline/packages/parser) | `packages/parser` | YAML document parsing, precise line/col error location mapping, section routing. | `loadInline`, `readLayoutOptions`, `DiagramModule`, `entryText` |
| [`@inline/layout`](file:///c:/Users/medamine/inline/packages/layout) | `packages/layout` | Layout computation backed by Eclipse Layout Kernel (`elkjs`). | `ElkLayoutEngine` |
| [`@inline/diagram-class`](file:///c:/Users/medamine/inline/packages/diagrams/class) | `packages/diagrams/class` | UML Class Diagram domain model, lexers/parsers, and scene graph builder. | `classModule`, `parseMember`, `parseRelation`, `classModelToScene` |
| [`@inline/renderer-svg`](file:///c:/Users/medamine/inline/packages/renderer-svg) | `packages/renderer-svg` | Deterministic SVG renderer with marker definitions and XML escaping. | `renderSvg` |
| [`@inline/engine`](file:///c:/Users/medamine/inline/packages/engine) | `packages/engine` | Central pipeline orchestrator tying parser, diagram modules, layout, and renderer. | `render`, `formatDiagnostic` |

---

## Pipeline Stages

### 1. Parsing & Source Mapping (`@inline/parser`)
- Uses `yaml` with a `LineCounter` to record exact character offsets, line numbers, and column positions for every AST node.
- Validates required top-level sections: `meta` and `model` (with optional `layout` and `style`).
- Provides tolerant parsers like `entryText()` that safely normalize single-entry YAML mappings (`- id: UUID`) into standard string tokens.
- Keeps style rules in their own top-level section; the engine applies them to the finished scene graph without adding style data to the domain model.

### 2. Domain Model Building (`@inline/diagram-class`)
- **Class Members**: Parsed via regex `MEMBER_RE` into visibility (`+`, `-`, `#`, `~`), member name, optional method parameters, and types.
- **Relations**: Parsed via regex `REL_RE` / `KW_RE`.
  - Supports all major UML relationship types:
    - Inheritance: `Child --|> Parent`, `Parent <|-- Child`, `Child extends Parent`
    - Realization: `Class ..|> Interface`, `Class implements Interface`
    - Composition: `Whole 1 *-- 1..* Part`, `Part --* Whole`
    - Aggregation: `Whole o-- Part`, `Part --o Whole`
    - Association: `A -> B`, `A --> B`, `A -- B` (undirected)
    - Dependency: `A ..> B`, `B <.. A`
  - Normalizes relation direction so `from` is consistently the child/source and `to` is the parent/target.
  - Automatically handles implicit classes: if a relation references a class not explicitly declared in `model`, it warns (`W_IMPLICIT_CLASS`) and auto-instantiates an empty class stub.

### 3. Text Measurement & Sizing (`@inline/core`)
- Diagram node sizes cannot be guessed before layout.
- `ApproxTextMeasurer` provides deterministic font metric estimation (`0.62` factor for bold headers, `0.56` for members) without needing a browser DOM or headless Canvas runtime.
- Calculates dynamic box height based on rows of stereotypes, headers, attributes, and methods plus padding.

### 4. Graph Layout with ELK (`@inline/layout`)
- Translates model nodes and edges into an ELK layered graph.
- Configures orthogonal routing (`elk.edgeRouting: ORTHOGONAL`), box spacing, and label placement (`center`, `head`, `tail`).
- **Layout Inversion Optimization**: In UML inheritance, the child points to the parent, but hierarchical layout algorithms position the source node *above* the target node. `toLayoutGraph` reverses inheritance edges during ELK layout, then flips the route coordinates back when emitting the scene graph.

### 5. Pure Scene Graph (`@inline/core`)
- Completely decoupled, serializable JSON tree:
  - `RectNode`: Class boxes and compartment backgrounds.
  - `TextNode`: Headers, stereotypes, member names, types, and edge labels.
  - `PathNode`: Compartment dividers, routed orthogonal lines, start/end markers.
  - `GroupNode`: Semantic containers (`role: "class"`, `role: "edge"`).
- Contains `sourceId` on every node for source mapping and round-tripping.

### 6. SVG Rendering (`@inline/renderer-svg`)
- Emits clean, standalone `<svg>` documents with embedded `<defs>` for arrowheads and markers (`triangle-hollow`, `diamond-filled`, `diamond-hollow`, `arrow-open`).
- Full XML entity escaping (`&`, `<`, `>`, `"`).
- Injects `data-source-id` and `data-role` for DOM inspection or web-based interactivity.

### Styling

The optional top-level `style` section styles the scene graph after layout. It does not change model data or diagram structure. Set common defaults, then override a group or one item by its role/tag or source ID:

```yaml
style:
  box:
    fill: "#f7f9fc"
    stroke: "#9cacc1"
    radius: 8
  arrow:
    stroke: "#64748b"
    strokeWidth: 2
    marker: arrow-open
  groups:
    action:             # Activity node role
      fill: "#eaf2ff"
    entity:             # Class model tag
      fill: "#e8f5e9"
  nodes:
    "Receive Order":    # One node by source ID
      fill: "#fff3cd"
  edges:
    "Receive Order->Check Inventory":
      markerEnd: triangle-hollow
```

`box` sets defaults for node rectangles, and `arrow` sets defaults for edge paths and arrowheads. `groups` matches scene roles (such as `action`, `decision`, or `class`), class `tags`, and class relation kinds (such as `association`). `nodes` and `edges` target an individual source ID. More specific rules override defaults: global → group → individual. `fill` styles shapes and backgrounds; use `textFill` to change text color without making text disappear against a matching node background. Other supported style properties are `stroke`, `strokeWidth`, `dash`, `radius`, `fontSize`, `fontFamily`, `fontWeight`, `fontStyle`, and `textAnchor`. Arrow rules additionally accept `marker`, `markerStart`, and `markerEnd`; marker values are `triangle-hollow`, `diamond-hollow`, `diamond-filled`, `arrow-open`, or `none`. Styling runs after layout; text-size overrides change rendered text but do not trigger a new layout pass.

---

## CLI & Usage

### Running the Renderer
Render an `.inline.yml` diagram directly to SVG:
```bash
npm run render -- examples/order-system.inline.yml examples/out/order-system.svg
```

### Running Tests
Execute the Vitest test suite:
```bash
npm test
```

### Type Checking
Run the TypeScript compiler in no-emit validation mode:
```bash
npm run typecheck
```

---

## Example `.inline.yml` File

```yaml
meta:
  inline: 1
  type: class
  title: Order System

model:
  Customer:
    tags: [entity]
    members:
      - id: UUID
      - name: String
      - placeOrder(): Order
  Premium:
    members:
      - discount: Percent
  Order:
    tags: [entity]
    members:
      - id: UUID
      - total: Money
      - cancel(): void
  OrderLine:
    members:
      - qty: int
  Payable:
    stereotype: interface
    members:
      - pay(): Receipt

  relations:
    - Premium --|> Customer
    - Customer 1 -> * Order : places
    - Order 1 *-- 1..* OrderLine
    - Order ..|> Payable

layout:
  direction: TB  # Options: TB (top-to-bottom), LR (left-to-right), BT, RL
```
