import { LineCounter } from 'yaml';

/**
 * Scene graph: plain, serializable JSON. No classes, no DOM references.
 * Every node may carry a `sourceId` pointing back to the model element
 * that produced it (used later for click-to-source and round-tripping).
 */
/** A 2D coordinate in canvas space. */
interface Point {
    x: number;
    y: number;
}
/**
 * Visual style properties shared across all node kinds.
 * All fields are optional — omit what is not needed.
 */
interface Style {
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
type MarkerKind = "triangle-hollow" | "diamond-hollow" | "diamond-filled" | "arrow-open";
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
interface RectNode extends Base {
    kind: "rect";
    x: number;
    y: number;
    width: number;
    height: number;
}
/**
 * An ellipse primitive — used for UML use case nodes.
 * `cx`/`cy` are the center coordinates and `rx`/`ry` the two radii.
 */
interface EllipseNode extends Base {
    kind: "ellipse";
    cx: number;
    cy: number;
    rx: number;
    ry: number;
}
/**
 * A single line of text.
 * `y` is the **baseline** of the text, not the top-left corner.
 */
interface TextNode extends Base {
    kind: "text";
    x: number;
    y: number;
    text: string;
}
/**
 * A polyline path with optional start/end markers (arrowheads).
 * Currently a straight polyline; curved/orthogonal routing comes via ELK.
 */
interface PathNode extends Base {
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
interface GroupNode {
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
type SceneNode = RectNode | EllipseNode | TextNode | PathNode | GroupNode;
/**
 * The root of the diagram's scene graph.
 * Fully serializable to JSON — no class instances, no circular refs.
 */
interface SceneGraph {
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

/** Measured width and height of a text string in pixels. */
interface TextSize {
    width: number;
    height: number;
}
/**
 * Contract for text size calculation.
 * Layout needs text dimensions **before** any drawing can occur — the layout
 * engine uses these sizes to compute node bounding boxes and routing.
 *
 * Implementations may range from a fast mathematical heuristic
 * (`ApproxTextMeasurer`) to a precise fontkit-based or browser-based one.
 */
interface TextMeasurer {
    /**
     * Returns the predicted rendered `{ width, height }` of `text` when drawn
     * with the given `style`.
     */
    measure(text: string, style: Style): TextSize;
}

/** 1-based line/column position and 0-based byte offset within the source file. */
interface Position {
    line: number;
    col: number;
    offset: number;
}
/** Source span from one position to another (both inclusive). */
interface Range {
    start: Position;
    end: Position;
}
/** Diagnostic severity level. Errors block rendering; warnings do not. */
type Severity = "error" | "warning";
/**
 * A single compiler diagnostic message with an optional source location.
 *
 * `code` is a stable machine-readable identifier (e.g. `"E_BAD_RELATION"`)
 * suitable for programmatic filtering, IDE integration, and test assertions.
 */
interface Diagnostic {
    severity: Severity;
    /** Stable machine-readable code, e.g. `"E_BAD_RELATION"`. */
    code: string;
    /** Human-readable explanation of the problem. */
    message: string;
    /** Source location where the problem was detected, if available. */
    range?: Range;
}
/**
 * Mutable diagnostics collector passed through the rendering pipeline.
 * Every stage (parser, model builder, layout) appends to the same instance
 * so the caller receives a single consolidated list.
 */
interface Diagnostics {
    /** All accumulated diagnostics in insertion order. */
    readonly items: Diagnostic[];
    /**
     * Records a fatal error. Errors stop SVG generation.
     * @param code - Stable identifier, e.g. `"E_MISSING_TYPE"`.
     * @param message - Human-readable explanation.
     * @param range - Optional source span where the error occurred.
     */
    error(code: string, message: string, range?: Range): void;
    /**
     * Records a non-fatal warning. Rendering continues after warnings.
     * @param code - Stable identifier, e.g. `"W_IMPLICIT_CLASS"`.
     * @param message - Human-readable explanation.
     * @param range - Optional source span where the warning occurred.
     */
    warn(code: string, message: string, range?: Range): void;
    /** Returns `true` if any recorded diagnostic has severity `"error"`. */
    hasErrors(): boolean;
}
/**
 * Creates a fresh, isolated `Diagnostics` collector.
 * Pass the returned object through the whole pipeline so every stage can
 * append its own errors and warnings.
 *
 * @example
 * ```ts
 * const diag = createDiagnostics();
 * loadInline(source, diag);
 * if (diag.hasErrors()) return { diagnostics: diag.items };
 * ```
 */
declare function createDiagnostics(): Diagnostics;
/**
 * Formats a `Diagnostic` as a one-line string in the standard
 * `file:line:col severity CODE message` format, which is **clickable**
 * in most terminals and IDEs (VS Code, IntelliJ, etc.).
 *
 * @param d - The diagnostic to format.
 * @param file - Source file name shown as the prefix. Defaults to `"input"`.
 * @returns A formatted string such as `"input:12:5 error E_BAD_MEMBER ..."`.
 */
declare function formatDiagnostic(d: Diagnostic, file?: string): string;

/**
 * Flow direction for the diagram's hierarchical layout.
 * - `"TB"` — Top to Bottom (default)
 * - `"LR"` — Left to Right
 * - `"BT"` — Bottom to Top
 * - `"RL"` — Right to Left
 *
 * Set via `layout.direction` in the `.inline.yml` file.
 */
type Direction = "TB" | "LR" | "BT" | "RL";
/**
 * A label attached to an edge in the layout graph.
 * ELK will compute a bounding box position for each label
 * according to its `placement`.
 */
interface LayoutLabel {
    /** Unique identifier matching the label box in `RoutedEdge.labels`. */
    id: string;
    /** Display text — required by ELK; labels without text are silently ignored. */
    text: string;
    /** Pre-measured width in pixels (from `TextMeasurer`). */
    width: number;
    /** Pre-measured height in pixels (from `TextMeasurer`). */
    height: number;
    /**
     * Preferred placement along the edge:
     * - `"center"` — midpoint of the edge
     * - `"head"` — near the target end
     * - `"tail"` — near the source end
     */
    placement?: "center" | "head" | "tail";
}
/** A node submitted to the layout engine. Width and height must be pre-measured. */
interface LayoutNode {
    id: string;
    width: number;
    height: number;
    /**
     * Optional nested nodes. When present, the layout engine treats this node as
     * a compound (hierarchical) container: it computes the container size from
     * its children plus padding and lays the children out inside it.
     */
    children?: LayoutNode[];
    /**
     * Optional per-node layout options passed through to the layout engine,
     * e.g. `{ "elk.partition": "0" }` or `{ "elk.padding": "[top=40]" }`.
     * Keys are backend-specific and ignored by backends that do not understand them.
     */
    layoutOptions?: Record<string, string>;
}
/**
 * A directed edge submitted to the layout engine.
 * `source` is ranked **before** (above/left of) `target` in the layout hierarchy.
 */
interface LayoutEdge {
    id: string;
    source: string;
    target: string;
    /** Optional labels whose positions will be computed by the layout engine. */
    labels?: LayoutLabel[];
}
/** Full input description of the graph to be laid out. */
interface LayoutGraph {
    direction: Direction;
    nodes: LayoutNode[];
    edges: LayoutEdge[];
}
/** Axis-aligned bounding box with a top-left origin, as returned by the layout engine. */
interface PlacedBox {
    x: number;
    y: number;
    width: number;
    height: number;
}
/**
 * A fully routed edge, as returned by the layout engine.
 * `points` forms a polyline from the source endpoint to the target endpoint,
 * including all bend points.
 */
interface RoutedEdge {
    /** Source → target, including both endpoints and any intermediate bend points. */
    points: Point[];
    /** Map from label `id` to its computed bounding box. */
    labels: Record<string, PlacedBox>;
}
/** Computed layout result for the entire graph. */
interface LayoutResult {
    /** Total canvas width in pixels. */
    width: number;
    /** Total canvas height in pixels. */
    height: number;
    /** Map from node `id` to its computed bounding box. */
    nodes: Record<string, PlacedBox>;
    /** Map from edge `id` to its routed path and label positions. */
    edges: Record<string, RoutedEdge>;
}
/**
 * Layout engine abstraction.
 * Diagram modules depend only on this interface — the concrete ELK
 * implementation (`@inline/layout`) is injected at the engine level,
 * making it swappable for testing or alternative backends.
 *
 * @example
 * ```ts
 * const engine: LayoutEngine = new ElkLayoutEngine();
 * const result = await engine.layout(graph);
 * ```
 */
interface LayoutEngine {
    /**
     * Computes positions for all nodes and routes for all edges.
     * @param graph - The abstract graph to lay out.
     * @returns A promise resolving to the computed `LayoutResult`.
     */
    layout(graph: LayoutGraph): Promise<LayoutResult>;
}

/** Shared parse context threaded through all YAML helper functions. */
interface SourceContext {
    /** YAML `LineCounter` used to convert byte offsets to line/col positions. */
    lc: LineCounter;
    /** Active diagnostics collector for recording errors and warnings. */
    diag: Diagnostics;
}
/**
 * Parsed contents of a `.inline.yml` file's `meta` section.
 * All diagram metadata lives here — the type selector, format version, and title.
 */
interface InlineMeta {
    /** Format version (`meta.inline`), if present. Supported: `1` and `2`. */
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
interface LoadedInline {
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
interface DiagramEnv {
    measurer: TextMeasurer;
    layout: LayoutEngine;
    direction: Direction;
    /**
     * Orientation of parent → child hierarchy edges (`layout.parent-child-layout`).
     * Diagram modules that reverse hierarchy edges (class/use case
     * generalizations) compare it with `direction`: when both match, the parent
     * is submitted first; when they are opposite on the same axis, the child is
     * submitted first so the parent stays on the requested side.
     */
    parentChildLayout: Direction;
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
interface DiagramModule<M> {
    /** Unique type key matching `meta.type` in the YAML file. */
    type: string;
    /**
     * Minimum `meta.inline` format version required by this diagram type.
     * Defaults to `1`. Version 2 diagram types (such as `usecase`) set this to
     * `2` so older documents fail with a clear, source-mapped diagnostic.
     */
    minFormatVersion?: number;
    /**
     * Direction to use when the document omits `layout.direction`.
     * Defaults to `"TB"`. Diagram types with an inherent reading direction
     * (for example use case diagrams) can choose another default.
     */
    defaultDirection?: Direction;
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
 * 6. `meta.inline` version must be `1` or `2` (warns otherwise).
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
declare function loadInline(text: string, diag: Diagnostics): LoadedInline | null;

/**
 * Registers a new diagram module with the engine.
 *
 * Call this before the first `render()` to make the module available globally.
 * If a module with the same `type` is already registered, it is replaced.
 *
 * This is the primary extension point for adding custom diagram types
 * without forking the engine package.
 *
 * @param mod - Any object implementing `DiagramModule<M>`.
 *
 * @example
 * ```ts
 * import { registerModule } from "@inline/engine";
 * import { sequenceModule } from "./my-sequence-diagram";
 *
 * registerModule(sequenceModule); // now `meta.type: sequence` works
 * ```
 */
declare function registerModule<M>(mod: DiagramModule<M>): void;
/**
 * Returns the type keys of all currently registered diagram modules.
 * Useful for building error messages or capability-discovery UIs.
 *
 * @example
 * ```ts
 * console.log(listModuleTypes()); // ["class", "activity", "usecase"]
 * ```
 */
declare function listModuleTypes(): string[];
/**
 * Options accepted by the top-level `render()` function.
 * Both fields are optional — sensible defaults are used when omitted.
 */
interface RenderOptions {
    /**
     * Custom text measurer for pre-layout font metrics.
     * Defaults to `ApproxTextMeasurer` (deterministic, no DOM).
     */
    measurer?: TextMeasurer;
    /**
     * Custom layout engine.
     * Defaults to a lazily-created, shared `ElkLayoutEngine` instance.
     * Inject a stub here for unit tests to avoid async ELK calls.
     */
    layout?: LayoutEngine;
}
/**
 * Result of a `render()` call.
 * `svg` and `scene` are present only when rendering succeeded without errors.
 * `diagnostics` is always populated (may be empty on a clean input).
 */
interface RenderResult {
    /** Rendered SVG document string, or `undefined` if errors prevented rendering. */
    svg?: string;
    /** Intermediate JSON scene graph, or `undefined` if errors prevented rendering. */
    scene?: SceneGraph;
    /** All errors and warnings collected during the pipeline run. */
    diagnostics: Diagnostic[];
}
/**
 * **Main entry point**: Runs the full `.inline.yml` → SVG rendering pipeline.
 *
 * Pipeline stages (each stage halts on unrecoverable errors):
 * 1. **Parse** — `loadInline()` turns raw YAML into typed sections with
 *    source-mapped diagnostics.
 * 2. **Module lookup** — `meta.type` is resolved against the `modules` registry.
 *    Unknown types produce `E_UNKNOWN_TYPE` with a list of available types.
 * 3. **Version check** — the document's `meta.inline` must meet the module's
 *    `minFormatVersion` (version 2 is required for use case diagrams).
 * 4. **Build model** — `mod.buildModel()` validates and parses the `model` section
 *    into a diagram-specific domain model.
 * 5. **Read layout options** — `readLayoutOptions()` reads `layout.direction`,
 *    falling back to the module's `defaultDirection`.
 * 6. **Render scene** — `mod.toScene()` measures text, runs ELK layout, and
 *    assembles a serializable `SceneGraph`.
 * 7. **Serialize SVG** — `renderSvg()` converts the scene graph to an SVG string.
 *
 * **Error vs warning behaviour:**
 * - *Errors* in stages 1–5 cause early return with just `diagnostics` and no SVG.
 * - *Warnings* (e.g. `W_IMPLICIT_CLASS`, `W_IMPLICIT_NODE`) are non-blocking —
 *   rendering continues and both SVG and warnings are returned.
 * - Layout/serialization exceptions are caught and reported as `E_LAYOUT_FAILED`.
 *
 * @param source - Raw UTF-8 contents of a `.inline.yml` file.
 * @param opts - Optional overrides for text measurer and layout engine.
 * @returns A `RenderResult` containing SVG, scene graph, and diagnostics.
 *
 * @example
 * ```ts
 * const result = await render(readFileSync("diagram.inline.yml", "utf8"));
 * if (result.svg) writeFileSync("diagram.svg", result.svg);
 * for (const d of result.diagnostics) console.error(formatDiagnostic(d));
 * ```
 */
declare function render(source: string, opts?: RenderOptions): Promise<RenderResult>;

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
declare function renderSvg(scene: SceneGraph): string;

export { type Diagnostic, type DiagramModule, type EllipseNode, type LoadedInline, type SceneGraph, type SceneNode, createDiagnostics, formatDiagnostic, listModuleTypes, loadInline, registerModule, render, renderSvg };
