import type { MarkerKind, SceneGraph, SceneNode, Style } from "@inline/core";
import { asString, isMap, isScalar, rangeOf, type LoadedInline } from "@inline/parser";

type MarkerValue = MarkerKind | null;
type RuleStyle = Style & { textFill?: string };
type ArrowStyle = RuleStyle & { markerStart?: MarkerValue; markerEnd?: MarkerValue };

const STYLE_KEYS = [
  "fill", "textFill", "stroke", "strokeWidth", "dash", "radius", "fontSize",
  "fontFamily", "fontWeight", "fontStyle", "textAnchor",
] as const;
const MARKERS: MarkerKind[] = [
  "triangle-hollow", "diamond-hollow", "diamond-filled", "arrow-open",
];
const STRING_KEYS = ["fill", "textFill", "stroke", "dash", "fontFamily"] as const;

function readStyle(
  node: unknown,
  loaded: LoadedInline,
  allowMarkers = false,
): ArrowStyle {
  const result: ArrowStyle = {};
  if (node === undefined) return result;
  if (!isMap(node)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "A style rule must be a mapping", rangeOf(node, loaded.ctx));
    return result;
  }

  for (const pair of node.items) {
    const key = asString(pair.key);
    if (!key) {
      loaded.ctx.diag.warn("W_UNKNOWN_STYLE_KEY", "Style property names must be strings", rangeOf(pair.key, loaded.ctx));
      continue;
    }

    if (allowMarkers && (key === "marker" || key === "markerStart" || key === "markerEnd")) {
      const marker = asString(pair.value);
      if (marker === "none") {
        result[key === "markerStart" ? "markerStart" : "markerEnd"] = null;
      } else if (marker && MARKERS.includes(marker as MarkerKind)) {
        result[key === "markerStart" ? "markerStart" : "markerEnd"] = marker as MarkerKind;
      } else {
        loaded.ctx.diag.warn("W_BAD_STYLE_VALUE",
          `${key} must be one of ${MARKERS.join(", ")}, or "none"`, rangeOf(pair.value, loaded.ctx));
      }
      continue;
    }

    if (!(STYLE_KEYS as readonly string[]).includes(key)) {
      loaded.ctx.diag.warn("W_UNKNOWN_STYLE_KEY", `Unknown style property "${key}"`, rangeOf(pair.key, loaded.ctx));
      continue;
    }

    const value = isScalar(pair.value) ? pair.value.value : undefined;
    if ((STRING_KEYS as readonly string[]).includes(key)) {
      if (typeof value !== "string") {
        loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", `${key} must be a string`, rangeOf(pair.value, loaded.ctx));
        continue;
      }
      result[key as (typeof STRING_KEYS)[number]] = value;
      continue;
    }

    if (key === "fontWeight") {
      if (value === "normal" || value === "bold") result.fontWeight = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'fontWeight must be "normal" or "bold"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "fontStyle") {
      if (value === "normal" || value === "italic") result.fontStyle = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'fontStyle must be "normal" or "italic"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "textAnchor") {
      if (value === "start" || value === "middle" || value === "end") result.textAnchor = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'textAnchor must be "start", "middle", or "end"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (key === "fontSize" && value === 0)) {
      loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", `${key} must be a ${key === "fontSize" ? "positive" : "non-negative"} number`, rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "strokeWidth") result.strokeWidth = value;
    else if (key === "radius") result.radius = value;
    else if (key === "fontSize") result.fontSize = value;
  }
  return result;
}

function readRules(node: unknown, loaded: LoadedInline, allowMarkers = false): Map<string, ArrowStyle> {
  const rules = new Map<string, ArrowStyle>();
  if (node === undefined) return rules;
  if (!isMap(node)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "A style selector section must be a mapping", rangeOf(node, loaded.ctx));
    return rules;
  }
  for (const pair of node.items) {
    const selector = asString(pair.key);
    if (selector === undefined) {
      loaded.ctx.diag.warn("W_BAD_STYLE_KEY", "Style selectors must be strings", rangeOf(pair.key, loaded.ctx));
      continue;
    }
    rules.set(selector, readStyle(pair.value, loaded, allowMarkers));
  }
  return rules;
}

function styleForNode(style: RuleStyle, kind: SceneNode["kind"]): Style {
  const keys: (keyof Style)[] = kind === "rect"
    ? ["fill", "stroke", "strokeWidth", "dash", "radius"]
    : kind === "text"
      ? ["stroke", "strokeWidth", "dash", "fontSize", "fontFamily", "fontWeight", "fontStyle", "textAnchor"]
      : ["fill", "stroke", "strokeWidth", "dash"];
  const selected: Style = {};
  if (kind === "text" && style.textFill !== undefined) selected.fill = style.textFill;
  for (const key of keys) {
    if (kind === "text" && key === "fill") continue;
    const value = style[key];
    if (value !== undefined) Object.assign(selected, { [key]: value });
  }
  return selected;
}

