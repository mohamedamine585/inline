/**
 * Scene graph: plain, serializable JSON. No classes, no DOM references.
 * Every node may carry a `sourceId` pointing back to the model element
 * that produced it (used later for click-to-source and round-tripping).
 */

/** A 2D coordinate in canvas space. */
export interface Point { x: number; y: number }

/**
 * Visual style properties shared across all node kinds.
 * All fields are optional — omit what is not needed.
 */
export interface Style {
  /** Background fill color (CSS color string). Defaults to `"none"` on non-text nodes. */
  fill?: string;
  /** Stroke/border color. */
  stroke?: string;
  /** Width of the stroke in pixels. */
  strokeWidth?: number;
  /** SVG `stroke-dasharray` pattern, e.g. `"6 4"` for dashed lines. */
  dash?: string;
  /** Corner radius for rect nodes. */
  radius?: number;
  /** Font size in pixels. */
  fontSize?: number;
  /** CSS font-family string. */
  fontFamily?: string;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  /** Horizontal text alignment anchor. */
  textAnchor?: "start" | "middle" | "end";
}

/**
 * Supported SVG arrowhead/marker shapes for path endpoints.
 * Rendered as `<marker>` elements in SVG `<defs>`.
 */
export type MarkerKind =
  | "triangle-hollow"  // UML inheritance / realization
  | "diamond-hollow"   // UML aggregation
  | "diamond-filled"   // UML composition
  | "arrow-open";      // association / dependency

/** Common fields shared by all renderable scene nodes. */
interface Base {
  /** Unique scene-graph node identifier (stable across re-renders). */
  id: string;
  /**
   * Optional back-reference to the domain model element that produced this node.
   * Written as `data-source-id` in SVG for click-to-source and testing.
   */
  sourceId?: string;
  style: Style;
}

/** A rectangle primitive — used for class boxes, dividers, and activity shapes. */
export interface RectNode extends Base {
  kind: "rect";
  x: number; y: number; width: number; height: number;
}

/**
 * An ellipse primitive — used for UML use case nodes.
 * `cx`/`cy` are the center coordinates and `rx`/`ry` the two radii.
 */
export interface EllipseNode extends Base {
  kind: "ellipse";
  cx: number; cy: number; rx: number; ry: number;
}

/**
 * A single line of text.
 * `y` is the **baseline** of the text, not the top-left corner.
 */
export interface TextNode extends Base {
  kind: "text";
  x: number; y: number;
  text: string;
}

/**
 * A polyline path with optional start/end markers (arrowheads).
 * Currently a straight polyline; curved/orthogonal routing comes via ELK.
 */
export interface PathNode extends Base {
  kind: "path";
  /** Ordered list of points from source to target, including both endpoints and bends. */
  points: Point[];
  /** Marker to draw at the start of the path (source end). */
  markerStart?: MarkerKind;
  /** Marker to draw at the end of the path (target end). */
  markerEnd?: MarkerKind;
}

/**
 * A semantic container grouping related scene nodes.
 * Maps to a `<g>` element in SVG.
 * The `role` and `label` fields are used for accessibility and DOM inspection.
 */
export interface GroupNode {
  kind: "group";
  id: string;
  sourceId?: string;
  /** Semantic hint for the renderer/consumer, e.g. `"class"` or `"edge"`. */
  role?: string;
  /** Optional style selectors associated with this group, such as model tags. */
  styleGroups?: string[];
  /** Accessible name emitted as `aria-label` on the SVG group. */
  label?: string;
  children: SceneNode[];
}

/** Discriminated union of all renderable scene node types. */
export type SceneNode = RectNode | EllipseNode | TextNode | PathNode | GroupNode;

/**
 * The root of the diagram's scene graph.
 * Fully serializable to JSON — no class instances, no circular refs.
 */
export interface SceneGraph {
  /** Format version; always `1` in this generation. */
  version: 1;
  /** Total canvas width in pixels, as computed by the layout engine. */
  width: number;
  /** Total canvas height in pixels, as computed by the layout engine. */
  height: number;
  /** Background fill color for the diagram canvas (CSS color string). */
  background: string;
  /** Optional accessible title rendered as `<title>` in SVG output. */
  title?: string;
  /** Top-level scene nodes in paint order (edges first, boxes on top). */
  root: SceneNode[];
}
