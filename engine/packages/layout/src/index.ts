import ELK from "elkjs/lib/elk.bundled.js";
import type { ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";
import type { Direction, LayoutEngine, LayoutGraph, LayoutNode, LayoutResult, Point } from "@inline/core";

/** Maps the abstract `Direction` enum to ELK's `elk.direction` string values. */
const DIRECTION: Record<Direction, string> = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };

/** Whether any node in the tree is a compound container. */
const hasHierarchy = (nodes: LayoutNode[]): boolean =>
  nodes.some((node) => (node.children?.length ?? 0) > 0 || hasHierarchy(node.children ?? []));

/** Whether any node in the tree requests an ELK partition. */
const hasPartitions = (nodes: LayoutNode[]): boolean =>
  nodes.some((node) =>
    node.layoutOptions?.["elk.partition"] !== undefined || hasPartitions(node.children ?? []));

/**
 * Default ELK layout properties, tuned for UML-style boxes-and-arrows diagrams.
 * Override individual properties by passing `overrides` to the constructor.
 */
const DEFAULTS: Record<string, string> = {
  /** Sugiyama layered graph algorithm — produces clean top-down hierarchies. */
  "elk.algorithm": "layered",
  /** All edges are routed as orthogonal polylines (right-angle bends only). */
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.padding": "[top=40,left=40,bottom=40,right=40]",
  /** Minimum horizontal/vertical gap between sibling nodes. */
  "elk.spacing.nodeNode": "50",
  /** Minimum gap between nodes in adjacent layers (vertical spacing in TB mode). */
  "elk.layered.spacing.nodeNodeBetweenLayers": "70",
  "elk.spacing.edgeNode": "25",
  // Last segment of a route must exceed the 12 px arrowhead tip, or the marker overhangs a bend.
  "elk.layered.spacing.edgeNodeBetweenLayers": "28",
  "elk.spacing.edgeEdge": "15",
  /**
   * Spend extra compute on the ordering phase. `LAYER_SWEEP` plus a high
   * thoroughness is ELK's strongest deterministic crossing minimisation;
   * render time grows, but layouts stay stable and readable.
   */
  "elk.layered.thoroughness": "12",
  "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
  "elk.layered.crossingMinimization.greedySwitch.type": "TWO_SIDED",
  "elk.layered.crossingMinimization.semiInteractive": "false",
  /** Brandes–Köpf produces balanced, symmetric node placement per layer. */
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
  "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
  /** Greedy cycle breaking gives deterministic results for cyclic association graphs. */
  "elk.layered.cycleBreaking.strategy": "GREEDY",
  /** Compact the result after ordering to remove unnecessary edge lengths. */
  "elk.layered.compaction.postCompaction.strategy": "EDGE_LENGTH",
  /** Reserve more space around labels so they do not touch routes. */
  "elk.spacing.edgeLabel": "8",
  "elk.layered.spacing.edgeEdgeBetweenLayers": "20",
  /**
   * Treats the user's declaration order as a tiebreaker when placing nodes.
   * This keeps small edits from reshuffling the entire diagram.
   */
  "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
};

export {
  containsPoint,
  inflate,
  overlaps,
  placeLabelOnPath,
  pointAtDistance,
  polylineIntersectsRect,
  polylineLength,
  routeAroundObstacles,
  segmentIntersectsRect,
  simplifyPoints,
  type LabelPlacementOptions,
  type PathPosition,
  type PlacedLabel,
  type Rect,
  type RouteOptions,
} from "./routing";

/**
 * Concrete `LayoutEngine` implementation powered by
 * [Eclipse Layout Kernel (ELK)](https://eclipse.dev/elk/).
 *
 * Uses ELK's **layered** algorithm with orthogonal edge routing — the standard
 * choice for UML class, component, and flow diagrams.
 *
 * A single instance can be shared across multiple `render()` calls; ELK itself
 * is stateless between invocations.
 *
 * @example
 * ```ts
 * const engine = new ElkLayoutEngine();
 * const result = await engine.layout(graph);
 * ```
 */
