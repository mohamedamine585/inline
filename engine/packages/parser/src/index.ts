import { LineCounter, isMap, isScalar, parseDocument, type Pair, type YAMLMap } from "yaml";
import type { Diagnostics, Direction, LayoutEngine, Range, SceneGraph, TextMeasurer } from "@inline/core";

// Re-exported so diagram packages don't depend on `yaml` directly.
export { isMap, isScalar, isSeq } from "yaml";
export type { Node, Pair, Scalar, YAMLMap, YAMLSeq } from "yaml";

/** Shared parse context threaded through all YAML helper functions. */
export interface SourceContext {
  /** YAML `LineCounter` used to convert byte offsets to line/col positions. */
  lc: LineCounter;
  /** Active diagnostics collector for recording errors and warnings. */
  diag: Diagnostics;
}

/**
 * Converts a pair of byte offsets from the YAML AST into a human-readable
 * `Range` with 1-based line and column numbers.
 *
 * @internal Used by `rangeOf` and `loadInline`.
 */
function toRange(start: number, end: number, lc: LineCounter): Range {
  const s = lc.linePos(start);
  const e = lc.linePos(end);
  return {
    start: { line: s.line, col: s.col, offset: start },
    end: { line: e.line, col: e.col, offset: end },
  };
}

/**
 * Returns the source `Range` (line/col span) of any YAML AST node,
 * or `undefined` if the node carries no position information.
 *
 * @param node - Any value from the YAML AST.
 * @param ctx - Parse context providing the `LineCounter`.
 */
export function rangeOf(node: unknown, ctx: SourceContext): Range | undefined {
  const r = (node as { range?: [number, number, number] | null } | null)?.range;
  return r ? toRange(r[0], r[1], ctx.lc) : undefined;
}

/**
 * Extracts the string value from a YAML scalar node.
 * Coerces numbers and booleans to strings.
 *
 * @returns The string value, or `undefined` if the node is not a scalar.
 */
export function asString(node: unknown): string | undefined {
  if (!isScalar(node)) return undefined;
  const v = node.value;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return undefined;
}

/**
 * Returns `true` if the node is `null`, `undefined`, or a YAML scalar with
 * a `null` value (e.g. a bare key like `Premium:` with nothing under it).
 */
export function isNullNode(node: unknown): boolean {
  return node == null || (isScalar(node) && node.value == null);
}

/**
 * Finds a key-value pair inside a `YAMLMap` by string key.
 *
 * @param map - The YAML mapping node to search.
 * @param key - The key name to look for.
 * @returns The matching `Pair`, or `undefined` if not found.
 */
export function findPair(map: YAMLMap, key: string): Pair | undefined {
  return map.items.find((p) => asString(p.key) === key);
}

/**
 * Normalises a YAML list entry back to its original text form.
 *
 * **Problem**: YAML automatically parses `- id: UUID` as a one-entry map
 * `{ id: "UUID" }` rather than the string `"id: UUID"`.
 *
 * **Solution**: Reconstructs the original text so the downstream member
 * and relation grammar can parse it uniformly as a string.
 *
 * @param node - A YAML list item (scalar or single-entry map).
 * @returns The reconstructed text string, or `undefined` if the node shape
 *   is unexpected.
 */
export function entryText(node: unknown): string | undefined {
  const s = asString(node);
  if (s !== undefined) return s;
  if (isMap(node) && node.items.length === 1) {
    const p = node.items[0]!;
    const k = asString(p.key);
    if (k === undefined) return undefined;
    if (isNullNode(p.value)) return k;
    const v = asString(p.value);
    return v === undefined ? undefined : `${k}: ${v}`;
  }
  return undefined;
}

/**
 * Parsed contents of a `.inline.yml` file's `meta` section.
 * All diagram metadata lives here — the type selector, format version, and title.
 */
export interface InlineMeta {
  /** Format version (`meta.inline`), if present. Should be `1`. */
  inline?: number;
  /** Diagram type key (e.g. `"class"`). Used to look up the diagram module. */
  type: string;
  /** Optional accessible diagram title (`meta.title`). */
  title?: string;
  /** Source range of `meta.type` value, for error highlighting. */
  typeRange?: Range;
}

/**
 * Result of a successful `loadInline()` call.
 * Packages the four top-level sections of an `.inline.yml` file along with
 * the parse context needed for source-mapped diagnostics in later stages.
 */
export interface LoadedInline {
  meta: InlineMeta;
  /** Raw YAML AST node for the `model` section. Diagram modules interpret this. */
  model: unknown;
  /** Reserved for milestone 4: per-node and per-relation style overrides. */
  style?: unknown;
  /** Reserved for milestone 3: per-node layout constraints. */
  layout?: unknown;
  /** Source context (LineCounter + Diagnostics) for subsequent parsing stages. */
  ctx: SourceContext;
}

/**
 * Runtime environment injected into every diagram module's `toScene()` call.
 * Provides the two engine-level services that diagram modules need:
 * text measurement for pre-layout sizing, and the layout engine itself.
 */
export interface DiagramEnv {
  measurer: TextMeasurer;
  layout: LayoutEngine;
  direction: Direction;
}

/**
 * Contract every diagram type must implement.
 * The engine discovers diagram types at startup and stores them in a registry
 * keyed by `type`. Adding a new diagram = one new object implementing this interface.
 *
 * @template M - The domain model type for this diagram kind (e.g. `ClassModel`).
 *
 * @example
 * ```ts
 * export const myModule: DiagramModule<MyModel> = {
 *   type: "my-diagram",
 *   buildModel(loaded) { ... },
 *   toScene(model, env) { ... },
 * };
 * ```
 */
