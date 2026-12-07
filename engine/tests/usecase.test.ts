import { describe, expect, it } from "vitest";
import type { SceneNode } from "@inline/core";
import { parseUseCaseRelation } from "@inline/diagram-usecase";
import { render } from "@inline/engine";
import { readFileSync } from "node:fs";

type SceneGroup = Extract<SceneNode, { kind: "group" }>;

const SOURCE = `meta:
  inline: 2
  type: usecase
  title: Online Shop

model:
  system: Online Shop
  actors:
    - User
    - Customer
    - Administrator
  usecases:
    - Browse catalog
    - Place order
    - Pay
    - Validate cart
    - Express checkout
    - Manage products
  relations:
    - Customer --|> User
    - Administrator --|> User
    - Customer --> Browse catalog
    - Customer --> Place order
    - Customer --> Express checkout
    - Place order ..> Validate cart : include
    - Place order ..> Pay : include
    - Express checkout ..> Place order : extend
    - Administrator --> Manage products
`;

describe("use case relationship grammar", () => {
  it("parses directed and undirected associations", () => {
    expect(parseUseCaseRelation("Customer --> Browse catalog")).toMatchObject({
      ok: true,
      value: { from: "Customer", to: "Browse catalog", kind: "association" },
    });
    expect(parseUseCaseRelation("Customer -- Browse catalog")).toMatchObject({
      ok: true,
      value: { kind: "association", directed: false },
    });
    expect(parseUseCaseRelation("Browse catalog <-- Customer")).toMatchObject({
      ok: true,
      value: { from: "Customer", to: "Browse catalog", kind: "association" },
    });
  });

  it("maps ..> to include and extend from the stereotype label", () => {
    expect(parseUseCaseRelation("Place order ..> Pay : include")).toMatchObject({
      ok: true,
      value: { from: "Place order", to: "Pay", kind: "include" },
    });
    expect(parseUseCaseRelation("Express checkout ..> Place order : extend")).toMatchObject({
      ok: true,
      value: { from: "Express checkout", to: "Place order", kind: "extend" },
    });
    expect(parseUseCaseRelation('Pay ..> Place order : "«extend»"')).toMatchObject({
      ok: true,
      value: { kind: "extend" },
    });
  });

  it("parses generalization and reverses <|--", () => {
    expect(parseUseCaseRelation("Customer --|> User")).toMatchObject({
      ok: true,
      value: { from: "Customer", to: "User", kind: "generalization" },
    });
    expect(parseUseCaseRelation("User <|-- Customer")).toMatchObject({
      ok: true,
      value: { from: "Customer", to: "User", kind: "generalization" },
    });
  });

  it("rejects text without a relationship arrow", () => {
    const parsed = parseUseCaseRelation("Customer Browse catalog");
    expect(parsed.ok).toBe(false);
  });
});

