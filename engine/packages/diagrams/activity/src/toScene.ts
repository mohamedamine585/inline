import type {
  Direction, LayoutEngine, LayoutGraph, LayoutResult,
  PlacedBox, SceneGraph, SceneNode, Style, TextMeasurer,
} from "@inline/core";
import type { ActivityEdge, ActivityModel, ActivityNode } from "./model";
import { theme } from "./theme";

/** Horizontal/vertical padding inside action node boxes (pixels). */
const PAD = 16;
/** Minimum action node width (pixels). */
const MIN_ACTION_W = 120;
/** Minimum action node height (pixels). */
const MIN_ACTION_H = 40;
/** Diameter of the start filled circle (pixels). */
const START_SIZE = 24;
/** Diameter of the end ring (pixels). */
const END_SIZE = 28;
/** Thickness of fork/join bars (pixels). */
const FORK_THICKNESS = 10;
/** Minimum fork/join bar length (pixels). */
const FORK_MIN_W = 100;

/**
 * Runtime environment for the activity diagram scene builder.
 */
export interface ActivityEnv {
  measurer: TextMeasurer;
  layout: LayoutEngine;
  direction?: Direction;
}

/** Merges a font family into a style object without mutation. */
const withFont = (s: Style, fam: string): Style => ({ ...s, fontFamily: fam });

/**
 * Returns the pre-layout bounding box dimensions for a node.
 *
 * - `start` / `end`: fixed sizes (circles).
 * - `fork` / `join`: thin fixed-height bars.
 * - `decision`: diamond bounding box sized so text fits in the inscribed rectangle
 *   (`inscribed_width = box_width / 2`, so `box_width = text_width * 2 + padding`).
 * - `action`: measured text width/height plus padding, clamped to minimum sizes.
 */
function nodeSizeForLayout(node: ActivityNode, m: TextMeasurer) {
  switch (node.kind) {
    case "start": return { width: START_SIZE, height: START_SIZE };
    case "end":   return { width: END_SIZE,   height: END_SIZE   };
    case "fork":
    case "join":  return { width: FORK_MIN_W, height: FORK_THICKNESS };
    case "decision": {
      const { width: tw, height: th } = m.measure(node.label ?? node.id, theme.decisionText);
      // Inscribed rectangle has half the diamond's diagonal, so: W = 2*(tw+padding)
      return { width: Math.max(100, tw * 2 + 24), height: Math.max(56, th * 2 + 24) };
    }
    default: { // action
      const { width: tw, height: th } = m.measure(node.label ?? node.id, theme.actionText);
      return { width: Math.max(MIN_ACTION_W, tw + PAD * 2), height: Math.max(MIN_ACTION_H, th + PAD) };
    }
  }
}

/**
 * Generates unique, stable edge IDs in the form `"from->to"`.
 * Parallel edges between the same pair are disambiguated as `"from->to#2"`.
 */
