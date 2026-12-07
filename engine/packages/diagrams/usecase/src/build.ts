import {
  asString, entryText, isMap, isNullNode, isSeq, rangeOf,
  type DiagramModule, type LoadedInline, type SourceContext,
} from "@inline/parser";
import type {
  UseCaseActor, UseCaseComponent, UseCaseModel, UseCaseNode, UseCaseNodeKind, UseCaseRelation,
} from "./model";
import { parseUseCaseRelation } from "./grammar";
import { useCaseModelToScene } from "./toScene";

/**
 * Reads a YAML list of names into a de-duplicated list.
 * Emits a warning for duplicates and an error for malformed entries.
 */
function readNames(node: unknown, section: string, ctx: SourceContext): string[] {
  if (isNullNode(node)) return [];
  if (!isSeq(node)) {
    ctx.diag.error("E_BAD_LIST", `\`${section}\` must be a list of names`, rangeOf(node, ctx));
    return [];
  }

  const names: string[] = [];
  const seen = new Set<string>();
  for (const item of node.items) {
    const raw = entryText(item);
    const name = raw?.trim();
    if (!name) {
      ctx.diag.error("E_BAD_NAME", `Each ${section} entry must be a non-empty name`, rangeOf(item, ctx));
      continue;
    }
    if (seen.has(name)) {
      ctx.diag.warn("W_DUPLICATE_NODE", `${section} entry "${name}" is declared more than once; ignoring duplicate`, rangeOf(item, ctx));
      continue;
    }
    seen.add(name);
    names.push(name);
  }
  return names;
}

/**
 * Validates that a relationship connects the right kinds of nodes.
 * UML use case diagrams only allow:
 * - associations between an actor and a use case,
 * - associations between a component and a use case (or another component),
 * - include/extend between use cases,
 * - generalization between two nodes of the same kind.
 *
 * @returns A human-readable error, or `undefined` when the pairing is valid.
 */
function relationTypeError(
  kind: UseCaseRelation["kind"],
  from: UseCaseNodeKind,
  to: UseCaseNodeKind,
): string | undefined {
  if (kind === "generalization") {
    return from === to
      ? undefined
      : "Generalization must connect two nodes of the same kind (actor, use case, or component)";
  }
  if (kind === "include" || kind === "extend") {
    return from === "usecase" && to === "usecase"
      ? undefined
      : `«${kind}» must connect two use cases`;
  }
  const valid =
    (from === "actor" && to === "usecase") ||
    (from === "usecase" && to === "actor") ||
    (from === "component" && (to === "usecase" || to === "component")) ||
    (from === "usecase" && to === "component");
  return valid
    ? undefined
    : "An association must connect an actor to a use case, or a component to a use case or another component";
}

/**
 * **Build-model stage**: Converts the raw `model` YAML AST into a
 * validated `UseCaseModel`.
 *
 * Expected shape:
 * ```yaml
 * model:
 *   system: Online Shop
 *   actors: [Customer, Administrator]
 *   usecases: [Browse catalog, Place order]
 *   components: [Payment Gateway]
 *   relations:
 *     - Customer --> Browse catalog
 *     - Place order ..> Pay : include
 *     - Place order --> Payment Gateway
 * ```
 *
 * Names are semantic identifiers. Relationships may only reference declared
 * names; unknown names produce `E_UNKNOWN_NODE` so typos are not silently
 * turned into extra nodes.
 */
