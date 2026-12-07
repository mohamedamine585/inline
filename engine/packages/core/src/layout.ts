import type { Point } from "./scene";

/**
 * Flow direction for the diagram's hierarchical layout.
 * - `"TB"` — Top to Bottom (default)
 * - `"LR"` — Left to Right
 * - `"BT"` — Bottom to Top
 * - `"RL"` — Right to Left
 *
 * Set via `layout.direction` in the `.inline.yml` file.
 */
export type Direction = "TB" | "LR" | "BT" | "RL";

/**
 * A label attached to an edge in the layout graph.
 * ELK will compute a bounding box position for each label
 * according to its `placement`.
 */
export interface LayoutLabel {
  /** Unique identifier matching the label box in `RoutedEdge.labels`. */
  id: string;
  /** Display text — required by ELK; labels without text are silently ignored. */
  text: string;
  /** Pre-measured width in pixels (from `TextMeasurer`). */
  width: number;
  /** Pre-measured height in pixels (from `TextMeasurer`). */
  height: number;
  /**
   * Preferred placement along the edge:
   * - `"center"` — midpoint of the edge
   * - `"head"` — near the target end
   * - `"tail"` — near the source end
   */
  placement?: "center" | "head" | "tail";
}

/** A node submitted to the layout engine. Width and height must be pre-measured. */
export interface LayoutNode {
  id: string;
  width: number;
  height: number;
  /**
   * Optional nested nodes. When present, the layout engine treats this node as
   * a compound (hierarchical) container: it computes the container size from
   * its children plus padding and lays the children out inside it.
   */
  children?: LayoutNode[];
  /**
   * Optional per-node layout options passed through to the layout engine,
   * e.g. `{ "elk.partition": "0" }` or `{ "elk.padding": "[top=40]" }`.
   * Keys are backend-specific and ignored by backends that do not understand them.
   */
  layoutOptions?: Record<string, string>;
}

/**
 * A directed edge submitted to the layout engine.
 * `source` is ranked **before** (above/left of) `target` in the layout hierarchy.
 */
export interface LayoutEdge {
  id: string;
  source: string;
  target: string;
  /** Optional labels whose positions will be computed by the layout engine. */
  labels?: LayoutLabel[];
}

/** Full input description of the graph to be laid out. */
export interface LayoutGraph {
  direction: Direction;
  nodes: LayoutNode[];
  edges: LayoutEdge[];
}

/** Axis-aligned bounding box with a top-left origin, as returned by the layout engine. */
export interface PlacedBox { x: number; y: number; width: number; height: number }

/**
 * A fully routed edge, as returned by the layout engine.
 * `points` forms a polyline from the source endpoint to the target endpoint,
 * including all bend points.
 */
export interface RoutedEdge {
  /** Source → target, including both endpoints and any intermediate bend points. */
  points: Point[];
  /** Map from label `id` to its computed bounding box. */
  labels: Record<string, PlacedBox>;
}

/** Computed layout result for the entire graph. */
export interface LayoutResult {
  /** Total canvas width in pixels. */
  width: number;
  /** Total canvas height in pixels. */
  height: number;
  /** Map from node `id` to its computed bounding box. */
  nodes: Record<string, PlacedBox>;
  /** Map from edge `id` to its routed path and label positions. */
  edges: Record<string, RoutedEdge>;
}

/**
 * Layout engine abstraction.
 * Diagram modules depend only on this interface — the concrete ELK
 * implementation (`@inline/layout`) is injected at the engine level,
 * making it swappable for testing or alternative backends.
 *
 * @example
 * ```ts
 * const engine: LayoutEngine = new ElkLayoutEngine();
 * const result = await engine.layout(graph);
 * ```
 */
export interface LayoutEngine {
  /**
   * Computes positions for all nodes and routes for all edges.
   * @param graph - The abstract graph to lay out.
   * @returns A promise resolving to the computed `LayoutResult`.
   */
  layout(graph: LayoutGraph): Promise<LayoutResult>;
}
