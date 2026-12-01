import type { ClassMember, Relation, RelationKind } from "./model";

/**
 * Discriminated union result type used by all grammar parsers.
 * Avoids throwing exceptions so callers can record errors through the
 * `Diagnostics` interface without unwinding the call stack.
 */
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

// ---------------------------------------------------------------- members

/**
 * Regex grammar for a single class member (attribute or method).
 *
 * Captures (all optional except `name`):
 * 1. `visibility` — one of `+`, `-`, `#`, `~`
 * 2. `name` — identifier
 * 3. `parens` — full `(params)` group, present only for methods
 * 4. `params` — inner parameter list (may be empty)
 * 5. `type` — everything after `: ` (return type or attribute type)
 *
 * @example
 * - `"+ id: UUID"`  → visibility=`+`, name=`id`, type=`UUID`
 * - `"place(): Order"` → name=`place`, parens=`()`, type=`Order`
 */
const MEMBER_RE = /^\s*([+\-#~])?\s*([A-Za-z_$][\w$]*)\s*(\(([^)]*)\))?\s*(?::\s*(.+?))?\s*$/;

/**
 * Parses a single class member string into a typed `ClassMember`.
 *
 * Supported syntax: `[visibility] name [(params)] [: type]`
 *
 * - Visibility prefix: `+` (public), `-` (private), `#` (protected), `~` (package).
 * - Parentheses determine kind: present → `"method"`, absent → `"attribute"`.
 * - Type is everything after the first `:` (supports generics like `List<Item>`).
 *
 * @param text - Raw member string from the YAML file.
 * @returns `{ ok: true, value }` on success or `{ ok: false, message }` on parse failure.
 *
 * @example
 * ```ts
 * parseMember("+ id: UUID")         // → { kind: "attribute", visibility: "+", name: "id", type: "UUID" }
 * parseMember("place(): Order")     // → { kind: "method", name: "place", type: "Order" }
 * parseMember("id UUID")            // → { ok: false, message: "Cannot parse member..." }
 * ```
 */
export function parseMember(text: string): Parsed<ClassMember> {
  const m = MEMBER_RE.exec(text);
  if (!m) {
    return {
      ok: false,
      message: `Cannot parse member "${text}". Expected: [+|-|#|~] name [: Type] or name(params) [: ReturnType]. ` +
        `Quote the whole item if it contains special characters.`,
    };
  }
  const [, vis, name, parens, params, type] = m;
  const isMethod = parens !== undefined;
  const text2 =
    (vis ? `${vis} ` : "") + name + (isMethod ? `(${(params ?? "").trim()})` : "") + (type ? `: ${type}` : "");
  return {
    ok: true,
    value: {
      text: text2,
      kind: isMethod ? "method" : "attribute",
      visibility: vis as ClassMember["visibility"],
      name,
      type,
    },
  };
}

// -------------------------------------------------------------- relations

/** Internal descriptor for a parsed arrow token. */
interface ArrowDef {
  kind: RelationKind;
  /**
   * When `true`, the arrow is written right-to-left in YAML
   * (e.g. `<|--`), so `from` and `to` must be swapped after parsing.
   */
  reverse?: boolean;
  /**
   * When explicitly `false`, the association has no arrowhead (undirected).
   * Only applies to `--`.
   */
  directed?: boolean;
}

/**
 * Map from arrow token to its semantic definition.
 * Keys are sorted longest-first in `REL_RE` so longer tokens match before
 * shorter prefixes (e.g. `--|>` before `--`).
 */
const ARROWS: Record<string, ArrowDef> = {
  "--|>": { kind: "inheritance" },
  "<|--": { kind: "inheritance", reverse: true },
  "..|>": { kind: "realization" },
  "<|..": { kind: "realization", reverse: true },
  "*--":  { kind: "composition" },      // left is the whole (composition source)
  "--*":  { kind: "composition", reverse: true },
  "o--":  { kind: "aggregation" },
  "--o":  { kind: "aggregation", reverse: true },
  "-->":  { kind: "association" },
  "->":   { kind: "association" },
  "<--":  { kind: "association", reverse: true },
  "<-":   { kind: "association", reverse: true },
  "--":   { kind: "association", directed: false },
  "..>":  { kind: "dependency" },
  "<..":  { kind: "dependency", reverse: true },
};

const IDENT = "[A-Za-z_]\\w*";
const MULT = `"[^"]*"|[\\w.*]+`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
const arrowAlt = Object.keys(ARROWS).sort((a, b) => b.length - a.length).map(esc).join("|");

/**
 * Full relation regex.
 * Captures: `left [leftMult] <arrow> [rightMult] right [: label]`
 */
const REL_RE = new RegExp(
  `^\\s*(${IDENT})\\s+(?:(${MULT})\\s+)?(${arrowAlt})\\s+(?:(${MULT})\\s+)?(${IDENT})\\s*(?:\\:\\s*(.+?))?\\s*$`,
);

/**
 * Keyword shorthand regex: `A extends B` or `A implements B`.
 * This is an alias for the arrow forms `--|>` and `..|>`.
 */
const KW_RE = new RegExp(`^\\s*(${IDENT})\\s+(extends|implements)\\s+(${IDENT})\\s*(?:\\:\\s*(.+?))?\\s*$`);

/** Strips surrounding double-quotes from a multiplicity string if present. */
const unquote = (s: string | undefined) => (s === undefined ? undefined : s.replace(/^"(.*)"$/, "$1"));

/**
 * Parses a relation string into a typed `Relation`.
 *
 * **Direction normalization**: Regardless of which direction the user writes
 * the arrow, the resulting `Relation` always places the child/source/part in
 * `from` and the parent/target/whole in `to`.
 *
 * **Supported syntax:**
 * - Arrow form: `A [mult] <arrow> [mult] B [: label]`
 * - Keyword form: `A extends B` / `A implements B [: label]`
 *
 * @param text - Raw relation string from the YAML file.
 * @returns `{ ok: true, value }` on success or `{ ok: false, message }` on failure.
 *
 * @example
 * ```ts
 * parseRelation("Premium --|> Customer")
 * // → { from: "Premium", to: "Customer", kind: "inheritance" }
 *
 * parseRelation("Customer 1 -> * Order : places")
 * // → { from: "Customer", to: "Order", kind: "association", fromMult: "1", toMult: "*", label: "places" }
 *
 * parseRelation('Order "1..*" --* "1" Cart')
 * // → { from: "Cart", to: "Order", kind: "composition", fromMult: "1", toMult: "1..*" }
 * ```
 */
export function parseRelation(text: string): Parsed<Relation> {
  const kw = KW_RE.exec(text);
  if (kw) {
    const [, from, word, to, label] = kw;
    return { ok: true, value: { from: from!, to: to!, kind: word === "extends" ? "inheritance" : "realization", label } };
  }
  const m = REL_RE.exec(text);
  if (!m) {
    return {
      ok: false,
      message: `Cannot parse relation "${text}". Expected: A [mult] <arrow> [mult] B [: label] with spaces around the arrow ` +
        `(arrows: --|>  ..|>  *--  o--  ->  -->  ..>  --), or "A extends B" / "A implements B".`,
    };
  }
  const [, left, leftMult, arrow, rightMult, right, label] = m;
  const def = ARROWS[arrow!]!;
  const lm = unquote(leftMult);
  const rm = unquote(rightMult);
  const rel: Relation = def.reverse
    ? { from: right!, to: left!, kind: def.kind, fromMult: rm, toMult: lm, label }
    : { from: left!, to: right!, kind: def.kind, fromMult: lm, toMult: rm, label };
  if (def.directed === false) rel.directed = false;
  return { ok: true, value: rel };
}
