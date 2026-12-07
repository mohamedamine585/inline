import { describe, expect, it } from "vitest";
import {
  overlaps,
  placeLabelOnPath,
  polylineIntersectsRect,
  routeAroundObstacles,
  segmentIntersectsRect,
  simplifyPoints,
} from "@inline/layout/routing";

describe("layout routing geometry", () => {
  it("detects segment/rectangle intersections including fully contained segments", () => {
    const rect = { x: 10, y: 10, width: 20, height: 20 };
    expect(segmentIntersectsRect({ x: 0, y: 20 }, { x: 40, y: 20 }, rect)).toBe(true);
    expect(segmentIntersectsRect({ x: 15, y: 15 }, { x: 18, y: 18 }, rect)).toBe(true);
    expect(segmentIntersectsRect({ x: 0, y: 0 }, { x: 40, y: 0 }, rect)).toBe(false);
  });

  it("detours an orthogonal segment around an obstacle without moving its endpoints", () => {
    const points = [{ x: 0, y: 50 }, { x: 200, y: 50 }];
    const obstacle = { x: 80, y: 30, width: 40, height: 40 };
    const routed = routeAroundObstacles(points, { obstacles: [obstacle] });

    expect(polylineIntersectsRect(routed, obstacle)).toBe(false);
    expect(routed[0]).toEqual({ x: 0, y: 50 });
    expect(routed[routed.length - 1]).toEqual({ x: 200, y: 50 });
    expect(routed.length).toBeGreaterThan(2);
  });

  it("leaves a clear route untouched and is deterministic", () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    const obstacle = { x: 150, y: 0, width: 20, height: 20 };
    expect(routeAroundObstacles(points, { obstacles: [obstacle] })).toEqual(points);

    const blocking = { x: 40, y: -10, width: 20, height: 20 };
    const first = routeAroundObstacles(points, { obstacles: [blocking] });
    const second = routeAroundObstacles(points, { obstacles: [blocking] });
    expect(first).toEqual(second);
  });

  it("simplifies duplicate and collinear points", () => {
    expect(simplifyPoints([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
    ])).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 10 },
    ]);
  });

  it("places a label away from obstacles blocking the path midpoint", () => {
    const points = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
    const obstacle = { x: 85, y: -12, width: 30, height: 24 };
    const label = placeLabelOnPath(points, { width: 40, height: 14 }, { obstacles: [obstacle] });

    expect(overlaps(label, obstacle)).toBe(false);
    expect(label.width).toBe(40);
    expect(label.height).toBe(14);
  });

  it("does not stack two labels on top of each other", () => {
    const points = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
    const first = placeLabelOnPath(points, { width: 40, height: 14 }, { obstacles: [] });
    const second = placeLabelOnPath(points, { width: 40, height: 14 }, { obstacles: [], placed: [first] });
    expect(overlaps(first, second)).toBe(false);
  });
});
