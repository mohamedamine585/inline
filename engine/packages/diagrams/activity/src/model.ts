/**
 * Visual kinds for activity diagram nodes.
 * Each kind maps to a distinct SVG shape.
 */
export type ActivityNodeKind =
  | "start"     // Filled circle (●) — entry point
  | "end"       // Circled dot (◎) — exit point
  | "action"    // Rounded rectangle — a step or task
  | "decision"  // Diamond (◇) — branching point with guards
  | "fork"      // Thick bar — parallel split
  | "join";     // Thick bar — parallel merge/synchronisation

/**
 * A single node in the activity diagram.
 * `id` is the unique key used by edges to reference this node.
 * `label` is the human-readable text displayed inside the shape.
 */
export interface ActivityNode {
  /** Unique identifier — also used as the layout node id. */
  id: string;
  kind: ActivityNodeKind;
  /** Display label. For `start`/`end` this is optional. */
  label?: string;
}

/**
 * A directed flow edge between two activity nodes.
 * Guards (e.g. `[yes]`, `[no]`) are shown near the source node.
 */
export interface ActivityEdge {
  /** Source node id (must exist in `ActivityModel.nodes`). */
  from: string;
  /** Target node id (must exist in `ActivityModel.nodes`). */
  to: string;
  /** Optional guard condition displayed in brackets, e.g. `"yes"` → renders as `[yes]`. */
  guard?: string;
  /** Optional free-text label shown at the edge midpoint. */
  label?: string;
}

/**
 * Complete domain model for an activity diagram.
 * Output of `buildModel()` and input to `activityModelToScene()`.
 */
export interface ActivityModel {
  /** Optional title from `meta.title`. */
  title?: string;
  /** All activity nodes in declaration order. */
  nodes: ActivityNode[];
  /** All flow edges in declaration order. */
  edges: ActivityEdge[];
}
