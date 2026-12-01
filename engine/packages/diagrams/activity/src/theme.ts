import type { Style } from "@inline/core";

/**
 * Hardcoded visual theme for activity diagrams.
 * Milestone 4 will replace this with the cascade style system.
 */
export const theme = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",

  /** Rounded rectangle for action nodes. */
  action: { fill: "#f3f7fd", stroke: "#91a6c3", strokeWidth: 1.5, radius: 10 } as Style,
  actionText: { fontSize: 14, fill: "#26364a", textAnchor: "middle" } as Style,

  /** Filled diamond for decision nodes. */
  decision: { fill: "#fff8eb", stroke: "#d4a762", strokeWidth: 1.5 } as Style,
  decisionText: { fontSize: 13, fill: "#455268", textAnchor: "middle" } as Style,

  /** Filled circle for start nodes. */
  start: { fill: "#536b83" } as Style,

  /** Outer ring and inner dot for end nodes. */
  endOuter: { fill: "none", stroke: "#536b83", strokeWidth: 2.5 } as Style,
  endInner: { fill: "#536b83" } as Style,

  /** Solid thick bar for fork and join nodes. */
  forkJoin: { fill: "#536b83" } as Style,

  /** Flow edges (arrows). */
  edge: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" } as Style,
  /** Guard label style (italic, grey). */
  guard: { fontSize: 12, fill: "#718096", textAnchor: "middle", fontStyle: "italic" } as Style,
  /** Free-text edge label style. */
  edgeLabel: { fontSize: 12, fill: "#475569", textAnchor: "middle" } as Style,
};
