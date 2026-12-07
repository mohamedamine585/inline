import type { PlacedBox, Point } from "@inline/core";

/**
 * Geometry helpers used to turn a raw layout into a *verified* layout.
 *
 * ELK minimises crossings, but it only knows about the nodes and edges it was
 * given. Diagram modules add decorative geometry afterwards (system boundaries,
 * titles, stereotypes), and those extra boxes can end up underneath an edge.
 * The helpers here provide a deterministic, greedy obstacle-avoidance pass that
 * reroutes orthogonal polylines around such boxes and places edge labels in
 * the first collision-free slot along their path.
 *
 * Everything is pure and deterministic: the same input always produces the
 * same output, which keeps golden SVG files stable across machines.
 */

/** Smallest distance kept between a routed line and an obstacle (pixels). */
const CLEARANCE = 6;
/** Maximum number of full passes over the obstacle list. */
const MAX_PASSES = 6;
/** Extra cost for crossing an obstacle, relative to one pixel of length. */
const OBSTACLE_PENALTY = 10_000;
/** Extra cost for crossing an unrelated edge. */
const EDGE_PENALTY = 200;
/** Penalty for leaving the canvas bounds. */
const BOUNDS_PENALTY = 5_000;

/** Returns a copy of `box` grown by `padding` on every side. */
export function inflate(box: PlacedBox, padding: number): PlacedBox {
  return {
    x: box.x - padding,
    y: box.y - padding,
    width: box.width + padding * 2,
    height: box.height + padding * 2,
  };
}

/** Axis-aligned rectangle with a top-left origin. */
export type Rect = PlacedBox;

/** Whether two rectangles overlap with positive area. */
export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Whether `point` lies inside `box` (inclusive edges). */
export function containsPoint(box: Rect, point: Point): boolean {
  return (
    point.x >= box.x &&
    point.x <= box.x + box.width &&
    point.y >= box.y &&
    point.y <= box.y + box.height
  );
}

/**
 * Liang–Barsky segment/rectangle intersection test.
 * Returns `true` when any part of the segment lies inside the rectangle.
 */
export function segmentIntersectsRect(a: Point, b: Point, rect: Rect): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;

  const edges: Array<[number, number]> = [
    [-dx, a.x - rect.x],
    [dx, rect.x + rect.width - a.x],
    [-dy, a.y - rect.y],
    [dy, rect.y + rect.height - a.y],
  ];

  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return true;
}

/** Whether any segment of a polyline touches `rect`. */
export function polylineIntersectsRect(points: Point[], rect: Rect): boolean {
  for (let i = 1; i < points.length; i++) {
    if (segmentIntersectsRect(points[i - 1]!, points[i]!, rect)) return true;
  }
  return false;
}

/** Removes duplicate and exactly collinear intermediate points. */
export function simplifyPoints(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < 1e-6 && Math.abs(last.y - point.y) < 1e-6) continue;
    out.push(point);
  }
  for (let i = 1; i < out.length - 1; ) {
    const a = out[i - 1]!;
    const b = out[i]!;
    const c = out[i + 1]!;
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(cross) < 1e-6) out.splice(i, 1);
    else i++;
  }
  return out;
}

/** Total length of a polyline in pixels. */
export function polylineLength(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  return total;
}

export interface PathPosition {
  point: Point;
  /** Unit tangent pointing along the path (source → target). */
  tangent: Point;
  /** Segment index the position falls on. */
  segment: number;
}

/**
 * Walks `distance` pixels along a polyline and returns the point and tangent
 * at that position. Distances outside the polyline are clamped to its ends.
 */
export function pointAtDistance(points: Point[], distance: number): PathPosition {
  if (points.length === 0) return { point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 }, segment: 0 };
  if (points.length === 1) return { point: { ...points[0]! }, tangent: { x: 1, y: 0 }, segment: 0 };

  let remaining = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    if (remaining <= length) {
      const t = remaining / length;
      return {
        point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        tangent: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
        segment: i - 1,
      };
    }
    remaining -= length;
  }
  const a = points[points.length - 2]!;
  const b = points[points.length - 1]!;
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return {
    point: { ...b },
    tangent: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
    segment: points.length - 2,
  };
}

/** Options accepted by {@link routeAroundObstacles}. */
export interface RouteOptions {
  /** Boxes the polyline must not enter. */
  obstacles: Rect[];
  /** Other polylines used as a soft tiebreaker (crossing them is discouraged). */
  avoid?: Point[][];
  /** Canvas bounds; detours outside them are penalised. */
  bounds?: { width: number; height: number };
}

