---
name: inline-diagrams
description: Author, validate, and render Inline UML diagrams in Inline YAML (class, activity, and use case). Use when asked to create or edit an .inline.yml diagram, when an Inline SVG/scene is the deliverable, or when connected to the Inline MCP server.
---

# Inline diagrams

Inline turns a small YAML document into an ELK-laid UML diagram (SVG or scene JSON).

## Workflow

1. Pick the diagram type: `class`, `activity`, or `usecase`.
2. Read the syntax for that type (MCP tool `inline_syntax_reference`, or the sections below).
3. Write the YAML.
4. Validate it (MCP tool `inline_validate`, or the engine `render()` diagnostics).
5. Fix every error and warning you can, then render (MCP tool `inline_render`, format `svg` or `scene`).

When the Inline MCP server is available, prefer its tools. It speaks Streamable HTTP at `/api/mcp` (for example `http://localhost:3001/api/mcp`):

| Tool | Use |
| --- | --- |
| `inline_list_diagram_types` | Supported types and required `meta.inline` version |
| `inline_syntax_reference` | Syntax for one or all types |
| `inline_example` | A small valid starting document |
| `inline_validate` | Diagnostics only |
| `inline_render` | SVG, scene JSON, or both |

Without MCP, use the `inline-diagrams` package from the engine:

```ts
import { render } from 'inline-diagrams';
const { svg, scene, diagnostics } = await render(source);
```

## Document shape

```yaml
meta:
  inline: 1        # 2 for use case diagrams
  type: class      # class | activity | usecase
  title: optional title
model:
  ...
layout:            # optional
  direction: TB    # TB | LR | BT | RL
  parent-child-layout: TB  # optional hierarchy orientation
style:             # optional post-layout style cascade
  ...
```

## Class diagrams (`inline: 1`)

```yaml
model:
  Order:
    tags: [entity]
    stereotype: abstract
    members:
      - "+ id: UUID"
      - "- total: Money"
      - "+ cancel(): void"
  relations:
    - Child --|> Parent          # inheritance
    - Account ..|> Payable       # realization
    - Bank 1 *-- * Branch        # composition
    - Customer 1 o-- * Account   # aggregation
    - Customer 1 -> * Order : places
    - Payment ..> Transaction    # dependency
```

Class names must be identifiers (`[A-Za-z_]\w*`). Quote members that start with `#`, `-`, or contain YAML-significant `: ` sequences.

## Activity diagrams (`inline: 1`)

```yaml
model:
  nodes:
    - start
    - action: Receive Order
    - decision: In Stock?
    - fork: Split work
    - join: Merge work
    - end: Completed
  edges:
    - start --> Receive Order
    - In Stock? -->[yes] Ship Order
    - In Stock? -->[no] Reorder Stock
    - Reorder Stock --> Receive Order
```

Every node referenced in an edge should be declared; otherwise Inline creates it implicitly with a warning.

## Use case diagrams (`inline: 2`)

```yaml
model:
  system: Online Shop
  actors: [Customer, Administrator]
  usecases: [Browse catalog, Place order, Pay]
  components: [Payment Gateway]
  relations:
    - Customer --> Browse catalog
    - Place order ..> Pay : include
    - Express checkout ..> Place order : extend
    - Administrator --|> Customer
```

- `meta.inline` must be `2`.
- Endpoints must be declared in `actors`, `usecases`, or `components`; a name may appear in only one list.
- Associations connect an actor to a use case, or a component to a use case/component.
- `include`/`extend` connect two use cases; generalization connects two nodes of the same kind.
- The UML frame is always horizontal: actors left, system middle, components right. `layout.direction` arranges use cases inside the system.

## Layout tips

- `TB` suits inheritance-heavy class diagrams and step-by-step activities.
- `LR` suits use case diagrams and wide domain models.
- `parent-child-layout` controls whether parents are placed before or after children (`TB` = parent above child).
- After layout, Inline minimises crossings and avoids edge/label collisions deterministically; a non-planar graph may still have unavoidable crossings.
- If a diagram is crowded, split it or shorten labels before changing the layout direction.
