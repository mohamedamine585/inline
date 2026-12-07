import type { Style } from "@inline/core";

/**
 * Default visual theme for UML use case diagrams.
 * All values are presentation-only; the semantic model never stores colours.
 */
export const theme = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",

  /** Ellipse for use case nodes. */
  usecase: { fill: "#f3f7fd", stroke: "#91a6c3", strokeWidth: 1.5 } as Style,
  usecaseText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" } as Style,

  /** Stick-figure actor head and limbs. */
  actor: { fill: "none", stroke: "#536b83", strokeWidth: 1.6 } as Style,
  actorLine: { fill: "none", stroke: "#536b83", strokeWidth: 1.6 } as Style,
  actorText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" } as Style,

  /** System boundary rectangle (UML namespace / subject boundary). */
  system: { fill: "none", stroke: "#9aa8b8", strokeWidth: 1.25 } as Style,
  systemLabel: { fontSize: 13, fontWeight: "bold", fill: "#475569", textAnchor: "start" } as Style,

  /** External third-party component (UML component box, drawn right of the system). */
  component: { fill: "#f8fafc", stroke: "#94a3b8", strokeWidth: 1.5, radius: 6 } as Style,
  componentIcon: { fill: "none", stroke: "#64748b", strokeWidth: 1.2 } as Style,
  componentText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" } as Style,
  componentStereotype: { fontSize: 11, fill: "#64748b", textAnchor: "middle", fontStyle: "italic" } as Style,

  /** Solid association line between an actor and a use case. */
  association: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" } as Style,
  /** Dashed include/extend dependency line. */
  dependency: { stroke: "#64748b", strokeWidth: 1.6, fill: "none", dash: "6 4" } as Style,
  /** Solid generalization line (hollow triangle marker is added by the scene). */
  generalization: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" } as Style,

  /** «include» / «extend» stereotype on dependency arrows. */
  stereotype: { fontSize: 12, fill: "#64748b", textAnchor: "middle", fontStyle: "italic" } as Style,
  /** Optional association / generalization label. */
  edgeLabel: { fontSize: 12, fill: "#475569", textAnchor: "middle" } as Style,
};