interface Candidate {
  points: Point[];
  score: number;
}

/** Scores a candidate route: obstacle hits dominate, then edge hits, then length. */
function scoreRoute(points: Point[], obstacles: Rect[], avoid: Point[][], bounds?: { width: number; height: number }): number {
  let score = polylineLength(points);
  for (const obstacle of obstacles) {
    if (polylineIntersectsRect(points, obstacle)) score += OBSTACLE_PENALTY;
  }
  for (const other of avoid) {
    for (let i = 1; i < points.length; i++) {
      for (let j = 1; j < other.length; j++) {
        if (segmentsCross(points[i - 1]!, points[i]!, other[j - 1]!, other[j]!)) score += EDGE_PENALTY;
      }
    }
  }
  if (bounds) {
    for (const point of points) {
      if (point.x < 0 || point.y < 0 || point.x > bounds.width || point.y > bounds.height) {
        score += BOUNDS_PENALTY;
      }
    }
  }
  return score;
}

/**
 * Proper segment intersection test (shared endpoints and collinear overlaps
 * are ignored) used to compare candidate routes against sibling edges.
 */
function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const dx1 = b.x - a.x;
  const dy1 = b.y - a.y;
  const dx2 = d.x - c.x;
  const dy2 = d.y - c.y;
  const denominator = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denominator) < 1e-9) return false;
  const ua = ((c.x - a.x) * dy2 - (c.y - a.y) * dx2) / denominator;
  const ub = ((c.x - a.x) * dy1 - (c.y - a.y) * dx1) / denominator;
  return ua > 0.001 && ua < 0.999 && ub > 0.001 && ub < 0.999;
}

/** Builds a detour around one axis-aligned segment crossing `rect`. */
function detour(
  points: Point[],
  index: number,
  rect: Rect,
  obstacles: Rect[],
  avoid: Point[][],
  bounds?: { width: number; height: number },
): Point[] | null {
  const p1 = points[index]!;
  const p2 = points[index + 1]!;
  const horizontal = Math.abs(p1.y - p2.y) < 1e-6;
  const vertical = Math.abs(p1.x - p2.x) < 1e-6;
  if (!horizontal && !vertical) return null;

  const candidates: Candidate[] = [];
  const make = (insert: Point[]): Point[] => {
    const next = [...points.slice(0, index + 1), ...insert, ...points.slice(index + 1)];
    return simplifyPoints(next);
  };

  if (horizontal) {
    const left = Math.min(p1.x, p2.x);
    const right = Math.max(p1.x, p2.x);
    const start = Math.max(left, rect.x);
    const end = Math.min(right, rect.x + rect.width);
    const direction = Math.sign(p2.x - p1.x) || 1;
    // Leave the obstacle horizontally before turning, so the vertical legs
    // run beside it instead of along its edge.
    const a = Math.max(left, direction > 0 ? start - CLEARANCE : end + CLEARANCE);
    const b = Math.min(right, direction > 0 ? end + CLEARANCE : start - CLEARANCE);
    const sides = [rect.y, rect.y + rect.height];
    for (const side of sides) {
      const y = side < (rect.y + rect.height) / 2
        ? side - CLEARANCE
        : side + CLEARANCE;
      const path = make([
        { x: a, y: p1.y },
        { x: a, y },
        { x: b, y },
        { x: b, y: p2.y },
      ]);
      candidates.push({ points: path, score: scoreRoute(path, obstacles, avoid, bounds) });
    }
  } else {
    const top = Math.min(p1.y, p2.y);
    const bottom = Math.max(p1.y, p2.y);
    const start = Math.max(top, rect.y);
    const end = Math.min(bottom, rect.y + rect.height);
    const direction = Math.sign(p2.y - p1.y) || 1;
    const a = Math.max(top, direction > 0 ? start - CLEARANCE : end + CLEARANCE);
    const b = Math.min(bottom, direction > 0 ? end + CLEARANCE : start - CLEARANCE);
    const sides = [rect.x, rect.x + rect.width];
    for (const side of sides) {
      const x = side < (rect.x + rect.width) / 2
        ? side - CLEARANCE
        : side + CLEARANCE;
      const path = make([
        { x: p1.x, y: a },
        { x, y: a },
        { x, y: b },
        { x: p2.x, y: b },
      ]);
      candidates.push({ points: path, score: scoreRoute(path, obstacles, avoid, bounds) });
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.points ?? null;
}

/**
 * Deterministically reroutes an orthogonal polyline so it no longer passes
 * through any of `obstacles`.
 *
 * The pass is greedy but bounded: each detected collision is replaced with a
 * five-point detour on the cheaper side, and the whole obstacle list is
 * revisited at most {@link MAX_PASSES} times. If a collision cannot be
 * resolved without introducing a worse one, the original segment is kept so
 * rendering always succeeds.
 */
export function routeAroundObstacles(points: Point[], options: RouteOptions): Point[] {
  let current = simplifyPoints(points);
  if (current.length < 2) return current;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const obstacle of options.obstacles) {
      for (let i = 1; i < current.length; i++) {
        if (!segmentIntersectsRect(current[i - 1]!, current[i]!, obstacle)) continue;
        const next = detour(current, i - 1, obstacle, options.obstacles, options.avoid ?? [], options.bounds);
        if (!next || next === current) continue;
        // Only accept the detour when it actually removes this collision.
        if (polylineIntersectsRect(next, obstacle)) continue;
        current = next;
        changed = true;
        break;
      }
    }
    if (!changed) break;
  }
  return current;
}

