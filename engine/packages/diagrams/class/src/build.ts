import type { Range } from "@inline/core";
import {
  asString, entryText, isMap, isNullNode, isSeq, rangeOf,
  type DiagramModule, type LoadedInline, type SourceContext,
} from "@inline/parser";
import type { ClassModel, ClassNode, Relation } from "./model";
import { parseMember, parseRelation } from "./grammar";
import { classModelToScene } from "./toScene";

/** Regex to validate class names: must be a valid identifier. */
const CLASS_NAME = /^[A-Za-z_]\w*$/;

/**
 * Builds a single `ClassNode` from its YAML value node.
 *
 * Accepts two shorthand forms:
 * - **Sequence shorthand**: `Customer: [id: UUID, ...]` — the value is directly
 *   treated as the members list.
 * - **Map form**: `Customer: { stereotype: ..., tags: ..., members: [...] }` — allows
 *   specifying stereotype and tags alongside the members.
 *
 * Unknown keys under a class emit a `W_UNKNOWN_KEY` warning but do not stop rendering.
 *
 * @param name - Class identifier (already validated by the caller).
 * @param value - Raw YAML node representing the class body.
 * @param ctx - Source context for diagnostics and range resolution.
 * @returns A `ClassNode` (possibly with empty compartments on error).
 */
function buildClass(name: string, value: unknown, ctx: SourceContext): ClassNode {
  const cls: ClassNode = { name, attributes: [], methods: [] };
  if (isNullNode(value)) return cls; // `Premium:` with nothing under it is a valid empty class

  let members: unknown;
  if (isSeq(value)) {
    members = value; // shorthand: `Customer: [id: UUID, ...]`
  } else if (isMap(value)) {
    for (const p of value.items) {
      const key = asString(p.key);
      if (key === "members") members = p.value;
      else if (key === "stereotype") {
        const s = asString(p.value);
        if (s === undefined) ctx.diag.error("E_BAD_STEREOTYPE", "stereotype must be text", rangeOf(p.value, ctx));
        else cls.stereotype = s;
      } else if (key === "tags") {
        if (!isSeq(p.value)) ctx.diag.error("E_BAD_TAGS", "tags must be a list, e.g. [entity, aggregate]", rangeOf(p.value, ctx));
        else cls.tags = p.value.items.map(asString).filter((t): t is string => t !== undefined);
      } else {
        ctx.diag.warn("W_UNKNOWN_KEY",
          `Unknown key "${key ?? "?"}" in class ${name} (expected members, tags, stereotype)`, rangeOf(p.key, ctx));
      }
    }
  } else {
    ctx.diag.error("E_BAD_CLASS", `Class ${name} must be a mapping or a list of members`, rangeOf(value, ctx));
    return cls;
  }

  if (isNullNode(members)) return cls;
  if (!isSeq(members)) {
    ctx.diag.error("E_BAD_MEMBERS", `members of ${name} must be a list`, rangeOf(members, ctx));
    return cls;
  }
  for (const item of members.items) {
    const text = entryText(item);
    if (text === undefined) {
      ctx.diag.error("E_BAD_MEMBER", "A member must be text like `id: UUID` or `place(): Order`", rangeOf(item, ctx));
      continue;
    }
    const r = parseMember(text);
    if (!r.ok) {
      ctx.diag.error("E_BAD_MEMBER", r.message, rangeOf(item, ctx));
      continue;
    }
    (r.value.kind === "method" ? cls.methods : cls.attributes).push(r.value);
  }
  return cls;
}

/**
 * **Stage 3 of the pipeline**: Converts the raw `model` YAML AST into a
 * fully typed and validated `ClassModel`.
 *
 * **Key behaviors:**
 * - Iterates over top-level keys in `model`, treating each as a class name.
 * - The special key `relations` is extracted and parsed separately.
 * - **Implicit class generation**: If a relation references a class name that
 *   was not declared in `model`, the class is automatically created as an empty
 *   stub and a `W_IMPLICIT_CLASS` warning is emitted. This keeps the diagram
 *   forgiving for partially-written diagrams.
 *
 * @param loaded - The parsed inline file from `loadInline()`.
 * @returns A `ClassModel`, or `null` if unrecoverable errors were recorded.
 */
function buildModel(loaded: LoadedInline): ClassModel | null {
  const { model, ctx, meta } = loaded;
  if (!isMap(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping of class names (plus an optional `relations` list)", rangeOf(model, ctx));
    return null;
  }

  const classes: ClassNode[] = [];
  let relationsNode: unknown;
  for (const p of model.items) {
    const name = asString(p.key);
    if (name === undefined) {
      ctx.diag.error("E_BAD_CLASS_NAME", "Class names must be text", rangeOf(p.key, ctx));
      continue;
    }
    if (name === "relations") {
      relationsNode = p.value;
      continue;
    }
    if (!CLASS_NAME.test(name))
      ctx.diag.error("E_BAD_CLASS_NAME", `"${name}" is not a valid class name (letters, digits, underscore)`, rangeOf(p.key, ctx));
    classes.push(buildClass(name, p.value, ctx));
  }

  const relations: Relation[] = [];
  const relRanges: (Range | undefined)[] = [];
  if (!isNullNode(relationsNode)) {
    if (!isSeq(relationsNode)) {
      ctx.diag.error("E_BAD_RELATIONS", "relations must be a list", rangeOf(relationsNode, ctx));
    } else {
      for (const item of relationsNode.items) {
        const text = entryText(item);
        if (text === undefined) {
          ctx.diag.error("E_BAD_RELATION", "A relation must be text like `Customer 1 -> * Order : places`", rangeOf(item, ctx));
          continue;
        }
        const r = parseRelation(text);
        if (!r.ok) {
          ctx.diag.error("E_BAD_RELATION", r.message, rangeOf(item, ctx));
          continue;
        }
        relations.push(r.value);
        relRanges.push(rangeOf(item, ctx));
      }
    }
  }

  // Forgiving by design: a relation may mention a class that has no entry; we create it and warn.
  const declared = new Set(classes.map((c) => c.name));
  relations.forEach((r, i) => {
    for (const name of [r.from, r.to]) {
      if (declared.has(name)) continue;
      ctx.diag.warn("W_IMPLICIT_CLASS", `Class "${name}" is used in a relation but not declared in model; created it`, relRanges[i]);
      declared.add(name);
      classes.push({ name, attributes: [], methods: [] });
    }
  });

  if (classes.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The model has no classes", rangeOf(model, ctx));
    return null;
  }
  return { title: meta.title, classes, relations };
}

/**
 * The class diagram `DiagramModule` registered with the engine.
 *
 * - `type`: `"class"` — matches `meta.type: class` in `.inline.yml` files.
 * - `buildModel`: Delegates to the local `buildModel()` function above.
 * - `toScene`: Delegates to `classModelToScene()` from `./toScene`.
 */
export const classModule: DiagramModule<ClassModel> = {
  type: "class",
  buildModel,
  toScene: classModelToScene,
};