export interface DiagramModule<M> {
  /** Unique type key matching `meta.type` in the YAML file. */
  type: string;
  /**
   * Parses the raw `model` YAML node into a typed domain model.
   * Should record all validation errors/warnings via `loaded.ctx.diag`.
   * @returns The domain model, or `null` if unrecoverable errors were found.
   */
  buildModel(loaded: LoadedInline): M | null;
  /**
   * Converts the domain model into a serializable `SceneGraph`.
   * May be async (e.g. because layout requires async ELK calls).
   */
  toScene(model: M, env: DiagramEnv): Promise<SceneGraph>;
}

const DIRECTIONS: Direction[] = ["TB", "LR", "BT", "RL"];

/**
 * Reads the `layout.direction` field from the loaded inline file and returns
 * a validated `Direction` enum value.
 *
 * Emits a `W_BAD_DIRECTION` warning and falls back to `fallback` if the
 * value is unrecognised or missing.
 *
 * @param loaded - The parsed inline file.
 * @param fallback - Direction to use when none is specified. Defaults to `"TB"`.
 */
export function readLayoutOptions(loaded: LoadedInline, fallback: Direction = "TB"): Direction {
  const node = loaded.layout;
  if (!isMap(node)) return fallback;
  const pair = findPair(node, "direction");
  if (!pair) return fallback;
  const v = asString(pair.value)?.toUpperCase();
  if (v && (DIRECTIONS as string[]).includes(v)) return v as Direction;
  loaded.ctx.diag.warn("W_BAD_DIRECTION", `layout.direction must be one of ${DIRECTIONS.join(", ")}; using ${fallback}`, rangeOf(pair.value, loaded.ctx));
  return fallback;
}

const SECTIONS = ["meta", "model", "style", "layout"];

/**
 * **Stage 1 & 2 of the rendering pipeline**: Parses raw YAML text and
 * validates its top-level structure, returning a typed `LoadedInline` object.
 *
 * Performs the following checks (in order):
 * 1. YAML syntax validation — errors are forwarded to `diag` with line/col.
 * 2. Root must be a YAML mapping.
 * 3. Unknown top-level keys emit `W_UNKNOWN_SECTION` warnings.
 * 4. `meta` and `model` sections must both be present.
 * 5. `meta.type` must be a non-empty string.
 * 6. `meta.inline` version must be `1` (warns otherwise).
 *
 * @param text - Raw UTF-8 contents of the `.inline.yml` file.
 * @param diag - Diagnostics collector to receive errors and warnings.
 * @returns A `LoadedInline` on success, or `null` if unrecoverable errors occurred.
 *
 * @example
 * ```ts
 * const diag = createDiagnostics();
 * const loaded = loadInline(source, diag);
 * if (!loaded) return { diagnostics: diag.items }; // parse failed
 * ```
 */
export function loadInline(text: string, diag: Diagnostics): LoadedInline | null {
  const lc = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lc, uniqueKeys: true, prettyErrors: false });
  const ctx: SourceContext = { lc, diag };

  for (const e of doc.errors)
    diag.error(`YAML_${e.code}`, e.message.split("\n")[0] ?? e.message, toRange(e.pos[0], e.pos[1], lc));
  for (const w of doc.warnings)
    diag.warn(`YAML_${w.code}`, w.message.split("\n")[0] ?? w.message, toRange(w.pos[0], w.pos[1], lc));
  if (doc.errors.length > 0) return null;

  const root = doc.contents;
  if (!isMap(root)) {
    diag.error("E_NOT_A_MAP", "An inline file must be a YAML mapping with `meta` and `model` sections");
    return null;
  }

  const sections = new Map<string, Pair>();
  for (const p of root.items) {
    const name = asString(p.key);
    if (name === undefined || !SECTIONS.includes(name)) {
      diag.warn("W_UNKNOWN_SECTION",
        `Unknown top-level section "${name ?? "?"}" (expected ${SECTIONS.join(", ")})`, rangeOf(p.key, ctx));
      continue;
    }
    sections.set(name, p);
  }

  const metaPair = sections.get("meta");
  const modelPair = sections.get("model");
  if (!metaPair) diag.error("E_MISSING_META", "Missing `meta` section (needs at least `type`)");
  if (!modelPair) diag.error("E_MISSING_MODEL", "Missing `model` section");
  if (!metaPair || !modelPair) return null;

  const metaNode = metaPair.value;
  if (!isMap(metaNode)) {
    diag.error("E_BAD_META", "`meta` must be a mapping, e.g. `type: class`", rangeOf(metaPair.key, ctx));
    return null;
  }
  const typePair = findPair(metaNode, "type");
  const type = typePair ? asString(typePair.value) : undefined;
  if (!type) {
    diag.error("E_MISSING_TYPE", 'meta.type is required, e.g. "type: class"', rangeOf(metaNode, ctx) ?? rangeOf(metaPair.key, ctx));
    return null;
  }

  const verPair = findPair(metaNode, "inline");
  if (verPair) {
    const v = isScalar(verPair.value) ? verPair.value.value : undefined;
    if (v !== 1) diag.warn("W_FORMAT_VERSION", `Unsupported format version ${String(v)}; this engine reads version 1`, rangeOf(verPair.value, ctx));
  }
  const titlePair = findPair(metaNode, "title");

  return {
    meta: {
      inline: verPair && isScalar(verPair.value) && typeof verPair.value.value === "number" ? verPair.value.value : undefined,
      type,
      title: titlePair ? asString(titlePair.value) : undefined,
      typeRange: rangeOf(typePair?.value, ctx),
    },
    model: modelPair.value,
    style: sections.get("style")?.value,
    layout: sections.get("layout")?.value,
    ctx,
  };
}
