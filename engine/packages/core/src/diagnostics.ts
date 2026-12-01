/** 1-based line/column position and 0-based byte offset within the source file. */
export interface Position { line: number; col: number; offset: number }

/** Source span from one position to another (both inclusive). */
export interface Range { start: Position; end: Position }

/** Diagnostic severity level. Errors block rendering; warnings do not. */
export type Severity = "error" | "warning";

/**
 * A single compiler diagnostic message with an optional source location.
 *
 * `code` is a stable machine-readable identifier (e.g. `"E_BAD_RELATION"`)
 * suitable for programmatic filtering, IDE integration, and test assertions.
 */
export interface Diagnostic {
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
export interface Diagnostics {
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
export function createDiagnostics(): Diagnostics {
  const items: Diagnostic[] = [];
  return {
    items,
    error: (code, message, range) => void items.push({ severity: "error", code, message, range }),
    warn: (code, message, range) => void items.push({ severity: "warning", code, message, range }),
    hasErrors: () => items.some((d) => d.severity === "error"),
  };
}

/**
 * Formats a `Diagnostic` as a one-line string in the standard
 * `file:line:col severity CODE message` format, which is **clickable**
 * in most terminals and IDEs (VS Code, IntelliJ, etc.).
 *
 * @param d - The diagnostic to format.
 * @param file - Source file name shown as the prefix. Defaults to `"input"`.
 * @returns A formatted string such as `"input:12:5 error E_BAD_MEMBER ..."`.
 */
export function formatDiagnostic(d: Diagnostic, file = "input"): string {
  const pos = d.range ? `${d.range.start.line}:${d.range.start.col}` : "-";
  return `${file}:${pos} ${d.severity} ${d.code} ${d.message}`;
}
