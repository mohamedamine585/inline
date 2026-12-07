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
    
    subgraph DiagramModule["Diagram Plugin (class, activity, usecase)"]
        Engine --> BuildModel["buildModel()<br/>Parse Model"]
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
| [`@inline/diagram-activity`](file:///c:/Users/medamine/inline/packages/diagrams/activity) | `packages/diagrams/activity` | UML Activity Diagram domain model and scene graph builder. | `activityModule`, `activityModelToScene` |
| [`@inline/diagram-usecase`](file:///c:/Users/medamine/inline/packages/diagrams/usecase) | `packages/diagrams/usecase` | UML Use Case Diagram domain model, relationship grammar, and scene graph builder. | `useCaseModule`, `parseUseCaseRelation`, `useCaseModelToScene` |
| [`@inline/renderer-svg`](file:///c:/Users/medamine/inline/packages/renderer-svg) | `packages/renderer-svg` | Deterministic SVG renderer with marker definitions and XML escaping. | `renderSvg` |
| [`@inline/engine`](file:///c:/Users/medamine/inline/packages/engine) | `packages/engine` | Central pipeline orchestrator tying parser, diagram modules, layout, and renderer. | `render`, `formatDiagnostic` |

---

## Pipeline Stages

### 1. Parsing & Source Mapping (`@inline/parser`)
- Uses `yaml` with a `LineCounter` to record exact character offsets, line numbers, and column positions for every AST node.
- Validates required top-level sections: `meta` and `model` (with optional `layout` and `style`).
- Provides tolerant parsers like `entryText()` that safely normalize single-entry YAML mappings (`- id: UUID`) into standard string tokens.
- Keeps style rules in their own top-level section; the engine applies them to the finished scene graph without adding style data to the domain model.

### 2. Domain Model Building (`packages/diagrams/*`)

Each diagram type is a pluggable `DiagramModule` that owns only its own domain model and grammar. Register additional modules with `registerModule()`; the shared pipeline and style cascade stay unchanged.

- **Class diagrams** (`@inline/diagram-class`):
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
- **Activity diagrams** (`@inline/diagram-activity`): named `action` and `decision` nodes plus bare `start`, `end`, `fork`, and `join` markers, connected by guarded `-->` edges.
- **Use case diagrams** (`@inline/diagram-usecase`): actors, use cases, optional third-party components, an optional system boundary, and UML associations, includes, extends, and generalizations. See [Use Case Diagrams (Inline v2)](#use-case-diagrams-inline-v2).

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
  - `RectNode`: Class boxes, compartment backgrounds, and system boundaries.
  - `EllipseNode`: Use case ellipses.
  - `TextNode`: Headers, stereotypes, member names, types, and edge labels.
  - `PathNode`: Compartment dividers, routed orthogonal lines, start/end markers.
  - `GroupNode`: Semantic containers (`role: "class"`, `role: "action"`, `role: "actor"`, `role: "usecase"`, `role: "component"`, `role: "system"`, `role: "edge"`).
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

`box` sets defaults for class and activity rectangles only, so it never leaks into activity start/end circles or use case ellipses; `arrow` sets defaults for edge paths and arrowheads. `groups` matches scene roles (such as `class`, `action`, `decision`, `usecase`, `actor`, or `system`), class `tags`, and relation kinds (such as `association` or `include`). `nodes` and `edges` target an individual source ID. More specific rules override defaults: global → group → individual. `fill` styles shapes and backgrounds; use `textFill` to change text color without making text disappear against a matching node background. Other supported style properties are `stroke`, `strokeWidth`, `dash`, `radius`, `fontSize`, `fontFamily`, `fontWeight`, `fontStyle`, and `textAnchor`. Arrow rules additionally accept `marker`, `markerStart`, and `markerEnd`; marker values are `triangle-hollow`, `diamond-hollow`, `diamond-filled`, `arrow-open`, or `none`. Styling runs after layout; text-size overrides change rendered text but do not trigger a new layout pass.

---

## Use Case Diagrams (Inline v2)

Use case diagrams were introduced in format version 2. A document must declare `meta.inline: 2`; version 1 documents continue to work unchanged, and `type: usecase` with `inline: 1` fails with a source-mapped `E_FORMAT_VERSION` error.

```yaml
meta:
  inline: 2
  type: usecase
  title: Coffee Shop Ordering

model:
  system: Coffee Shop                 # optional system boundary label
  actors: [Customer, Barista]
  usecases: [Order coffee, Customize drink, Pay, Prepare order]
  components: [Payment Gateway]       # third-party systems, drawn right of the boundary
  relations:
    - Customer -- Order coffee        # undirected association
    - Customer --> Pay                # navigable association
    - Order coffee ..> Pay : include
    - Customize drink ..> Order coffee : extend
    - Barista -- Prepare order
    - Pay --> Payment Gateway
```

The model is semantic only: names, the optional `system` label, and relationship kinds. Colours, fonts, and sizes live in the module theme and in the style cascade.

### Relationship syntax

Names may contain spaces; the arrow token is the separator.

| Syntax | UML meaning | Rendering |
|---|---|---|
| `A -- B` | Association | solid line, no arrowhead |
| `A --> B`, `A -> B`, `B <-- A` | Navigable association | solid line, open arrow |
| `Base ..> Included : include` | Include | dashed line, open arrow, «include» |
| `Extension ..> Base : extend` | Extend | dashed line, open arrow, «extend» |
| `Child --|> Parent`, `Parent <|-- Child` | Generalization | solid line, hollow triangle |

`..>` without a stereotype label defaults to include. Relation endpoints must be declared in `actors`, `usecases`, or `components`; an unknown name produces `E_UNKNOWN_NODE` instead of silently creating a node. A name may appear in only one list. Pairings are validated as well: associations connect an actor to a use case or a component to a use case/component, include/extend connect two use cases, and generalization connects two nodes of the same kind (`E_BAD_RELATION_TYPE`).

### Layout and scene

- The UML frame is always horizontal: actors on the left, the system boundary in the middle, third-party components on the right. `layout.direction` arranges the use cases *inside* the system (default `LR`); it never moves actors to the right or components to the left.
- `layout.parent-child-layout` controls hierarchy orientation independently: `TB` keeps parents above children, `LR` keeps parents left of children, and `BT`/`RL` invert that. Opposite values on the same axis are both honoured; perpendicular values emit `W_LAYOUT_CONFLICT` because one layered layout cannot satisfy two axes.
- Actors render as UML stick figures, use cases as ellipses, components as UML component boxes (rectangle, «component» stereotype, two-tab icon), and the optional `system` boundary as a rectangle around the use cases.
- Third-party components are always placed in a column to the right of the system boundary. Their associations leave through a channel between the boundary and the column, so they never cross a use case or the system title.
- The system boundary is a real compound layout node, not a rectangle drawn afterwards: use cases are laid out inside it, actors occupy an outside partition, and ELK sizes the boundary and routes cross-boundary edges. This keeps large diagrams (many actors, third-party components, nested include/extend chains) structurally correct.
- Generalization edges are reversed during ELK layout (parent first) and flipped back in the scene, so the hollow triangle points at the parent.
- ELK runs with crossing minimisation (`LAYER_SWEEP`, thoroughness 12), Brandes–Köpf node placement, and deterministic model-order tie-breaking. After layout, an obstacle-avoidance pass reroutes edges around the system title and edge labels are placed in the first collision-free slot along their path (falling back to the least-colliding slot when the diagram is too dense). Routing is deterministic: identical input always produces identical output.
- A perfect zero-crossing layout is not always mathematically possible (non-planar relation graphs). In that case Inline keeps the lowest-crossing deterministic layout and still renders successfully.
- Scene groups use the roles `actor`, `usecase`, `component`, `system`, and `edge`. Edge groups expose `association`, `include`, `extend`, or `generalization` as style groups.

```yaml
style:
  groups:
    usecase:
      fill: "#eef4ff"
    actor:
      stroke: "#334155"
    include:
      dash: "4 3"
  nodes:
    "Pay":
      fill: "#fff4d6"
```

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

## Example `.inline.yml` Files

### Class diagram (`examples/order-system.inline.yml`)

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
  direction: TB          # Options: TB (top-to-bottom), LR (left-to-right), BT, RL
  parent-child-layout: TB  # Optional: parent→child orientation (TB keeps parents above children)
```

### Use case diagram (`examples/coffee-shop.inline.yml`)

```yaml
meta:
  inline: 2
  type: usecase
  title: Coffee Shop Ordering

model:
  system: Coffee Shop
  actors: [Person, Customer, Barista]
  usecases:
    - Order coffee
    - Customize drink
    - Pay
    - Prepare order
    - Manage menu
  components: [Payment Gateway]
  relations:
    - Customer --|> Person
    - Barista --|> Person
    - Customer -- Order coffee
    - Customer -- Customize drink
    - Customer -- Pay
    - Barista -- Prepare order
    - Barista -- Manage menu
    - Order coffee ..> Pay : include
    - Customize drink ..> Order coffee : extend
    - Pay --> Payment Gateway

layout:
  direction: LR
  parent-child-layout: LR
```
