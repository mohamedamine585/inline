import { describe, expect, it } from "vitest";
import { ApproxTextMeasurer, type SceneNode } from "@inline/core";
import { classModelToScene } from "@inline/diagram-class";
import { ElkLayoutEngine } from "@inline/layout";
import { renderSvg } from "@inline/renderer-svg";
import { orderSystem } from "../examples/order-system";

const env = { measurer: new ApproxTextMeasurer(), layout: new ElkLayoutEngine() };
const scene = () => classModelToScene(orderSystem, env);
const ids = (nodes: SceneNode[]): string[] =>
  nodes.flatMap((n) => [n.id, ...(n.kind === "group" ? ids(n.children) : [])]);

describe("class vertical slice", () => {
  it("is deterministic and JSON-serializable", async () => {
    expect(JSON.parse(JSON.stringify(await scene()))).toEqual(await scene());
  });
  it("has unique node ids", async () => {
    const all = ids((await scene()).root);
    expect(new Set(all).size).toBe(all.length);
  });
  it("renders every class and edge with a source id", async () => {
    const svg = renderSvg(await scene());
    for (const c of orderSystem.classes) expect(svg).toContain(`data-source-id="${c.name}"`);
    expect(svg).toContain(`data-source-id="Premium-&gt;Customer"`);
    expect(svg).toContain("marker-end");
    expect(svg).toContain("marker-start"); // composition diamond
  });
  it("escapes XML in text", async () => {
    const m = structuredClone(orderSystem);
    m.classes[0]!.methods = [{ text: "+ get(): List<T> & more" }];
    expect(renderSvg(await classModelToScene(m, env))).toContain("List&lt;T&gt; &amp; more");
  });

  it("honours parent-child-layout for inheritance independently of direction", async () => {
    const model = {
      classes: [
        { name: "Parent", attributes: [], methods: [] },
        { name: "Child", attributes: [], methods: [] },
      ],
      relations: [{ from: "Child", to: "Parent", kind: "inheritance" as const }],
    };
    const classY = async (direction: "BT" | "TB", parentChildLayout: "BT" | "TB") => {
      const result = await classModelToScene(model, { ...env, direction, parentChildLayout });
      const y = (name: string) => {
        const group = result.root.find((node) => node.id === `class:${name}`);
        const rect = group?.kind === "group"
          ? group.children.find((child) => child.kind === "rect")
          : undefined;
        return (rect as { y: number }).y;
      };
      return { parent: y("Parent"), child: y("Child") };
    };

    // Flow bottom → top keeps the parent below by default.
    const flow = await classY("BT", "BT");
    expect(flow.parent).toBeGreaterThan(flow.child);

    // Explicit TB hierarchy flips it while the overall flow stays BT.
    const opposed = await classY("BT", "TB");
    expect(opposed.parent).toBeLessThan(opposed.child);
  });
});
