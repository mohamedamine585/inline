import { describe, expect, it } from "vitest";
import { parseMember, parseRelation } from "@inline/diagram-class";
import { render } from "@inline/engine";
import { readFileSync } from "node:fs";

describe("member grammar", () => {
  it("parses attributes with visibility and type", () => {
    expect(parseMember("+ id: UUID")).toMatchObject({ ok: true, value: { kind: "attribute", visibility: "+", name: "id", type: "UUID", text: "+ id: UUID" } });
  });
  it("parses methods with params and generics", () => {
    expect(parseMember("placeOrder(items: List<Item>): Order")).toMatchObject({ ok: true, value: { kind: "method", name: "placeOrder", type: "Order" } });
  });
  it("accepts a bare name", () => {
    expect(parseMember("flag")).toMatchObject({ ok: true, value: { kind: "attribute", name: "flag" } });
  });
  it("rejects garbage with a helpful message", () => {
    const r = parseMember("id UUID");
    expect(r.ok).toBe(false);
  });
});

describe("relation grammar", () => {
  it("parses inheritance", () => {
    expect(parseRelation("Premium --|> Customer")).toMatchObject({ ok: true, value: { from: "Premium", to: "Customer", kind: "inheritance" } });
  });
  it("reverses <|-- so the child is always `from`", () => {
    expect(parseRelation("Customer <|-- Premium")).toMatchObject({ ok: true, value: { from: "Premium", to: "Customer", kind: "inheritance" } });
  });
  it("parses multiplicities and label", () => {
    expect(parseRelation("Customer 1 -> * Order : places")).toMatchObject({
      ok: true, value: { from: "Customer", to: "Order", kind: "association", fromMult: "1", toMult: "*", label: "places" },
    });
  });
  it("keeps multiplicities attached to their class when reversed", () => {
    expect(parseRelation('Order "1..*" --* "1" Cart')).toMatchObject({
      ok: true, value: { from: "Cart", to: "Order", kind: "composition", fromMult: "1", toMult: "1..*" },
    });
  });
  it("parses keyword forms", () => {
    expect(parseRelation("Order implements Payable")).toMatchObject({ ok: true, value: { kind: "realization", from: "Order", to: "Payable" } });
    expect(parseRelation("A extends B")).toMatchObject({ ok: true, value: { kind: "inheritance" } });
  });
  it("marks plain `--` as undirected", () => {
    expect(parseRelation("A -- B")).toMatchObject({ ok: true, value: { kind: "association", directed: false } });
  });
  it("rejects unknown arrows", () => {
    expect(parseRelation("A ==> B").ok).toBe(false);
  });
});

describe("render(yaml)", () => {
  it("renders the example file without diagnostics", async () => {
    const r = await render(readFileSync("examples/order-system.inline.yml", "utf8"));
    expect(r.diagnostics).toEqual([]);
    expect(r.svg).toContain('data-source-id="Customer"');
    expect(r.svg).toContain("Order System");
  });
  it("puts parents above children", async () => {
    const r = await render(readFileSync("examples/order-system.inline.yml", "utf8"));
    const rect = (name: string) => {
      const g = r.scene!.root.find((n) => n.id === `class:${name}`);
      return g!.kind === "group" && g!.children[0]!.kind === "rect" ? g!.children[0]! : undefined;
    };
    expect(rect("Customer")!.y).toBeLessThan(rect("Premium")!.y);
  });
  it("reports errors with line numbers and renders nothing", async () => {
    const r = await render(readFileSync("examples/broken.inline.yml", "utf8"));
    expect(r.svg).toBeUndefined();
    const bad = r.diagnostics.filter((d) => d.severity === "error");
    expect(bad.map((d) => [d.code, d.range?.start.line])).toEqual([
      ["E_BAD_MEMBER", 9],
      ["E_BAD_RELATION", 13],
    ]);
  });
  it("warns (but still renders) on unknown keys and implicit classes", async () => {
    const r = await render("meta:\n  type: class\nmodel:\n  A:\n    colour: red\n  relations:\n    - A -> Ghost\n");
    expect(r.svg).toBeDefined();
    expect(r.diagnostics.map((d) => d.code).sort()).toEqual(["W_IMPLICIT_CLASS", "W_UNKNOWN_KEY"]);
  });
  it("reports YAML syntax errors with a position", async () => {
    const r = await render("meta:\n  type: class\nmodel:\n  A:\n    members: [unclosed\n");
    expect(r.svg).toBeUndefined();
    expect(r.diagnostics[0]).toMatchObject({ severity: "error" });
    expect(r.diagnostics[0]!.code.startsWith("YAML_")).toBe(true);
    expect(r.diagnostics[0]!.range?.start.line).toBeGreaterThan(0);
  });
  it("reports missing sections and unknown diagram types", async () => {
    expect((await render("model:\n  A:\n")).diagnostics.map((d) => d.code)).toContain("E_MISSING_META");
    const r = await render("meta:\n  type: sequence\nmodel:\n  A:\n");
    expect(r.diagnostics[0]).toMatchObject({ code: "E_UNKNOWN_TYPE", range: { start: { line: 2 } } });
  });
});