describe("render(usecase)", () => {
  it("renders actors, use case ellipses, system boundary, and relationships", async () => {
    const result = await render(SOURCE);
    expect(result.diagnostics).toEqual([]);
    expect(result.svg).toBeDefined();

    const scene = result.scene!;
    const system = scene.root.find((node) => node.kind === "group" && node.role === "system");
    expect(system).toMatchObject({ id: "system:Online Shop", role: "system" });
    expect(scene.root[0]).toBe(system); // painted first (behind everything)

    const customer = scene.root.find((node) => node.id === "actor:Customer");
    expect(customer).toMatchObject({ kind: "group", role: "actor", sourceId: "Customer" });
    if (customer?.kind === "group") {
      expect(customer.children.some((child) => child.kind === "rect" && child.id.endsWith(":head"))).toBe(true);
      expect(customer.children.filter((child) => child.kind === "path")).toHaveLength(4);
    }

    const pay = scene.root.find((node) => node.id === "usecase:Pay");
    expect(pay).toMatchObject({ kind: "group", role: "usecase" });
    if (pay?.kind === "group") {
      expect(pay.children[0]).toMatchObject({ kind: "ellipse" });
      expect(pay.children[1]).toMatchObject({ kind: "text", text: "Pay" });
    }

    expect(result.svg).toContain("<ellipse");
    expect(result.svg).toContain("«include»");
    expect(result.svg).toContain("«extend»");
    expect(result.svg).toContain('marker-end="url(#m-triangle-hollow-');
  });

  it("requires format version 2", async () => {
    const result = await render(SOURCE.replace("inline: 2", "inline: 1"));
    expect(result.svg).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain("E_FORMAT_VERSION");
  });

  it("renders the shipped example without diagnostics", async () => {
    const result = await render(readFileSync("examples/coffee-shop.inline.yml", "utf8"));
    expect(result.diagnostics).toEqual([]);
    expect(result.svg).toContain("«include»");
    expect(result.svg).toContain("«extend»");
    expect(result.svg).toContain('data-role="system"');
    expect(result.svg).toContain('data-role="actor"');
    expect(result.svg).toContain('data-role="usecase"');
  });

  it("handles a complex auth diagram with many actors and components", async () => {
    const source = readFileSync("examples/auth-usecases.inline.yml", "utf8");
    const result = await render(source);
    expect(result.diagnostics).toEqual([]);

    const scene = result.scene!;
    const groups = scene.root.filter((node): node is SceneGroup => node.kind === "group");
    const count = (role: string) => groups.filter((node) => node.role === role).length;
    expect(count("actor")).toBe(7);
    expect(count("usecase")).toBe(13);
    expect(count("component")).toBe(3);
    expect(count("edge")).toBe(33);

    const ids = scene.root.flatMap(function walk(node: SceneNode): string[] {
      return node.kind === "group" ? [node.id, ...node.children.flatMap(walk)] : [node.id];
    });
    expect(new Set(ids).size).toBe(ids.length);

    const checkUmlFrame = (graph: NonNullable<typeof scene>) => {
      const all = graph.root.filter((node): node is SceneGroup => node.kind === "group");
      const systemGroup = all.find((node) => node.role === "system");
      const rectOf = (group?: SceneGroup) => {
        const rect = group?.children.find((child) => child.kind === "rect");
        return rect?.kind === "rect" ? rect : undefined;
      };
      const systemBox = rectOf(systemGroup);
      expect(systemBox).toBeDefined();

      // UML frame: actors left, system middle, third-party components right.
      for (const actor of all.filter((node) => node.role === "actor")) {
        const head = actor.children.find((child) => child.kind === "rect");
        if (head?.kind === "rect") {
          expect(head.x + head.width).toBeLessThan(systemBox!.x);
        }
      }
      for (const component of all.filter((node) => node.role === "component")) {
        expect(rectOf(component)!.x).toBeGreaterThan(systemBox!.x + systemBox!.width);
      }

      // The system boundary is a real layout container: every use case ellipse
      // must sit inside it (this is what a flat hierarchical layout failed to do).
      for (const group of all.filter((node) => node.role === "usecase")) {
        const ellipse = group.children.find((child) => child.kind === "ellipse");
        if (ellipse?.kind !== "ellipse") continue;
        expect(ellipse.cx - ellipse.rx).toBeGreaterThanOrEqual(systemBox!.x);
        expect(ellipse.cy - ellipse.ry).toBeGreaterThanOrEqual(systemBox!.y);
        expect(ellipse.cx + ellipse.rx).toBeLessThanOrEqual(systemBox!.x + systemBox!.width);
        expect(ellipse.cy + ellipse.ry).toBeLessThanOrEqual(systemBox!.y + systemBox!.height);
      }
    };

    checkUmlFrame(scene);

    // The same complex diagram also survives a vertical flow: the outer UML
    // frame stays horizontal while use cases arrange top-to-bottom inside.
    const vertical = source
      .replace("direction: LR", "direction: TB")
      .replace("parent-child-layout: LR", "parent-child-layout: TB");
    const verticalResult = await render(vertical);
    expect(verticalResult.diagnostics).toEqual([]);
    expect(verticalResult.svg).toBeDefined();
    checkUmlFrame(verticalResult.scene!);
  });

  it("rejects relationships that reference undeclared nodes", async () => {
    const result = await render(`meta:
  inline: 2
  type: usecase
model:
  actors: [Customer]
  usecases: [Browse catalog]
  relations:
    - Customer --> Ghost
`);
    expect(result.svg).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain("E_UNKNOWN_NODE");
  });

  it("rejects UML-invalid relationship pairings", async () => {
    const result = await render(`meta:
  inline: 2
  type: usecase
model:
  actors: [Customer]
  usecases: [Browse catalog, Place order]
  relations:
    - Customer ..> Browse catalog : include
    - Browse catalog -- Place order
`);
    expect(result.svg).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toEqual([
      "E_BAD_RELATION_TYPE",
      "E_BAD_RELATION_TYPE",
    ]);
    expect(result.diagnostics.map((d) => d.range?.start.line)).toEqual([8, 9]);
  });

  it("styles individual relationships by source ID", async () => {
    const result = await render(`${SOURCE}style:
  edges:
    "Customer->Browse catalog":
      stroke: "#ff00ff"
      markerEnd: diamond-filled
`);
    expect(result.diagnostics).toEqual([]);

    const edge = result.scene!.root.find((node) => node.id === "edge:Customer->Browse catalog");
    expect(edge).toMatchObject({ kind: "group", role: "edge" });
    if (edge?.kind === "group") {
      expect(edge.children[0]).toMatchObject({
        kind: "path",
        markerEnd: "diamond-filled",
        style: { stroke: "#ff00ff" },
      });
    }
  });

  it("keeps model/style isolation: box styles do not touch UI shapes, group styles do", async () => {
    const result = await render(`${SOURCE}style:
  box:
    fill: "#ff0000"
    radius: 4
  groups:
    usecase:
      fill: "#eaf2ff"
    actor:
      stroke: "#123456"
  nodes:
    "Pay":
      fill: "#abcdef"
`);
    expect(result.diagnostics).toEqual([]);

    const shape = (id: string) => {
      const group = result.scene!.root.find((node) => node.id === id);
      if (group?.kind !== "group") return undefined;
      return group.children.find((child) => child.kind === "ellipse" || child.kind === "rect");
    };

    expect(shape("usecase:Pay")).toMatchObject({ kind: "ellipse", style: { fill: "#abcdef" } });
    expect(shape("usecase:Browse catalog")).toMatchObject({ kind: "ellipse", style: { fill: "#eaf2ff" } });
    expect(shape("actor:Customer")).toMatchObject({ kind: "rect", style: { stroke: "#123456", fill: "none" } });

    // The system boundary is not a box either.
    const system = shape("system:Online Shop");
    if (system?.kind === "rect") expect(system.style.fill).not.toBe("#ff0000");
  });

  it("renders third-party components to the right of the system boundary", async () => {
    const result = await render(`meta:
  inline: 2
  type: usecase
model:
  system: Shop
  actors: [Customer]
  usecases: [Pay]
  components: [Payment Gateway]
  relations:
    - Customer --> Pay
    - Pay --> Payment Gateway
`);
    expect(result.diagnostics).toEqual([]);

    const scene = result.scene!;
    const bounds = (id: string) => {
      const group = scene.root.find((node) => node.id === id);
      if (group?.kind !== "group") return undefined;
      const rect = group.children.find((child) => child.kind === "rect");
      return rect?.kind === "rect" ? rect : undefined;
    };
    const system = bounds("system:Shop");
    const component = bounds("component:Payment Gateway");
    expect(system).toBeDefined();
    expect(component).toBeDefined();
    expect(component!.x).toBeGreaterThan(system!.x + system!.width);

    const group = scene.root.find((node) => node.id === "component:Payment Gateway");
    if (group?.kind === "group") {
      expect(group.role).toBe("component");
      expect(group.children.map((child) => child.id)).toEqual(expect.arrayContaining([
        "component:Payment Gateway:body",
        "component:Payment Gateway:icon",
        "component:Payment Gateway:stereotype",
        "component:Payment Gateway:label",
      ]));
    }
    expect(scene.root.some((node) => node.id === "edge:Pay->Payment Gateway")).toBe(true);
  });

  it("rejects duplicate names across actors, use cases, and components", async () => {
    const result = await render(`meta:
  inline: 2
  type: usecase
model:
  usecases: [Pay]
  components: [Pay]
`);
    expect(result.svg).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain("E_DUPLICATE_NODE");
  });

  it("rejects component-to-actor associations", async () => {
    const result = await render(`meta:
  inline: 2
  type: usecase
model:
  actors: [Customer]
  components: [Payment Gateway]
  relations:
    - Customer -- Payment Gateway
`);
    expect(result.svg).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain("E_BAD_RELATION_TYPE");
  });

  it("keeps the parent on the requested side when parent-child-layout opposes direction", async () => {
    const source = (layout: string) => `meta:
  inline: 2
  type: usecase
model:
  usecases: [Parent, Child]
  relations:
    - Child --|> Parent
layout:
${layout}`;
    const centers = async (layout: string) => {
      const result = await render(source(layout));
      expect(result.diagnostics).toEqual([]);
      const cy = (id: string) => {
        const group = result.scene!.root.find((node) => node.id === id);
        const ellipse = group?.kind === "group"
          ? group.children.find((child) => child.kind === "ellipse")
          : undefined;
        return (ellipse as { cy: number }).cy;
      };
      return { parent: cy("usecase:Parent"), child: cy("usecase:Child") };
    };

    // BT flow, BT hierarchy: the parent is below (flow bottom → top).
    const flow = await centers("  direction: BT\n");
    expect(flow.parent).toBeGreaterThan(flow.child);

    // BT flow but TB hierarchy: the parent must be above the child.
    const opposed = await centers("  direction: BT\n  parent-child-layout: TB\n");
    expect(opposed.parent).toBeLessThan(opposed.child);
  });

  it("warns when direction and parent-child-layout are perpendicular", async () => {
    const result = await render(`${SOURCE}layout:
  direction: LR
  parent-child-layout: TB
`);
    expect(result.diagnostics.map((d) => d.code)).toContain("W_LAYOUT_CONFLICT");
    expect(result.svg).toBeDefined();
  });
});
