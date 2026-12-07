import type {
  Direction, LayoutEngine, LayoutGraph, LayoutResult, MarkerKind, PlacedBox,
  SceneGraph, SceneNode, Style, TextMeasurer,
} from "@inline/core";
import type { ClassModel, ClassNode, Relation, RelationKind } from "./model";
import { theme } from "./theme";

/** Horizontal padding inside class boxes (pixels). */
const PAD = 12;
/** Height of a single text row in a class compartment (pixels). */
const ROW = 22;
/** Minimum class box width (pixels). Prevents very narrow boxes for short names. */
const MIN_W = 130;

/**
 * Runtime environment for the class diagram scene builder.
 * Extends `DiagramEnv` with an optional direction field.
 */
export interface ClassEnv {
  measurer: TextMeasurer;
  layout: LayoutEngine;
  direction?: Direction;
  /** Requested parent → child orientation (`layout.parent-child-layout`). */
  parentChildLayout?: Direction;
}

/**
 * Maps each relation kind to its SVG marker and dash configuration.
 * - `start`: marker placed at the `from` end of the path.
 * - `end`: marker placed at the `to` end of the path.
 * - `dash`: SVG `stroke-dasharray` for dashed lines (realization, dependency).
 */
const edgeVisual: Record<RelationKind, { start?: MarkerKind; end?: MarkerKind; dash?: string }> = {
  association: { end: "arrow-open" },
  inheritance: { end: "triangle-hollow" },
  realization: { end: "triangle-hollow", dash: "6 4" },
  composition: { start: "diamond-filled" },
  aggregation: { start: "diamond-hollow" },
  dependency: { end: "arrow-open", dash: "6 4" },
};

/** Merges a font family into an existing style object without mutating it. */
const withFont = (s: Style, family: string): Style => ({ ...s, fontFamily: family });

// ------------------------------------------------------------ measuring

/**
 * Computes the bounding box dimensions for a class node before layout.
 *
 * Width is the maximum of `MIN_W` and the widest measured text string
 * (name, stereotype, or any member), plus `PAD * 2` horizontal padding.
 *
 * Height accounts for:
 * - 1 or 2 header rows (name, optional stereotype)
 * - Attributes compartment (minimum 1 row even if empty)
 * - Methods compartment (minimum 1 row even if empty)
 * - Half-PAD gaps between compartments
 *
 * @param c - The class node to size.
 * @param m - Text measurer used to predict rendered string widths.
 */
function sizeOf(c: ClassNode, m: TextMeasurer) {
  const widths = [
    m.measure(c.name, theme.header).width,
    ...(c.stereotype ? [m.measure(`«${c.stereotype}»`, theme.stereotype).width] : []),
    ...[...c.attributes, ...c.methods].map((x) => m.measure(x.text, theme.member).width),
  ];
  const w = Math.max(MIN_W, Math.max(...widths) + PAD * 2);
  const headerRows = c.stereotype ? 2 : 1;
  const h =
    headerRows * ROW + PAD / 2 +
    Math.max(c.attributes.length, 1) * ROW + PAD / 2 +
    Math.max(c.methods.length, 1) * ROW + PAD / 2;
  return { w, h };
}

/**
 * Generates unique, human-readable edge IDs for all relations in the model.
 *
 * Base form is `"A->B"`. When two relations share the same endpoints,
 * subsequent ones are disambiguated as `"A->B#2"`, `"A->B#3"`, etc.
 *
 * @param model - The class model containing the relations list.
 * @returns An array of edge IDs in the same order as `model.relations`.
 */