function buildModel(loaded: LoadedInline): UseCaseModel | null {
  const { model, ctx, meta } = loaded;
  if (!isMap(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping with actors, usecases, and optional system/relations", rangeOf(model, ctx));
    return null;
  }

  let systemNode: unknown;
  let actorsNode: unknown;
  let useCasesNode: unknown;
  let componentsNode: unknown;
  let relationsNode: unknown;

  for (const pair of model.items) {
    const key = asString(pair.key);
    if (key === "system") { systemNode = pair.value; continue; }
    if (key === "actors") { actorsNode = pair.value; continue; }
    if (key === "usecases") { useCasesNode = pair.value; continue; }
    if (key === "components") { componentsNode = pair.value; continue; }
    if (key === "relations") { relationsNode = pair.value; continue; }
    ctx.diag.warn("W_UNKNOWN_KEY",
      `Unknown key "${key ?? "?"}" in use case model (expected system, actors, usecases, components, relations)`,
      rangeOf(pair.key, ctx));
  }

  let system: string | undefined;
  if (!isNullNode(systemNode)) {
    system = asString(systemNode)?.trim();
    if (!system) ctx.diag.error("E_BAD_SYSTEM", "`system` must be a non-empty text label", rangeOf(systemNode, ctx));
  }

  const actorNames = readNames(actorsNode, "actors", ctx);
  const useCaseNames = readNames(useCasesNode, "usecases", ctx);
  const componentNames = readNames(componentsNode, "components", ctx);

  // A name must identify exactly one node so relationships stay unambiguous.
  const known = new Map<string, UseCaseNodeKind>();
  for (const name of actorNames) known.set(name, "actor");
  for (const name of useCaseNames) {
    if (known.has(name)) {
      ctx.diag.error("E_DUPLICATE_NODE", `"${name}" is declared more than once (actor, use case, or component)`, rangeOf(useCasesNode, ctx));
      continue;
    }
    known.set(name, "usecase");
  }
  for (const name of componentNames) {
    if (known.has(name)) {
      ctx.diag.error("E_DUPLICATE_NODE", `"${name}" is declared more than once (actor, use case, or component)`, rangeOf(componentsNode, ctx));
      continue;
    }
    known.set(name, "component");
  }

  const actors: UseCaseActor[] = actorNames.map((id) => ({ id }));
  const useCases: UseCaseNode[] = useCaseNames
    .filter((name) => known.get(name) === "usecase")
    .map((id) => ({ id }));
  const components: UseCaseComponent[] = componentNames
    .filter((name) => known.get(name) === "component")
    .map((id) => ({ id }));

  if (actors.length === 0 && useCases.length === 0 && components.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The use case model has no actors, use cases, or components", rangeOf(model, ctx));
    return null;
  }

  const relations: UseCaseRelation[] = [];
  if (!isNullNode(relationsNode)) {
    if (!isSeq(relationsNode)) {
      ctx.diag.error("E_BAD_RELATIONS", "`relations` must be a list", rangeOf(relationsNode, ctx));
    } else {
      for (const item of relationsNode.items) {
        const text = entryText(item);
        if (text === undefined) {
          ctx.diag.error("E_BAD_RELATION",
            "A relationship must be text like `Customer --> Browse catalog` or `Base ..> Included : include`",
            rangeOf(item, ctx));
          continue;
        }
        const parsed = parseUseCaseRelation(text);
        if (!parsed.ok) {
          ctx.diag.error("E_BAD_RELATION", parsed.message, rangeOf(item, ctx));
          continue;
        }
        const relation = parsed.value;
        let valid = true;
        for (const name of [relation.from, relation.to]) {
          if (known.has(name)) continue;
          ctx.diag.error("E_UNKNOWN_NODE",
            `Relationship references "${name}", which is not declared in actors or usecases`,
            rangeOf(item, ctx));
          valid = false;
        }
        if (!valid) continue;
        const typeError = relationTypeError(
          relation.kind,
          known.get(relation.from)!,
          known.get(relation.to)!,
        );
        if (typeError) {
          ctx.diag.error("E_BAD_RELATION_TYPE", typeError, rangeOf(item, ctx));
          continue;
        }
        relations.push(relation);
      }
    }
  }

  return { title: meta.title, system, actors, useCases, components, relations };
}

/**
 * The use case diagram `DiagramModule` registered with the engine.
 *
 * - `type`: `"usecase"` — matches `meta.type: usecase`.
 * - `minFormatVersion`: `2` — use case diagrams are an Inline v2 feature.
 * - `defaultDirection`: `"LR"` — actors read naturally on the left.
 */
export const useCaseModule: DiagramModule<UseCaseModel> = {
  type: "usecase",
  minFormatVersion: 2,
  defaultDirection: "LR",
  buildModel,
  toScene: useCaseModelToScene,
};
