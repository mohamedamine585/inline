import type { Style } from "@inline/core";

/** Hardcoded for milestone 1. Milestone 4 replaces this with the style cascade. */
export const theme = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
  box: { fill: "#f7f9fc", stroke: "#9cacc1", strokeWidth: 1.5, radius: 9 } as Style,
  header: { fontSize: 16, fontWeight: "bold", fill: "#26364a", textAnchor: "middle" } as Style,
  stereotype: { fontSize: 12, fontStyle: "italic", fill: "#718096", textAnchor: "middle" } as Style,
  member: { fontSize: 14, fill: "#334155", textAnchor: "start" } as Style,
  divider: { stroke: "#dbe3ee", strokeWidth: 1 } as Style,
  edge: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" } as Style,
  edgeLabel: { fontSize: 13, fill: "#475569", textAnchor: "middle" } as Style,
  mult: { fontSize: 12, fill: "#64748b", textAnchor: "middle" } as Style,
};
