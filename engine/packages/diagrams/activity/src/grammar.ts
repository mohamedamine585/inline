import type { ActivityNodeKind } from "./model";

/**
 * Generic result type used by all parsers.
 * Avoids exceptions so errors can be collected via `Diagnostics`.
 */
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

/** All valid node kind keywords recognized in YAML node list items. */
const NODE_KINDS: ActivityNodeKind[] = ["start", "end", "action", "decision", "fork", "join"];

/**
 * Parses a node list entry into a `{ kind, name }` pair.
 *
 * **Supported formats** (all are YAML list item texts after `entryText()`):
 * - `"start"` / `"end"` / `"fork"` / `"join"` — bare keyword; name equals kind.
 * - `"action: Receive Order"` — explicit kind with custom name.
 * - `"decision: In Stock?"` — decision with display label.
 * - `"Receive Order"` — plain string; kind defaults to `"action"`.
 *
 * @param text - Normalised text from `entryText()`.
 */
export function parseNodeEntry(text: string): { kind: ActivityNodeKind; name: string } {
  // "type: Custom Name" format
  const colonIdx = text.indexOf(":");
  if (colonIdx > 0) {
    const prefix = text.slice(0, colonIdx).trim();
    if (NODE_KINDS.includes(prefix as ActivityNodeKind)) {
      const name = text.slice(colonIdx + 1).trim();
      return { kind: prefix as ActivityNodeKind, name: name || prefix };
    }
  }
  // Bare keyword shorthand: `- start` or `- end`
  const bare = text.trim();
  if (NODE_KINDS.includes(bare as ActivityNodeKind)) {
    return { kind: bare as ActivityNodeKind, name: bare };
  }
  // Everything else is an action node
  return { kind: "action", name: bare };
}

/**
 * Parses a flow edge string into source, target, guard, and label parts.
 *
 * **Supported syntax:**
 * ```
 * Source --> Target
 * Source --> [guard] Target
 * Source --> Target : label
 * Source --> [guard] Target : label
 * ```
 *
 * Node names may contain spaces (the `-->` token is the unambiguous separator).
 *
 * @param text - Raw edge string from the YAML `edges` list.
 * @returns `{ ok: true, value }` on success, `{ ok: false, message }` on failure.
 *
 * @example
 * ```ts
 * parseEdge("start --> Receive Order")
 * // → { from: "start", to: "Receive Order" }
 *
 * parseEdge("In Stock? -->[yes] Process Payment")
 * // → { from: "In Stock?", to: "Process Payment", guard: "yes" }
 *
 * parseEdge("A --> B : notify user")
 * // → { from: "A", to: "B", label: "notify user" }
 * ```
 */
export function parseEdge(text: string): Parsed<{ from: string; to: string; guard?: string; label?: string }> {
  const arrowIdx = text.indexOf("-->");
  if (arrowIdx < 0) {
    return { ok: false, message: `Missing --> arrow in "${text}". Expected: Source --> [guard] Target [: label]` };
  }

  const rawFrom = text.slice(0, arrowIdx).trim();
  let rest = text.slice(arrowIdx + 3).trim();

  if (!rawFrom) return { ok: false, message: `Missing source node before --> in "${text}"` };

  // Extract optional guard: [condition]
  let guard: string | undefined;
  const guardMatch = /^\[([^\]]*)\]\s*(.*)$/.exec(rest);
  if (guardMatch) {
    guard = guardMatch[1]!.trim() || undefined;
    rest = guardMatch[2]!.trim();
  }

  // Extract optional label after colon
  let rawTo = rest;
  let label: string | undefined;
  const labelMatch = /^(.+?)\s*:\s*(.+)$/.exec(rest);
  if (labelMatch) {
    rawTo = labelMatch[1]!.trim();
    label = labelMatch[2]!.trim();
  }

  if (!rawTo) return { ok: false, message: `Missing target node after --> in "${text}"` };

  return { ok: true, value: { from: rawFrom, to: rawTo, guard, label } };
}
