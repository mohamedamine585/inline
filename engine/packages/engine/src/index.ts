import {
  ApproxTextMeasurer, createDiagnostics,
  type Diagnostic, type LayoutEngine, type SceneGraph, type TextMeasurer,
} from "@inline/core";
import { loadInline, readLayoutSettings, type DiagramModule } from "@inline/parser";
import { classModule } from "@inline/diagram-class";
import { activityModule } from "@inline/diagram-activity";
import { useCaseModule } from "@inline/diagram-usecase";
import { ElkLayoutEngine } from "@inline/layout";
import { renderSvg } from "@inline/renderer-svg";
import { applyStyles } from "./styles";

/**
 * Registry of all diagram type modules, keyed by `meta.type`.
 *
 * Built-in modules are pre-registered here. Use `registerModule()` to add
 * more diagram types at runtime without modifying this file.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const modules = new Map<string, DiagramModule<any>>([
  [classModule.type,    classModule],
  [activityModule.type, activityModule],
  [useCaseModule.type,  useCaseModule],
]);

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
export function registerModule<M>(mod: DiagramModule<M>): void {
  modules.set(mod.type, mod);
}

/**
 * Returns the type keys of all currently registered diagram modules.
 * Useful for building error messages or capability-discovery UIs.
 *
 * @example
 * ```ts
 * console.log(listModuleTypes()); // ["class", "activity", "usecase"]
 * ```
 */
export function listModuleTypes(): string[] {
  return [...modules.keys()];
}

/**
 * Options accepted by the top-level `render()` function.
 * Both fields are optional — sensible defaults are used when omitted.
 */
export interface RenderOptions {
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
export interface RenderResult {
  /** Rendered SVG document string, or `undefined` if errors prevented rendering. */
  svg?: string;
  /** Intermediate JSON scene graph, or `undefined` if errors prevented rendering. */
  scene?: SceneGraph;
  /** All errors and warnings collected during the pipeline run. */
  diagnostics: Diagnostic[];
}

/** Lazily initialised shared ELK instance — avoids spawning a worker per call. */
let sharedElk: ElkLayoutEngine | undefined;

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
export async function render(source: string, opts: RenderOptions = {}): Promise<RenderResult> {
  const diag = createDiagnostics();

  // Stage 1: Parse YAML and validate structure
  const loaded = loadInline(source, diag);
  if (!loaded) return { diagnostics: diag.items };

  // Stage 2: Look up diagram module by type
  const mod = modules.get(loaded.meta.type);
  if (!mod) {
    diag.error("E_UNKNOWN_TYPE",
      `Unknown diagram type "${loaded.meta.type}". Available: ${listModuleTypes().join(", ")}`,
      loaded.meta.typeRange);
    return { diagnostics: diag.items };
  }

  // Stage 3: Enforce the module's minimum format version
  const formatVersion = loaded.meta.inline ?? 1;
  const minVersion = mod.minFormatVersion ?? 1;
  if (formatVersion < minVersion) {
    diag.error("E_FORMAT_VERSION",
      `Diagram type "${mod.type}" requires \`meta.inline: ${minVersion}\`; this document uses version ${formatVersion}`,
      loaded.meta.typeRange);
    return { diagnostics: diag.items };
  }

  // Stage 4 & 5: Build domain model and read layout settings
  const model = mod.buildModel(loaded);
  const settings = readLayoutSettings(loaded, mod.defaultDirection);
  if (!model || diag.hasErrors()) return { diagnostics: diag.items };

  // Stage 6 & 7: Render scene and serialise to SVG
  try {
    const scene = await mod.toScene(model, {
      measurer: opts.measurer ?? new ApproxTextMeasurer(),
      layout: opts.layout ?? (sharedElk ??= new ElkLayoutEngine()),
      direction: settings.direction,
      parentChildLayout: settings.parentChildLayout,
    });
    const styledScene = applyStyles(scene, loaded);
    return { svg: renderSvg(styledScene), scene: styledScene, diagnostics: diag.items };
  } catch (e) {
    diag.error("E_LAYOUT_FAILED", e instanceof Error ? e.message : String(e));
    return { diagnostics: diag.items };
  }
}

export { createDiagnostics, formatDiagnostic } from "@inline/core";
export type { Diagnostic } from "@inline/core";