function mergeStyle(node: SceneNode, rules: RuleStyle[]): SceneNode {
  if (node.kind === "group" || rules.length === 0) return node;
  const merged = rules.reduce((style, rule) => ({ ...style, ...styleForNode(rule, node.kind) }), node.style);
  return { ...node, style: merged };
}

function withMarkers(node: SceneNode, rules: ArrowStyle[]): SceneNode {
  if (node.kind !== "path" || rules.length === 0) return node;
  let markerStart = node.markerStart;
  let markerEnd = node.markerEnd;
  for (const rule of rules) {
    if (rule.markerStart !== undefined) markerStart = rule.markerStart ?? undefined;
    if (rule.markerEnd !== undefined) markerEnd = rule.markerEnd ?? undefined;
  }
  return { ...node, markerStart, markerEnd };
}

interface Cascade {
  groupStyles: RuleStyle[];
  arrows: ArrowStyle[];
  inEdge: boolean;
  /**
   * Whether the surrounding semantic group is a box-shaped node (`class` or
   * `action`). The global `style.box` rule must not leak into activity
   * start/end circles, fork/join bars, or other semantic shapes.
   */
  inBox: boolean;
}

function applyCascade(
  node: SceneNode,
  cascade: Cascade,
  rules: {
    box: Style;
    arrow: ArrowStyle;
    groups: Map<string, ArrowStyle>;
    nodes: Map<string, ArrowStyle>;
    edges: Map<string, ArrowStyle>;
  },
): SceneNode {
  if (node.kind === "group") {
    const isEdge = cascade.inEdge || node.role === "edge";
    const inBox = !isEdge && (node.role === "class" || node.role === "action");
    const groupStyles = [...cascade.groupStyles];
    for (const key of [node.role, ...(node.styleGroups ?? [])]) {
      if (key) {
        const groupRule = rules.groups.get(key);
        if (groupRule) groupStyles.push(groupRule);
      }
    }
    const arrows = isEdge
      ? [...cascade.arrows, ...(!cascade.inEdge ? [rules.arrow] : [])]
      : cascade.arrows;
    const individual = node.sourceId
      ? (isEdge ? rules.edges.get(node.sourceId) : rules.nodes.get(node.sourceId))
      : undefined;
    if (individual) {
      if (isEdge) arrows.push(individual);
      else groupStyles.push(individual);
    }
    return {
      ...node,
      children: node.children.map((child) =>
        applyCascade(child, { groupStyles, arrows, inEdge: isEdge, inBox }, rules)),
    };
  }

  const base = cascade.inBox && node.kind === "rect" ? [rules.box] : [];
  const styled = mergeStyle(node, [...base, ...cascade.groupStyles, ...(cascade.inEdge ? cascade.arrows : [])]);
  return cascade.inEdge ? withMarkers(styled, cascade.arrows) : styled;
}

function clearStyleGroups(node: SceneNode): SceneNode {
  if (node.kind !== "group") return node;
  const { styleGroups: _styleGroups, ...group } = node;
  return { ...group, children: node.children.map(clearStyleGroups) };
}

/** Applies the optional style section to the scene graph without changing the model or layout. */
export function applyStyles(scene: SceneGraph, loaded: LoadedInline): SceneGraph {
  if (loaded.style === undefined)
    return { ...scene, root: scene.root.map(clearStyleGroups) };
  if (!isMap(loaded.style)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "`style` must be a mapping", rangeOf(loaded.style, loaded.ctx));
    return { ...scene, root: scene.root.map(clearStyleGroups) };
  }

  const sections = new Map<string, unknown>();
  for (const pair of loaded.style.items) {
    const key = asString(pair.key);
    if (!key || !["box", "arrow", "groups", "nodes", "edges"].includes(key)) {
      loaded.ctx.diag.warn("W_UNKNOWN_STYLE_KEY",
        `Unknown style section "${key ?? "?"}" (expected box, arrow, groups, nodes, or edges)`,
        rangeOf(pair.key, loaded.ctx));
      continue;
    }
    sections.set(key, pair.value);
  }

  const rules = {
    box: readStyle(sections.get("box"), loaded),
    arrow: readStyle(sections.get("arrow"), loaded, true),
    groups: readRules(sections.get("groups"), loaded),
    nodes: readRules(sections.get("nodes"), loaded),
    edges: readRules(sections.get("edges"), loaded, true),
  };
  const root = scene.root.map((node) =>
    clearStyleGroups(applyCascade(node, { groupStyles: [], arrows: [], inEdge: false, inBox: false }, rules)));
  return { ...scene, root };
}
