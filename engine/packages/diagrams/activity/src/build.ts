import {
  asString, entryText, isMap, isNullNode, isSeq, rangeOf,
  type DiagramModule, type LoadedInline,
} from "@inline/parser";
import type { ActivityEdge, ActivityModel, ActivityNode, ActivityNodeKind } from "./model";
import { parseEdge, parseNodeEntry } from "./grammar";
import { activityModelToScene } from "./toScene";

/**
 * Parses the `model` section of an activity `.inline.yml` into a typed `ActivityModel`.
 *
 * **Expected model shape:**
 * ```yaml
 * model:
 *   nodes:
 *     - start
 *     - action: Receive Order
 *     - decision: In Stock?
 *     - end
 *   edges:
 *     - start --> "Receive Order"
 *     - "In Stock?" -->[yes] "Process Payment"
 * ```
 *
 * **Tolerance rules:**
 * - `nodes` list is optional — any node referenced in an edge but not declared
 *   is auto-created as an `action` node with a `W_IMPLICIT_NODE` warning.
 * - `edges` list is optional — produces isolated nodes (useful during authoring).
 * - Unknown top-level keys in `model` emit `W_UNKNOWN_KEY` warnings.
 *
 * @returns A validated `ActivityModel`, or `null` if unrecoverable errors occurred.
 */
function buildModel(loaded: LoadedInline): ActivityModel | null {
  const { model, ctx, meta } = loaded;
  if (!isMap(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping with `nodes` and/or `edges` lists", rangeOf(model, ctx));
    return null;
  }

  // Collect known top-level keys
  let nodesNode: unknown;
  let edgesNode: unknown;
  for (const p of model.items) {
    const key = asString(p.key);
    if (key === "nodes") { nodesNode = p.value; continue; }
    if (key === "edges") { edgesNode = p.value; continue; }
    ctx.diag.warn("W_UNKNOWN_KEY",
      `Unknown key "${key ?? "?"}" in activity model (expected nodes, edges)`, rangeOf(p.key, ctx));
  }

  const nodeMap = new Map<string, ActivityNode>();
  const nodes: ActivityNode[] = [];

  // --- Parse declared nodes ---
  if (!isNullNode(nodesNode)) {
    if (!isSeq(nodesNode)) {
      ctx.diag.error("E_BAD_NODES", "`nodes` must be a list", rangeOf(nodesNode, ctx));
      return null;
    }
    for (const item of nodesNode.items) {
      const text = entryText(item);
      if (text === undefined) {
        ctx.diag.error("E_BAD_NODE", "Each node entry must be text, e.g. `action: Receive Order` or `start`", rangeOf(item, ctx));
        continue;
      }
      const { kind, name } = parseNodeEntry(text);
      if (nodeMap.has(name)) {
        ctx.diag.warn("W_DUPLICATE_NODE", `Node "${name}" declared more than once; ignoring duplicate`, rangeOf(item, ctx));
        continue;
      }
      const node: ActivityNode = { id: name, kind, label: name };
      nodes.push(node);
      nodeMap.set(name, node);
    }
  }

  // --- Parse edges ---
  const edges: ActivityEdge[] = [];
  if (!isNullNode(edgesNode)) {
    if (!isSeq(edgesNode)) {
      ctx.diag.error("E_BAD_EDGES", "`edges` must be a list", rangeOf(edgesNode, ctx));
      return null;
    }
    for (const item of edgesNode.items) {
      const text = entryText(item);
      if (text === undefined) {
        ctx.diag.error("E_BAD_EDGE", "Each edge must be text, e.g. `start --> Receive Order`", rangeOf(item, ctx));
        continue;
      }
      const r = parseEdge(text);
      if (!r.ok) {
        ctx.diag.error("E_BAD_EDGE", r.message, rangeOf(item, ctx));
        continue;
      }
      // Auto-create implicit nodes used in edges but not declared in `nodes`
      for (const name of [r.value.from, r.value.to]) {
        if (nodeMap.has(name)) continue;
        const kind: ActivityNodeKind = name === "start" ? "start" : name === "end" ? "end" : "action";
        ctx.diag.warn("W_IMPLICIT_NODE",
          `Node "${name}" is used in an edge but not declared in nodes; created as ${kind}`, rangeOf(item, ctx));
        const node: ActivityNode = { id: name, kind, label: name };
        nodes.push(node);
        nodeMap.set(name, node);
      }
      edges.push(r.value);
    }
  }

  if (nodes.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The activity model has no nodes", rangeOf(model, ctx));
    return null;
  }

  return { title: meta.title, nodes, edges };
}

/**
 * The activity diagram `DiagramModule` registered with the engine.
 *
 * - `type`: `"activity"` — matches `meta.type: activity` in `.inline.yml` files.
 */
export const activityModule: DiagramModule<ActivityModel> = {
  type: "activity",
  buildModel,
  toScene: activityModelToScene,
};