function edgeIds(model: ClassModel): string[] {
  const seen = new Map<string, number>();
  return model.relations.map((r) => {
    const base = `${r.from}->${r.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

/**
 * Returns `true` for relation kinds whose **layout** edge direction must be
 * reversed so that the parent (superclass/interface) is drawn before the child
 * along the overall flow.
 *
 * **Background**: ELK's layered algorithm positions a source node before its
 * target along `direction`. In UML, inheritance arrows point child → parent
 * (`from` = child, `to` = parent). The parent must be the source when the
 * requested hierarchy orientation (`parent-child-layout`) matches the overall
 * direction; when they are opposite on the same axis the child stays the
 * source and the parent is placed on the requested side anyway.
 */
const isReversedForLayout = (r: Relation, direction: Direction, parentChild: Direction) =>
  (r.kind === "inheritance" || r.kind === "realization") && direction === parentChild;

/**
 * Measures a label string and returns a label descriptor with padding
 * added to the measured dimensions (8 px width, 4 px height).
 */
const labelBox = (text: string, style: Style, m: TextMeasurer) => {
  const s = m.measure(text, style);
  return { text, width: s.width + 8, height: s.height + 4 };
};

// --------------------------------------------------------- layout graph

/**
 * **Stage 4a of the pipeline**: Converts a `ClassModel` into a generic
 * `LayoutGraph` ready for the layout engine.
 *
 * - Each class becomes a `LayoutNode` whose size is pre-measured by `sizeOf()`.
 * - Each relation becomes a `LayoutEdge`. Inheritance and realization edges are
 *   **reversed** (source = parent, target = child) so ELK places parents above.
 * - Multiplicity and role labels are pre-measured and added to each edge so ELK
 *   can allocate space for them and return their bounding boxes.
 *
 * @param model - Validated class diagram domain model.
 * @param env - Environment providing the text measurer and direction setting.
 */
export function toLayoutGraph(model: ClassModel, env: ClassEnv): LayoutGraph {
  const ids = edgeIds(model);
  const direction = env.direction ?? "TB";
  const parentChild = env.parentChildLayout ?? direction;
  return {
    direction,
    nodes: model.classes.map((c) => {
      const { w, h } = sizeOf(c, env.measurer);
      return { id: c.name, width: w, height: h };
    }),
    edges: model.relations.map((r, i) => {
      const rev = isReversedForLayout(r, direction, parentChild);
      const id = `edge:${ids[i]}`;
      const labels = [];
      if (r.label) labels.push({ id: `${id}:label`, ...labelBox(r.label, theme.edgeLabel, env.measurer), placement: "center" as const });
      if (r.fromMult) labels.push({ id: `${id}:from`, ...labelBox(r.fromMult, theme.mult, env.measurer), placement: rev ? ("head" as const) : ("tail" as const) });
      if (r.toMult) labels.push({ id: `${id}:to`, ...labelBox(r.toMult, theme.mult, env.measurer), placement: rev ? ("tail" as const) : ("head" as const) });
      return { id, source: rev ? r.to : r.from, target: rev ? r.from : r.to, labels };
    }),
  };
}

// ---------------------------------------------------------- scene build

/**
 * Builds the `GroupNode` for a single class, containing:
 * 1. Background bounding rectangle.
 * 2. Optional stereotype text (`«interface»`, etc.).
 * 3. Class name text (bold, centered).
 * 4. Horizontal divider path before the attributes compartment.
 * 5. Attribute text rows (monospace font).
 * 6. Horizontal divider path before the methods compartment.
 * 7. Method text rows (monospace font).
 *
 * All child nodes carry `sourceId` set to the class name (or `"name.memberText"`
 * for individual members) for click-to-source support.
 *
 * @param c - The class node to render.
 * @param b - Pre-computed bounding box from `LayoutResult`.
 */
function classGroup(c: ClassNode, b: PlacedBox): SceneNode {
  const id = `class:${c.name}`;
  const out: SceneNode[] = [
    { kind: "rect", id: `${id}:box`, sourceId: c.name, x: b.x, y: b.y, width: b.width, height: b.height, style: theme.box },
  ];
  const cx = b.x + b.width / 2;
  let y = b.y;
  if (c.stereotype) {
    out.push({ kind: "text", id: `${id}:stereo`, sourceId: c.name, x: cx, y: y + ROW * 0.8,
      text: `«${c.stereotype}»`, style: withFont(theme.stereotype, theme.font) });
    y += ROW;
  }
  out.push({ kind: "text", id: `${id}:name`, sourceId: c.name, x: cx, y: y + ROW * 0.8,
    text: c.name, style: withFont(theme.header, theme.font) });
  y += ROW + PAD / 2;

  /**
   * Renders a single compartment (attributes or methods) with a leading
   * divider path and one `TextNode` per item.
   * If `items` is empty, advances `y` by one row to preserve minimum height.
   */
  const compartment = (items: { text: string }[], key: string) => {
    out.push({ kind: "path", id: `${id}:div:${key}`, sourceId: c.name,
      points: [{ x: b.x, y }, { x: b.x + b.width, y }], style: theme.divider });
    y += PAD / 2;
    items.forEach((it, i) => {
      out.push({ kind: "text", id: `${id}:${key}:${i}`, sourceId: `${c.name}.${it.text}`,
        x: b.x + PAD, y: y + ROW * 0.72, text: it.text, style: withFont(theme.member, theme.mono) });
      y += ROW;
    });
    if (!items.length) y += ROW;
  };
  compartment(c.attributes, "attr");
  compartment(c.methods, "meth");

  return {
    kind: "group", id, sourceId: c.name, role: "class", styleGroups: c.tags,
    label: `Class ${c.name}`, children: out,
  };
}

/**
 * Builds the `GroupNode` for a single relation (edge), containing:
 * 1. A `PathNode` for the routed polyline with start/end markers.
 * 2. Optional `TextNode`s for the relation label and multiplicities.
 *
 * **Route direction**: If the edge was reversed for layout (inheritance/realization),
 * the point array is reversed back to restore child → parent direction.
 *
 * **Undirected associations**: When `r.directed === false`, no `markerEnd` is set.
 *
 * @param r - The relation to render.
 * @param relId - The human-readable edge ID (from `edgeIds()`).
 * @param layout - The full layout result providing routed paths and label boxes.
 * @returns A `GroupNode`, or `null` if the edge has no routing in the layout result.
 */
function edgeGroup(r: Relation, relId: string, layout: LayoutResult, reversed: boolean): SceneNode | null {
  const id = `edge:${relId}`;
  const routed = layout.edges[id];
  if (!routed) return null;
  const v = edgeVisual[r.kind];
  const points = reversed ? [...routed.points].reverse() : routed.points;

  const children: SceneNode[] = [{
    kind: "path", id: `${id}:line`, sourceId: relId, points,
    markerStart: v.start,
    markerEnd: r.kind === "association" && r.directed === false ? undefined : v.end,
    style: { ...theme.edge, ...(v.dash ? { dash: v.dash } : {}) },
  }];

  const text = { label: r.label, from: r.fromMult, to: r.toMult } as const;
  const styles = { label: theme.edgeLabel, from: theme.mult, to: theme.mult } as const;
  for (const key of ["label", "from", "to"] as const) {
    const box = routed.labels[`${id}:${key}`];
    const t = text[key];
    if (!box || !t) continue;
    children.push({ kind: "text", id: `${id}:${key}`, sourceId: relId,
      x: box.x + box.width / 2, y: box.y + box.height * 0.75, text: t, style: withFont(styles[key], theme.font) });
  }
  return { kind: "group", id, sourceId: relId, role: "edge", styleGroups: [r.kind],
    label: `${r.kind} from ${r.from} to ${r.to}`, children };
}

/**
 * **Stage 4b of the pipeline**: Assembles the complete `SceneGraph` from the
 * `ClassModel` and the `LayoutResult` produced by the layout engine.
 *
 * Paint order: edges are rendered first so that box backgrounds paint over
 * the ends of edge lines (as expected in UML diagrams).
 *
 * @param model - The class domain model.
 * @param layout - Computed layout result with node bounds and routed edges.
 */
export function buildClassScene(
  model: ClassModel,
  layout: LayoutResult,
  direction: Direction = "TB",
  parentChildLayout: Direction = direction,
): SceneGraph {
  const ids = edgeIds(model);
  const edges = model.relations
    .map((r, i) => edgeGroup(r, ids[i]!, layout, isReversedForLayout(r, direction, parentChildLayout)))
    .filter((n): n is SceneNode => n !== null);
  const classes = model.classes.flatMap((c) => {
    const box = layout.nodes[c.name];
    return box ? [classGroup(c, box)] : [];
  });
  return {
    version: 1, width: layout.width, height: layout.height, background: theme.background, title: model.title,
    root: [...edges, ...classes], // edges first so boxes paint over line ends
  };
}

/**
 * **Top-level class diagram renderer**: Orchestrates the full
 * model → measure → layout → scene pipeline asynchronously.
 *
 * Steps:
 * 1. Calls `toLayoutGraph()` to pre-measure nodes and prepare the layout input.
 * 2. Awaits `env.layout.layout()` to compute positions and routes.
 * 3. Calls `buildClassScene()` to construct the final `SceneGraph`.
 *
 * @param model - The validated `ClassModel` from `buildModel()`.
 * @param env - Runtime environment (measurer, layout engine, direction).
 * @returns A fully populated `SceneGraph` ready for SVG serialization.
 */
export async function classModelToScene(model: ClassModel, env: ClassEnv): Promise<SceneGraph> {
  const direction = env.direction ?? "TB";
  const parentChildLayout = env.parentChildLayout ?? direction;
  const layout = await env.layout.layout(toLayoutGraph(model, env));
  return buildClassScene(model, layout, direction, parentChildLayout);
}
