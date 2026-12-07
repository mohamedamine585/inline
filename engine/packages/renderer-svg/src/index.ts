import type { MarkerKind, SceneGraph, SceneNode, Style } from "@inline/core";

/** Escapes XML special characters to prevent malformed SVG output. */
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Formats a number for SVG coordinates with at most 2 decimal places,
 * preventing floating-point noise like `123.00000000001`.
 */
const num = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Converts a `Style` object into a string of SVG presentation attributes.
 *
 * @param s - The style to serialize.
 * @param isText - When `true`, omits the default `fill="none"` fallback
 *   so text elements inherit their fill from the style object directly.
 * @returns Space-separated SVG attribute key-value pairs ready for inlining.
 */
function styleAttrs(s: Style, isText: boolean): string {
  const a: string[] = [];
  if (s.fill !== undefined) a.push(`fill="${esc(s.fill)}"`);
  else if (!isText) a.push(`fill="none"`);
  if (s.stroke) a.push(`stroke="${esc(s.stroke)}"`);
  if (s.strokeWidth !== undefined) a.push(`stroke-width="${s.strokeWidth}"`);
  if (s.dash) a.push(`stroke-dasharray="${esc(s.dash)}"`);
  if (s.fontSize) a.push(`font-size="${s.fontSize}"`);
  if (s.fontFamily) a.push(`font-family="${esc(s.fontFamily)}"`);
  if (s.fontWeight && s.fontWeight !== "normal") a.push(`font-weight="${s.fontWeight}"`);
  if (s.fontStyle && s.fontStyle !== "normal") a.push(`font-style="${s.fontStyle}"`);
  if (s.textAnchor) a.push(`text-anchor="${s.textAnchor}"`);
  return a.join(" ");
}

/**
 * Generates a stable, unique `<marker>` element `id` by combining the
 * marker kind and color, stripping non-alphanumeric characters.
 */
const markerId = (k: MarkerKind, color: string) => `m-${k}-${color.replace(/[^a-z0-9]/gi, "")}`;

/**
 * Generates a single SVG `<marker>` definition string.
 *
 * All markers share the same coordinate convention:
 * - `viewBox="0 0 14 12"` with the **tip at `x=12, y=6`** (`refX="12", refY="6"`).
 * - `orient="auto-start-reverse"` lets the same marker be used at both
 *   the start and end of a path and auto-orient correctly.
 * - `markerUnits="userSpaceOnUse"` keeps marker sizes consistent regardless
 *   of stroke width.
 *
 * @param kind - The marker shape to generate.
 * @param color - Stroke and/or fill color (CSS color string).
 * @param bg - Background color used for the hollow fill of open markers.
 */
function markerDef(kind: MarkerKind, color: string, bg: string): string {
  const id = markerId(kind, color);
  const open = `<marker id="${id}" viewBox="0 0 14 12" refX="12" refY="6" markerWidth="14" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">`;
  const shape = {
    "triangle-hollow": `<path d="M0,0 L12,6 L0,12 Z" fill="${bg}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "diamond-hollow":  `<path d="M0,6 L6,0 L12,6 L6,12 Z" fill="${bg}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "diamond-filled":  `<path d="M0,6 L6,0 L12,6 L6,12 Z" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "arrow-open":      `<path d="M1,1 L12,6 L1,11" fill="none" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
  }[kind];
  return `${open}${shape}</marker>`;
}

/**
 * Recursively walks the scene node tree and collects every unique marker
 * variant (kind + color combination) referenced by `PathNode`s.
 *
 * Results are stored in `out` as a map from marker element `id` to SVG
 * markup, deduplicating markers shared by multiple edges of the same color.
 *
 * @param nodes - The scene nodes to scan.
 * @param out - Accumulator map (marker id → `<marker>` markup).
 * @param bg - Background color passed through to `markerDef` for hollow fills.
 */
function collectMarkers(nodes: SceneNode[], out: Map<string, string>, bg: string) {
  for (const n of nodes) {
    if (n.kind === "group") collectMarkers(n.children, out, bg);
    else if (n.kind === "path") {
      const color = n.style.stroke ?? "#000";
      for (const k of [n.markerStart, n.markerEnd])
        if (k) out.set(markerId(k, color), markerDef(k, color, bg));
    }
  }
}

