import type { UseCaseRelation, UseCaseRelationKind } from "./model";

/**
 * Discriminated union result type used by the use case grammar.
 * Avoids throwing exceptions so callers can record diagnostics instead.
 */
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

/** Internal descriptor for an arrow token in a use case relationship. */
interface ArrowDef {
  kind: "association" | "dependency" | "generalization";
  /** When `true`, the arrow is written right-to-left and `from`/`to` are swapped. */
  reverse?: boolean;
  /** When explicitly `false`, the association is undirected (`--`). */
  directed?: boolean;
}

/**
 * Supported relationship arrows.
 * Longer tokens are matched first so `--|>` wins over `--`.
 */
const ARROWS: Record<string, ArrowDef> = {
  "-->": { kind: "association" },
  "->":  { kind: "association" },
  "<--": { kind: "association", reverse: true },
  "<-":  { kind: "association", reverse: true },
  "--":  { kind: "association", directed: false },
  "--|>": { kind: "generalization" },
  "<|--": { kind: "generalization", reverse: true },
  "..>": { kind: "dependency" },
  "<..": { kind: "dependency", reverse: true },
};

const ARROW_RE = new RegExp(
  `^\\s*(.+?)\\s*(${Object.keys(ARROWS)
    .sort((a, b) => b.length - a.length)
    .map((a) => a.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&"))
    .join("|")})\\s*(.+?)\\s*$`,
);

/** Strips guillemets, angle brackets, and casing from an include/extend keyword. */
function normalizeStereotype(label: string | undefined): UseCaseRelationKind {
  const word = (label ?? "")
    .replace(/[«»<>"']/g, "")
    .trim()
    .toLowerCase();
  return word === "extend" || word === "extends" ? "extend" : "include";
}

/**
 * Parses a use case relationship string.
 *
 * **Supported syntax:**
 * ```
 * Customer --> Browse catalog          // association (directed)
 * Customer -- Browse catalog           // association (undirected)
 * Base ..> Included : include          // include (default for ..>)
 * Extension ..> Base : extend          // extend
 * Child --|> Parent                    // generalization
 * ```
 *
 * Node names may contain spaces; the arrow token is the separator.
 *
 * @param text - Raw relationship text from the `relations` list.
 */
export function parseUseCaseRelation(text: string): Parsed<UseCaseRelation> {
  const match = ARROW_RE.exec(text);
  if (!match) {
    return {
      ok: false,
      message:
        `Cannot parse relationship "${text}". Expected: Source <arrow> Target [: include|extend] ` +
        `with arrows -->, --, ..>, or --|>.`,
    };
  }

  const [, rawFrom, arrow, rawTargetAndLabel] = match;
  const from = rawFrom!.trim();
  let target = rawTargetAndLabel!.trim();
  let label: string | undefined;

  const colon = target.indexOf(":");
  if (colon >= 0) {
    label = target.slice(colon + 1).trim() || undefined;
    target = target.slice(0, colon).trim();
  }

  if (!from || !target) {
    return { ok: false, message: `Missing source or target node in relationship "${text}"` };
  }

  const def = ARROWS[arrow!]!;
  let kind: UseCaseRelationKind;
  if (def.kind === "dependency") {
    kind = normalizeStereotype(label);
    label = undefined; // rendered as the standard «include» / «extend» stereotype
  } else {
    kind = def.kind;
  }

  const relation: UseCaseRelation = def.reverse
    ? { from: target, to: from, kind }
    : { from, to: target, kind };

  if (label !== undefined) relation.label = label;
  if (def.directed === false) relation.directed = false;
  return { ok: true, value: relation };
}