export class ElkLayoutEngine implements LayoutEngine {
  private elk = new ELK();

  /**
   * @param overrides - Optional ELK property overrides that replace the defaults.
   *   Useful for per-diagram-type spacing tweaks without subclassing.
   */
  constructor(private overrides: Record<string, string> = {}) {}

  /**
   * Runs ELK layout on the abstract `LayoutGraph` and returns computed
   * node bounding boxes and routed edge polylines.
   *
   * **Process:**
   * 1. Converts `LayoutGraph` to an `ElkNode` tree with merged layout options.
   * 2. Calls `elk.layout()` asynchronously.
   * 3. Extracts node positions (`x`, `y`, `width`, `height`).
   * 4. Extracts edge routes by flattening each section into a `Point[]`
   *    (`startPoint` → `bendPoints` → `endPoint`).
   * 5. Extracts label bounding boxes keyed by label `id`.
   *
   * @param g - The abstract layout graph with pre-measured node sizes.
   * @returns A `LayoutResult` with absolute coordinates for all nodes,
   *   routed paths for all edges, and positioned boxes for all labels.
   */
  async layout(g: LayoutGraph): Promise<LayoutResult> {
    const hierarchy = hasHierarchy(g.nodes);
    const partitions = hasPartitions(g.nodes);
    const root: ElkNode = {
      id: "root",
      layoutOptions: {
        ...DEFAULTS,
        "elk.direction": DIRECTION[g.direction],
        ...(hierarchy ? { "elk.hierarchyHandling": "INCLUDE_CHILDREN" } : {}),
        ...(partitions ? { "elk.partitioning.activate": "true" } : {}),
        ...this.overrides,
      },
      children: g.nodes.map(toElkNode),
      edges: g.edges.map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
        labels: (e.labels ?? []).map((l) => ({
          id: l.id,
          text: l.text,
          width: l.width,
          height: l.height,
          layoutOptions: { "elk.edgeLabels.placement": (l.placement ?? "center").toUpperCase() },
        })),
      })),
    };

    const out = await this.elk.layout(root);

    const result: LayoutResult = { width: out.width ?? 0, height: out.height ?? 0, nodes: {}, edges: {} };
    // ELK returns child coordinates relative to their parent. Flatten the tree
    // so every node (including compound containers) has absolute canvas coordinates.
    const collect = (n: ElkNode, offsetX: number, offsetY: number): void => {
      const x = offsetX + (n.x ?? 0);
      const y = offsetY + (n.y ?? 0);
      result.nodes[n.id] = { x, y, width: n.width ?? 0, height: n.height ?? 0 };
      for (const child of n.children ?? []) collect(child, x, y);
    };
    for (const child of out.children ?? []) collect(child, 0, 0);

    for (const e of (out.edges ?? []) as ElkExtendedEdge[]) {
      const s = e.sections?.[0];
      if (!s || !e.id) continue;
      const points: Point[] = [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => ({ x: p.x, y: p.y }));
      const labels: Record<string, { x: number; y: number; width: number; height: number }> = {};
      for (const l of e.labels ?? [])
        if (l.id) labels[l.id] = { x: l.x ?? 0, y: l.y ?? 0, width: l.width ?? 0, height: l.height ?? 0 };
      result.edges[e.id] = { points, labels };
    }
    return result;
  }
}

/**
 * Converts one abstract layout node into ELK's tree format.
 * Leaf nodes carry their measured size; compound nodes let ELK compute their
 * size from children plus padding.
 */
function toElkNode(n: LayoutNode): ElkNode {
  const children = n.children ?? [];
  return {
    id: n.id,
    ...(children.length > 0
      ? { children: children.map(toElkNode) }
      : { width: n.width, height: n.height }),
    ...(n.layoutOptions ? { layoutOptions: n.layoutOptions } : {}),
  };
}