/**
 * Recursively converts a single `SceneNode` to its SVG element string.
 *
 * - **GroupNode** → `<g>` with `data-role` and `aria-label` attributes.
 * - **RectNode** → `<rect>` with optional `rx` corner radius.
 * - **TextNode** → `<text>` (y is the baseline).
 * - **PathNode** → `<path>` with an SVG `M`/`L` path string and optional marker refs.
 *
 * All nodes inject `data-source-id` when `sourceId` is set, enabling
 * DOM inspection and click-to-source functionality in web consumers.
 *
 * @param n - The scene node to render.
 * @param ind - Indentation prefix for readability (increases by 2 spaces per nesting level).
 */
function renderNode(n: SceneNode, ind: string): string {
  const src = "sourceId" in n && n.sourceId ? ` data-source-id="${esc(n.sourceId)}"` : "";
  switch (n.kind) {
    case "group": {
      const role = n.role ? ` data-role="${esc(n.role)}"` : "";
      const label = n.label ? ` role="group" aria-label="${esc(n.label)}"` : "";
      return `${ind}<g id="${esc(n.id)}"${role}${src}${label}>\n${n.children
        .map((c) => renderNode(c, ind + "  ")).join("\n")}\n${ind}</g>`;
    }
    case "rect": {
      const r = n.style.radius ? ` rx="${n.style.radius}"` : "";
      return `${ind}<rect x="${num(n.x)}" y="${num(n.y)}" width="${num(n.width)}" height="${num(n.height)}"${r} ${styleAttrs(n.style, false)}${src}/>`;
    }
    case "ellipse":
      return `${ind}<ellipse cx="${num(n.cx)}" cy="${num(n.cy)}" rx="${num(n.rx)}" ry="${num(n.ry)}" ${styleAttrs(n.style, false)}${src}/>`;
    case "text":
      return `${ind}<text x="${num(n.x)}" y="${num(n.y)}" ${styleAttrs(n.style, true)}${src}>${esc(n.text)}</text>`;
    case "path": {
      const d = n.points.map((p, i) => `${i ? "L" : "M"}${num(p.x)},${num(p.y)}`).join(" ");
      const color = n.style.stroke ?? "#000";
      const ms = n.markerStart ? ` marker-start="url(#${markerId(n.markerStart, color)})"` : "";
      const me = n.markerEnd ? ` marker-end="url(#${markerId(n.markerEnd, color)})"` : "";
      return `${ind}<path d="${d}" ${styleAttrs(n.style, false)}${ms}${me}${src}/>`;
    }
  }
}

/**
 * **Final pipeline stage**: Serializes a `SceneGraph` JSON tree into a
 * complete, standalone SVG document string.
 *
 * The output SVG:
 * - Has an explicit `width`/`height` and a matching `viewBox`.
 * - Has `role="img"` for screen reader accessibility.
 * - Embeds an optional `<title>` for accessible diagram labels.
 * - Embeds `<defs>` with deduplicated `<marker>` elements for all arrowheads.
 * - Renders a full-canvas background `<rect>` before all diagram nodes.
 * - Serializes scene nodes via `renderNode()` with proper indentation.
 *
 * @param scene - The fully computed scene graph from the diagram pipeline.
 * @returns A UTF-8 SVG document string, ready to write to a file or inline in HTML.
 *
 * @example
 * ```ts
 * const svg = renderSvg(scene);
 * writeFileSync("diagram.svg", svg);
 * ```
 */
export function renderSvg(scene: SceneGraph): string {
  const markers = new Map<string, string>();
  collectMarkers(scene.root, markers, scene.background);
  const title = scene.title ? `<title>${esc(scene.title)}</title>\n` : "";
  const defs = markers.size ? `<defs>\n${[...markers.values()].join("\n")}\n</defs>\n` : "";
  const w = num(scene.width), h = num(scene.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
${title}${defs}<rect width="100%" height="100%" fill="${esc(scene.background)}"/>
${scene.root.map((n) => renderNode(n, "")).join("\n")}
</svg>
`;
}