/** Options accepted by {@link placeLabelOnPath}. */
export interface LabelPlacementOptions {
  /** Boxes the label must not overlap (nodes, titles, boundaries). */
  obstacles: Rect[];
  /** Labels already placed, which must not overlap each other. */
  placed?: Rect[];
  /** Sibling edge polylines the label must not cover. */
  edges?: Point[][];
  /** Canvas bounds, used to keep labels visible. */
  bounds?: { width: number; height: number };
}

/** Axis-aligned placement result for a label centred on a path. */
export interface PlacedLabel {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Whether a label rectangle is acceptable at a candidate position. */
function labelFits(
  box: Rect,
  obstacles: Rect[],
  placed: Rect[],
  edges: Point[][],
  bounds?: { width: number; height: number },
): boolean {
  if (bounds && (box.x < 0 || box.y < 0 || box.x + box.width > bounds.width || box.y + box.height > bounds.height)) {
    return false;
  }
  for (const obstacle of obstacles) if (overlaps(box, obstacle)) return false;
  for (const other of placed) if (overlaps(box, other)) return false;
  for (const edge of edges) if (polylineIntersectsRect(edge, box)) return false;
  return true;
}

/**
 * Finds the position closest to the middle of an edge where its label fits
 * without covering a node, another label, or a sibling edge.
 *
 * Candidates are sampled at fixed pixel steps and offset perpendicular to the
 * path so the text sits beside the line rather than on top of it. If no slot
 * is collision-free, the least-bad slot is returned rather than leaving the
 * label unplaced — rendering never fails.
 */
export function placeLabelOnPath(
  points: Point[],
  size: { width: number; height: number },
  options: LabelPlacementOptions,
): PlacedLabel {
  const total = polylineLength(points);
  const step = Math.max(6, Math.min(16, total / 32));
  const offsets = [0];
  for (let d = step; d <= total; d += step) offsets.push(d, -d);

  const placed = options.placed ?? [];
  const edges = options.edges ?? [];
  const bounds = options.bounds;
  let fallback: { box: PlacedLabel; score: number } | undefined;

  for (const offset of offsets) {
    const distance = Math.max(0, Math.min(total, total / 2 + offset));
    const position = pointAtDistance(points, distance);
    const tangent = position.tangent;
    const normal = { x: -tangent.y, y: tangent.x };
    for (const side of [1, -1]) {
      for (const extra of [0, 14, 28]) {
        const gap = CLEARANCE + Math.max(size.width, size.height) / 2 + extra;
        const cx = position.point.x + normal.x * gap * side;
        const cy = position.point.y + normal.y * gap * side;
        const box: PlacedLabel = {
          x: cx - size.width / 2,
          y: cy - size.height / 2,
          width: size.width,
          height: size.height,
        };
        if (labelFits(box, options.obstacles, placed, edges, bounds)) return box;

        let score = Math.abs(offset) / Math.max(1, total) + extra / 100;
        for (const obstacle of options.obstacles) if (overlaps(box, obstacle)) score += 10;
        for (const other of placed) if (overlaps(box, other)) score += 5;
        for (const edge of edges) if (polylineIntersectsRect(edge, box)) score += 2;
        if (!fallback || score < fallback.score) fallback = { box, score };
      }
    }
  }

  const mid = pointAtDistance(points, total / 2);
  return fallback?.box ?? {
    x: mid.point.x - size.width / 2,
    y: mid.point.y - size.height / 2,
    width: size.width,
    height: size.height,
  };
}
