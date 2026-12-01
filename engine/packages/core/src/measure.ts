import type { Style } from "./scene";

/** Measured width and height of a text string in pixels. */
export interface TextSize { width: number; height: number }

/**
 * Contract for text size calculation.
 * Layout needs text dimensions **before** any drawing can occur — the layout
 * engine uses these sizes to compute node bounding boxes and routing.
 *
 * Implementations may range from a fast mathematical heuristic
 * (`ApproxTextMeasurer`) to a precise fontkit-based or browser-based one.
 */
export interface TextMeasurer {
  /**
   * Returns the predicted rendered `{ width, height }` of `text` when drawn
   * with the given `style`.
   */
  measure(text: string, style: Style): TextSize;
}

/**
 * Deterministic approximation of text metrics — no browser, no font files.
 *
 * Uses a fixed character-width factor scaled by `fontSize`:
 * - **Bold** text: `0.62` per character
 * - **Normal** text: `0.56` per character
 *
 * Line height is `Math.ceil(fontSize * 1.2)`.
 *
 * Accurate enough for the vertical slice and for reproducible CI snapshots.
 * Can be replaced by a `fontkit` or browser `measureText()` implementation
 * of `TextMeasurer` when higher fidelity is needed.
 */
export class ApproxTextMeasurer implements TextMeasurer {
  /**
   * @param text - The string to measure.
   * @param style - Only `style.fontSize` and `style.fontWeight` are inspected.
   * @returns Approximate `{ width, height }` in pixels.
   */
  measure(text: string, style: Style): TextSize {
    const size = style.fontSize ?? 13;
    const factor = style.fontWeight === "bold" ? 0.62 : 0.56;
    return { width: Math.ceil(text.length * size * factor), height: Math.ceil(size * 1.2) };
  }
}