function edgeIds(model: ActivityModel): string[] {
  const seen = new Map<string, number>();
  return model.edges.map((e) => {
    const base = `${e.from}->${e.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

// --------------------------------------------------------- layout graph

/**
 * **Stage 4a**: Converts the `ActivityModel` into a generic `LayoutGraph`
 * for the layout engine.
 *
 * - Nodes are pre-measured and converted to `LayoutNode` entries.
 * - Guards (`[yes]`, `[no]`) become ELK edge labels placed at the **tail**
 *   (near the source decision node).
 * - Free-text labels are placed at the **center**.
 */
export function toLayoutGraph(model: ActivityModel, env: ActivityEnv): LayoutGraph {
  const ids = edgeIds(model);
  return {
    direction: env.direction ?? "TB",
    nodes: model.nodes.map((n) => {
      const { width, height } = nodeSizeForLayout(n, env.measurer);
      return { id: n.id, width, height };
    }),
    edges: model.edges.map((e, i) => {
      const id = `edge:${ids[i]}`;
      const labels = [];
      if (e.guard) {
        const guardText = `[${e.guard}]`;
        const s = env.measurer.measure(guardText, theme.guard);
        labels.push({ id: `${id}:guard`, text: guardText, width: s.width + 8, height: s.height + 4, placement: "tail" as const });
      }
      if (e.label) {
        const s = env.measurer.measure(e.label, theme.edgeLabel);
        labels.push({ id: `${id}:label`, text: e.label, width: s.width + 8, height: s.height + 4, placement: "center" as const });
      }
      return { id, source: e.from, target: e.to, labels };
    }),
  };
}

// ---------------------------------------------------------- scene build

/**
 * Builds the `GroupNode` for a single activity node.
 *
 * Shape rendering by kind:
 * - `start`: Single filled `RectNode` with `radius = size/2` (circle).
 * - `end`: Outer ring `RectNode` + inner filled `RectNode` (circled dot).
 * - `fork`/`join`: Solid full-width `RectNode` (thick bar).
 * - `decision`: Closed diamond `PathNode` + centered `TextNode`.
 * - `action` (default): Rounded `RectNode` + centered `TextNode`.
 */
function nodeGroup(node: ActivityNode, b: PlacedBox): SceneNode {
  const id = `activity:${node.id}`;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;

  switch (node.kind) {
    case "start":
      return {
        kind: "group", id, sourceId: node.id, role: "start", label: "Start",
        children: [{
          kind: "rect", id: `${id}:circle`, sourceId: node.id,
          x: b.x, y: b.y, width: b.width, height: b.height,
          style: { ...theme.start, radius: b.height / 2 },
        }],
      };

    case "end":
      return {
        kind: "group", id, sourceId: node.id, role: "end", label: "End",
        children: [
          {
            kind: "rect", id: `${id}:ring`, sourceId: node.id,
            x: b.x, y: b.y, width: b.width, height: b.height,
            style: { ...theme.endOuter, radius: b.height / 2 },
          },
          {
            // Inner dot: inset by 6px on each side
            kind: "rect", id: `${id}:dot`, sourceId: node.id,
            x: b.x + 6, y: b.y + 6, width: b.width - 12, height: b.height - 12,
            style: { ...theme.endInner, radius: (b.height - 12) / 2 },
          },
        ],
      };

    case "fork":
    case "join":
      return {
        kind: "group", id, sourceId: node.id, role: node.kind, label: node.kind,
        children: [{
          kind: "rect", id: `${id}:bar`, sourceId: node.id,
          x: b.x, y: b.y, width: b.width, height: b.height,
          style: theme.forkJoin,
        }],
      };

    case "decision": {
      const label = node.label ?? node.id;
      const fontSize = theme.decisionText.fontSize ?? 12;
      /**
       * Diamond as a closed polyline: top → right → bottom → left → top.
       * Repeating the first point closes the stroke outline visually.
       * SVG's fill rule fills the enclosed area even without an explicit Z command.
       */
      const points = [
        { x: cx,          y: b.y          }, // top vertex
        { x: b.x + b.width, y: cy          }, // right vertex
        { x: cx,          y: b.y + b.height }, // bottom vertex
        { x: b.x,         y: cy            }, // left vertex
        { x: cx,          y: b.y          }, // close stroke back to top
      ];
      return {
        kind: "group", id, sourceId: node.id, role: "decision", label: `Decision: ${label}`,
        children: [
          { kind: "path", id: `${id}:diamond`, sourceId: node.id, points, style: theme.decision },
          { kind: "text", id: `${id}:label`, sourceId: node.id,
            x: cx, y: cy + fontSize * 0.35, text: label,
            style: withFont(theme.decisionText, theme.font) },
        ],
      };
    }

    default: { // action
      const label = node.label ?? node.id;
      const fontSize = theme.actionText.fontSize ?? 13;
      return {
        kind: "group", id, sourceId: node.id, role: "action", label,
        children: [
          { kind: "rect", id: `${id}:box`, sourceId: node.id,
            x: b.x, y: b.y, width: b.width, height: b.height, style: theme.action },
          { kind: "text", id: `${id}:label`, sourceId: node.id,
            x: cx, y: cy + fontSize * 0.35, text: label,
            style: withFont(theme.actionText, theme.font) },
        ],
      };
    }
  }
}

/**
 * Builds the `GroupNode` for a single flow edge, containing:
 * 1. A `PathNode` for the routed polyline with an `arrow-open` marker at the target end.
 * 2. Optional `TextNode`s for the guard label (near source) and free-text label (center).
 *
 * @returns A `GroupNode`, or `null` if ELK produced no route for this edge.
 */
function edgeGroup(e: ActivityEdge, edgeId: string, layout: LayoutResult): SceneNode | null {
  const id = `edge:${edgeId}`;
  const routed = layout.edges[id];
  if (!routed) return null;

  const children: SceneNode[] = [{
    kind: "path", id: `${id}:line`, sourceId: edgeId,
    points: routed.points,
    markerEnd: "arrow-open",
    style: theme.edge,
  }];

  const guardText = e.guard ? `[${e.guard}]` : undefined;
  for (const [key, text, style] of [
    ["guard", guardText,  theme.guard    ] as const,
    ["label", e.label,    theme.edgeLabel] as const,
  ]) {
    const box = routed.labels[`${id}:${key}`];
    if (!box || !text) continue;
    children.push({
      kind: "text", id: `${id}:${key}`, sourceId: edgeId,
      x: box.x + box.width / 2, y: box.y + box.height * 0.75,
      text, style: withFont(style, theme.font),
    });
  }

  return { kind: "group", id, sourceId: edgeId, role: "edge",
    label: `${e.from} → ${e.to}`, children };
}

/**
 * **Stage 4b**: Assembles the final `SceneGraph` from the `ActivityModel`
 * and the `LayoutResult` produced by ELK.
 *
 * Paint order: edges first so node shapes paint over edge line endpoints.
 */
export function buildActivityScene(model: ActivityModel, layout: LayoutResult): SceneGraph {
  const ids = edgeIds(model);
  const edges = model.edges
    .map((e, i) => edgeGroup(e, ids[i]!, layout))
    .filter((n): n is SceneNode => n !== null);
  const nodes = model.nodes.flatMap((n) => {
    const box = layout.nodes[n.id];
    return box ? [nodeGroup(n, box)] : [];
  });
  return {
    version: 1, width: layout.width, height: layout.height,
    background: theme.background, title: model.title,
    root: [...edges, ...nodes],
  };
}

/**
 * **Top-level activity renderer**: Orchestrates the full
 * model → measure → layout (async) → scene pipeline.
 *
 * @param model - Validated `ActivityModel` from `buildModel()`.
 * @param env - Runtime environment (measurer, layout engine, direction).
 */
export async function activityModelToScene(model: ActivityModel, env: ActivityEnv): Promise<SceneGraph> {
  const layout = await env.layout.layout(toLayoutGraph(model, env));
  return buildActivityScene(model, layout);
}
