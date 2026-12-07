import type {
  Direction, LayoutEngine, LayoutGraph, LayoutResult, MarkerKind,
  PlacedBox, Point, SceneGraph, SceneNode, Style, TextMeasurer,
} from "@inline/core";
import {
  placeLabelOnPath, routeAroundObstacles, simplifyPoints,
} from "@inline/layout/routing";
import type {
  UseCaseActor, UseCaseComponent, UseCaseModel, UseCaseNode, UseCaseNodeKind, UseCaseRelation,
} from "./model";
import { theme } from "./theme";

/** Height of the stick-figure part of an actor, excluding its label (pixels). */
const ACTOR_FIGURE_H = 54;
/** Gap between an actor figure and its label (pixels). */
const ACTOR_LABEL_GAP = 8;
/** Clearance below an actor label so edges leaving the node never graze the text (pixels). */
const ACTOR_BOTTOM_PAD = 6;
/** Minimum actor bounding-box width (pixels). */
const ACTOR_MIN_W = 64;
/** Minimum use case ellipse width (pixels). */
const USECASE_MIN_W = 150;
/** Minimum use case ellipse height (pixels). */
const USECASE_MIN_H = 64;
/** Padding between the use case union and the system boundary (pixels). */
const SYSTEM_PAD = 30;
/** Baseline offset of the system label inside the boundary's top padding (pixels). */
const SYSTEM_LABEL_BASELINE = 20;
/** Layout node id for the system boundary container (never a model name). */
const SYSTEM_NODE_ID = "@system";
/** Padding inside the system boundary: room for the title above the use cases (pixels). */
const SYSTEM_PADDING = "[top=44,left=30,bottom=30,right=30]";
/** ELK direction strings for the use-case arrangement inside the system. */
const ELK_DIRECTION: Record<Direction, string> = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };
/** Horizontal gap between the system boundary and the component column (pixels). */
const COMPONENT_GAP = 70;
/** Vertical gap between stacked components (pixels). */
const COMPONENT_STACK_GAP = 26;
/** Minimum component box width (pixels). */
const COMPONENT_MIN_W = 150;
/** Component box height (pixels). */
const COMPONENT_H = 58;
/** Outer canvas margin (pixels). */
const CANVAS_MARGIN = 40;

/**
 * Runtime environment for the use case scene builder.
 */
export interface UseCaseEnv {
  measurer: TextMeasurer;
  layout: LayoutEngine;
  direction?: Direction;
  /**
   * Requested parent → child orientation (`layout.parent-child-layout`).
   * Parents are kept on the "before" side of this direction.
   */
  parentChildLayout?: Direction;
}

/** Merges a font family into a style object without mutation. */
const withFont = (s: Style, family: string): Style => ({ ...s, fontFamily: family });

/**
 * Whether a hierarchy edge should be reversed before layout so the parent is
 * placed first. ELK places a source before its target along the overall
 * `direction`; the parent must be first whenever the requested hierarchy
 * orientation matches that direction. Opposite orientations on the same axis
 * are honoured by submitting the child as the source instead.
 */
const hierarchyReversed = (direction: Direction, parentChild: Direction): boolean =>
  direction === parentChild;

/** Maps every model name to its UML node kind. */
function nodeKinds(model: UseCaseModel): Map<string, UseCaseNodeKind> {
  const kinds = new Map<string, UseCaseNodeKind>();
  for (const actor of model.actors) kinds.set(actor.id, "actor");
  for (const useCase of model.useCases) kinds.set(useCase.id, "usecase");
  for (const component of model.components) kinds.set(component.id, "component");
  return kinds;
}

/**
 * Direction that governs an edge's placement. With a system boundary the outer
 * frame is always horizontal (actors left, system middle, components right), so
 * only edges inside the system follow the requested `direction`.
 */
function effectiveDirection(
  relation: UseCaseRelation,
  kinds: Map<string, UseCaseNodeKind>,
  direction: Direction,
  hasSystem: boolean,
): Direction {
  if (!hasSystem) return direction;
  const insideSystem =
    kinds.get(relation.from) === "usecase" && kinds.get(relation.to) === "usecase";
  return insideSystem ? direction : "LR";
}

/**
 * Whether the edge must be flipped for layout. Two reasons:
 * - hierarchy edges follow `parent-child-layout`;
 * - actor/use-case associations always point from the actor into the system,
 *   so partition ordering (actors before the system) is never violated.
 * The routed points are flipped back before rendering.
 */
function layoutReversed(
  relation: UseCaseRelation,
  kinds: Map<string, UseCaseNodeKind>,
  direction: Direction,
  parentChild: Direction,
  hasSystem: boolean,
): boolean {
  if (relation.kind === "generalization") {
    return hierarchyReversed(effectiveDirection(relation, kinds, direction, hasSystem), parentChild);
  }
  if (relation.kind === "association") {
    return kinds.get(relation.from) === "usecase" && kinds.get(relation.to) === "actor";
  }
  return false;
}

/**
 * Returns the pre-layout bounding box for a use case ellipse.
 *
 * The box is enlarged beyond the measured text so the text's bounding
 * rectangle stays inside the ellipse (a rectangle inscribed in an ellipse
 * needs roughly `sqrt(2)` extra width and height).
 */
function useCaseSize(node: UseCaseNode, m: TextMeasurer) {
  const text = m.measure(node.id, theme.usecaseText);
  return {
    width: Math.max(USECASE_MIN_W, text.width * 1.5 + 30),
    height: Math.max(USECASE_MIN_H, text.height * 1.9 + 18),
  };
}

/** Returns the pre-layout bounding box for an actor, including its label. */
function actorSize(actor: UseCaseActor, m: TextMeasurer) {
  const text = m.measure(actor.id, theme.actorText);
  return {
    width: Math.max(ACTOR_MIN_W, text.width + 20),
    height: ACTOR_FIGURE_H + ACTOR_LABEL_GAP + text.height + ACTOR_BOTTOM_PAD,
  };
}

/** Returns the pre-layout bounding box for a third-party component. */
function componentSize(component: UseCaseComponent, m: TextMeasurer) {
  const name = m.measure(component.id, theme.componentText);
  const stereotype = m.measure("«component»", theme.componentStereotype);
  return {
    width: Math.max(COMPONENT_MIN_W, name.width + 40, stereotype.width + 40),
    height: COMPONENT_H,
  };
}

/** Generates stable, unique relationship IDs (`"A->B"`, `"A->B#2"`, …). */
function relationIds(model: UseCaseModel): string[] {
  const seen = new Map<string, number>();
  return model.relations.map((r) => {
    const base = `${r.from}->${r.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

/** Text displayed for include/extend relationships. */
const stereotypeText = (kind: UseCaseRelation["kind"]): string | undefined =>
  kind === "include" ? "«include»" : kind === "extend" ? "«extend»" : undefined;

/** Measured edge-label descriptor. */
const labelBox = (text: string, style: Style, m: TextMeasurer) => {
  const size = m.measure(text, style);
  return { text, width: size.width + 8, height: size.height + 4 };
};

/** Whether a relation touches a third-party component. */
const touchesComponent = (relation: UseCaseRelation, components: Set<string>): boolean =>
  components.has(relation.from) || components.has(relation.to);

/**
 * **Layout stage**: Converts the semantic use case model into a generic
 * `LayoutGraph` that mirrors the UML structure:
 *
 * - **Actors** are root nodes in partition 0 (the outside-left group).
 * - **Use cases** live *inside* the system boundary compound node in
 *   partition 1, so ELK sizes and lays out the system box itself instead of
 *   treating every use case as a sibling of the actors.
 * - **Components** are external third parties placed deterministically to the
 *   right of the system boundary after layout, so they never disturb the
 *   actor/use-case flow.
 *
 * Hierarchy edges follow `layout.parent-child-layout`, and actor/use-case
 * associations always enter the system from the actor side. Flipped edges are
 * restored when building the scene.
 */
export function toLayoutGraph(model: UseCaseModel, env: UseCaseEnv): LayoutGraph {
  const ids = relationIds(model);
  const direction = env.direction ?? "LR";
  const parentChild = env.parentChildLayout ?? direction;
  const components = new Set(model.components.map((component) => component.id));
  const kinds = nodeKinds(model);
  const hasSystem = Boolean(model.system && model.useCases.length > 0);

  const actorNodes = model.actors.map((actor) => ({
    id: actor.id,
    ...actorSize(actor, env.measurer),
    layoutOptions: { "elk.partition": "0" },
  }));
  const useCaseNodes = model.useCases.map((node) => ({
    id: node.id,
    ...useCaseSize(node, env.measurer),
  }));

  // With a system label the use cases become children of the boundary box;
  // without one they still form a second partition so actors stay outside.
  const containerNodes = hasSystem
    ? [{
        id: SYSTEM_NODE_ID,
        width: 0,
        height: 0,
        children: useCaseNodes,
        layoutOptions: {
          "elk.partition": "1",
          "elk.padding": SYSTEM_PADDING,
          // Outer frame stays horizontal (actors | system); the requested
          // direction arranges the use cases inside the system.
          "elk.direction": ELK_DIRECTION[direction],
        },
      }]
    : useCaseNodes.map((node) => ({ ...node, layoutOptions: { "elk.partition": "1" } }));

  return {
    // The UML frame is always horizontal: actors left, system middle,
    // third-party components right.
    direction: hasSystem ? "LR" : direction,
    nodes: [...actorNodes, ...containerNodes],
    edges: model.relations
      .map((relation, index) => {
        const id = `edge:${ids[index]}`;
        const reversed = layoutReversed(relation, kinds, direction, parentChild, hasSystem);
        const label = stereotypeText(relation.kind) ?? relation.label;
        const labels = label
          ? [{
              id: `${id}:label`,
              ...labelBox(label, stereotypeText(relation.kind) ? theme.stereotype : theme.edgeLabel, env.measurer),
              placement: "center" as const,
            }]
          : [];
        return {
          id,
          source: reversed ? relation.to : relation.from,
          target: reversed ? relation.from : relation.to,
          labels,
        };
      })
      // Component relationships are routed manually after layout.
      .filter((edge, index) => !touchesComponent(model.relations[index]!, components)),
  };
}

// ---------------------------------------------------------- scene build

/** Builds the stick-figure group for one actor. */
function actorGroup(actor: UseCaseActor, box: PlacedBox, measurer: TextMeasurer): SceneNode {
  const id = `actor:${actor.id}`;
  const labelHeight = measurer.measure(actor.id, theme.actorText).height;
  const figureHeight = Math.max(
    ACTOR_FIGURE_H,
    box.height - ACTOR_LABEL_GAP - labelHeight - ACTOR_BOTTOM_PAD,
  );
  const cx = box.x + box.width / 2;
  const headRadius = Math.min(8, figureHeight * 0.14);
  const hipY = box.y + figureHeight * 0.64;
  const shoulderY = box.y + figureHeight * 0.4;
  const armSpan = Math.max(10, Math.min(24, box.width / 2 - 6));
  const legSpan = Math.max(7, Math.min(13, box.width / 4));
  const labelBaseline = box.y + figureHeight + ACTOR_LABEL_GAP + labelHeight * 0.8;

  return {
    kind: "group", id, sourceId: actor.id, role: "actor", label: `Actor: ${actor.id}`,
    children: [
      {
        kind: "rect", id: `${id}:head`, sourceId: actor.id,
        x: cx - headRadius, y: box.y,
        width: headRadius * 2, height: headRadius * 2,
        style: { ...theme.actor, radius: headRadius },
      },
      {
        kind: "path", id: `${id}:body`, sourceId: actor.id,
        points: [
          { x: cx, y: box.y + headRadius * 2 },
          { x: cx, y: hipY },
        ],
        style: theme.actorLine,
      },
      {
        kind: "path", id: `${id}:arms`, sourceId: actor.id,
        points: [
          { x: cx - armSpan, y: shoulderY },
          { x: cx + armSpan, y: shoulderY },
        ],
        style: theme.actorLine,
      },
      {
        kind: "path", id: `${id}:leg-left`, sourceId: actor.id,
        points: [
          { x: cx, y: hipY },
          { x: cx - legSpan, y: box.y + figureHeight },
        ],
        style: theme.actorLine,
      },
      {
        kind: "path", id: `${id}:leg-right`, sourceId: actor.id,
        points: [
          { x: cx, y: hipY },
          { x: cx + legSpan, y: box.y + figureHeight },
        ],
        style: theme.actorLine,
      },
      {
        kind: "text", id: `${id}:label`, sourceId: actor.id,
        x: cx, y: labelBaseline, text: actor.id,
        style: withFont(theme.actorText, theme.font),
      },
    ],
  };
}

/** Builds the ellipse group for one use case. */
function useCaseGroup(node: UseCaseNode, box: PlacedBox): SceneNode {
  const id = `usecase:${node.id}`;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const fontSize = theme.usecaseText.fontSize ?? 13;
  return {
    kind: "group", id, sourceId: node.id, role: "usecase", label: `Use case: ${node.id}`,
    children: [
      {
        kind: "ellipse", id: `${id}:shape`, sourceId: node.id,
        cx, cy, rx: box.width / 2, ry: box.height / 2,
        style: theme.usecase,
      },
      {
        kind: "text", id: `${id}:label`, sourceId: node.id,
        x: cx, y: cy + fontSize * 0.35, text: node.id,
        style: withFont(theme.usecaseText, theme.font),
      },
    ],
  };
}

/**
 * Builds the UML component box for one third-party component:
 * a rectangle with the «component» stereotype, its name, and the
 * two-tab component icon in the top-right corner.
 */
function componentGroup(component: UseCaseComponent, box: PlacedBox): SceneNode {
  const id = `component:${component.id}`;
  const cx = box.x + box.width / 2;
  const iconX = box.x + box.width - 34;
  const iconY = box.y + 9;
  return {
    kind: "group", id, sourceId: component.id, role: "component", label: `Component: ${component.id}`,
    children: [
      {
        kind: "rect", id: `${id}:body`, sourceId: component.id,
        x: box.x, y: box.y, width: box.width, height: box.height,
        style: theme.component,
      },
      {
        kind: "rect", id: `${id}:icon`, sourceId: component.id,
        x: iconX, y: iconY, width: 18, height: 12,
        style: theme.componentIcon,
      },
      {
        kind: "rect", id: `${id}:icon-tab-1`, sourceId: component.id,
        x: iconX - 5, y: iconY + 2, width: 6, height: 3,
        style: theme.componentIcon,
      },
      {
        kind: "rect", id: `${id}:icon-tab-2`, sourceId: component.id,
        x: iconX - 5, y: iconY + 7, width: 6, height: 3,
        style: theme.componentIcon,
      },
      {
        kind: "text", id: `${id}:stereotype`, sourceId: component.id,
        x: cx, y: box.y + 22, text: "«component»",
        style: withFont(theme.componentStereotype, theme.font),
      },
      {
        kind: "text", id: `${id}:label`, sourceId: component.id,
        x: cx, y: box.y + box.height - 14, text: component.id,
        style: withFont(theme.componentText, theme.font),
      },
    ],
  };
}

/**
 * Axis-aligned bounds of the system boundary, or `null` when the model has no
 * system label or no use cases. The compound layout node is authoritative;
 * the use-case bounding box is only a fallback for custom layout engines that
 * do not return container boxes.
 */
function systemBoundary(model: UseCaseModel, layout: LayoutResult): PlacedBox | null {
  if (!model.system || model.useCases.length === 0) return null;
  const container = layout.nodes[SYSTEM_NODE_ID];
  if (container) return container;
  const boxes = model.useCases
    .map((node) => layout.nodes[node.id])
    .filter((box): box is PlacedBox => box !== undefined);
  if (boxes.length === 0) return null;

  const x = Math.min(...boxes.map((box) => box.x)) - SYSTEM_PAD;
  const y = Math.min(...boxes.map((box) => box.y)) - SYSTEM_PAD;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + SYSTEM_PAD;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + SYSTEM_PAD;
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * Places third-party components in a vertical column immediately to the right
 * of the system boundary (or right of every use case when no boundary exists).
 * The column is centred on the boundary and never overlaps it.
 */
function componentBoxes(
  model: UseCaseModel,
  layout: LayoutResult,
  boundary: PlacedBox | null,
  m: TextMeasurer,
): Map<string, PlacedBox> {
  const result = new Map<string, PlacedBox>();
  if (model.components.length === 0) return result;

  const useCaseRight = Math.max(
    0,
    ...model.useCases.map((node) => {
      const box = layout.nodes[node.id];
      return box ? box.x + box.width : 0;
    }),
  );
  const actorRight = Math.max(
    0,
    ...model.actors.map((actor) => {
      const box = layout.nodes[actor.id];
      return box ? box.x + box.width : 0;
    }),
  );
  const contentRight = Math.max(useCaseRight, actorRight);
  const anchorRight = boundary
    ? Math.max(boundary.x + boundary.width, contentRight)
    : Math.max(contentRight, layout.width - CANVAS_MARGIN);
  const sizes = model.components.map((component) => componentSize(component, m));
  const columnWidth = Math.max(...sizes.map((size) => size.width));
  const totalHeight = sizes.reduce((sum, size) => sum + size.height, 0)
    + COMPONENT_STACK_GAP * (sizes.length - 1);
  const centerY = boundary ? boundary.y + boundary.height / 2 : layout.height / 2;
  let y = Math.max(CANVAS_MARGIN, centerY - totalHeight / 2);
  const x = anchorRight + COMPONENT_GAP;

  model.components.forEach((component, index) => {
    const size = sizes[index]!;
    result.set(component.id, { x, y, width: Math.max(columnWidth, size.width), height: size.height });
    y += size.height + COMPONENT_STACK_GAP;
  });
  return result;
}

/** Builds the optional system boundary around every use case. */
function systemGroup(model: UseCaseModel, boundary: PlacedBox | null): SceneNode | null {
  if (!model.system || !boundary) return null;
  const id = `system:${model.system}`;
  return {
    kind: "group", id, sourceId: model.system, role: "system", label: `System: ${model.system}`,
    children: [
      {
        kind: "rect", id: `${id}:boundary`, sourceId: model.system,
        x: boundary.x, y: boundary.y, width: boundary.width, height: boundary.height,
        style: theme.system,
      },
      {
        kind: "text", id: `${id}:label`, sourceId: model.system,
        x: boundary.x + 12, y: boundary.y + SYSTEM_LABEL_BASELINE, text: model.system,
        style: withFont(theme.systemLabel, theme.font),
      },
    ],
  };
}

/** Visual definition for each relationship kind. */
const RELATION_VISUAL: Record<UseCaseRelation["kind"], { style: Style; markerEnd?: MarkerKind }> = {
  association: { style: theme.association, markerEnd: "arrow-open" },
  include: { style: theme.dependency, markerEnd: "arrow-open" },
  extend: { style: theme.dependency, markerEnd: "arrow-open" },
  generalization: { style: theme.generalization, markerEnd: "triangle-hollow" },
};

/** Centre of a placed box. */
const centerOf = (box: PlacedBox): Point => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/**
 * Routes an association/generalization that touches a third-party component.
 *
 * Component edges are not part of the ELK graph. They leave the system through
 * a vertical channel between the boundary and the component column, so they
 * never cross a use case or the system title.
 *
 * @param boxes - Bounding boxes keyed by model name (actors, use cases, components).
 * @param componentNames - Names that identify components, so endpoints can be told apart.
 */
function routeComponentRelation(
  relation: UseCaseRelation,
  boxes: Map<string, PlacedBox>,
  componentNames: Set<string>,
  boundary: PlacedBox | null,
): Point[] {
  const from = boxes.get(relation.from);
  const to = boxes.get(relation.to);
  if (!from || !to) return [];

  const fromCenter = centerOf(from);
  const toCenter = centerOf(to);
  const fromIsComponent = componentNames.has(relation.from);
  const toIsComponent = componentNames.has(relation.to);

  if (fromIsComponent && toIsComponent) {
    // Two components: connect the facing vertical sides through the column gap.
    const top = fromCenter.y <= toCenter.y ? from : to;
    const bottom = top === from ? to : from;
    const x = (top.x + top.width / 2 + bottom.x + bottom.width / 2) / 2;
    const points = [
      { x, y: top.y + top.height },
      { x, y: bottom.y },
    ];
    return top === from ? points : [...points].reverse();
  }

  // Use case ↔ component.
  const useCaseBox = fromIsComponent ? to : from;
  const componentBox = fromIsComponent ? from : to;
  const useCaseCenter = centerOf(useCaseBox);
  const componentCenter = centerOf(componentBox);
  const startX = useCaseBox.x + useCaseBox.width;
  const boundaryRight = boundary ? boundary.x + boundary.width : startX;
  const channelX = boundaryRight + (componentBox.x - boundaryRight) / 2;
  const points = [
    { x: startX, y: useCaseCenter.y },
    { x: channelX, y: useCaseCenter.y },
    { x: channelX, y: componentCenter.y },
    { x: componentBox.x, y: componentCenter.y },
  ];
  return fromIsComponent ? [...points].reverse() : points;
}

/** A relationship routed to a polyline, before scene assembly. */
interface RoutedRelation {
  relation: UseCaseRelation;
  id: string;
  points: Point[];
}

/** Builds the routed polyline for one relationship. */
function routeRelation(
  relation: UseCaseRelation,
  id: string,
  layout: LayoutResult,
  componentMap: Map<string, PlacedBox>,
  componentNames: Set<string>,
  kinds: Map<string, UseCaseNodeKind>,
  boundary: PlacedBox | null,
  direction: Direction,
  parentChildLayout: Direction,
): Point[] {
  if (componentNames.has(relation.from) || componentNames.has(relation.to)) {
    const boxes = new Map<string, PlacedBox>(Object.entries(layout.nodes));
    for (const [name, box] of componentMap) boxes.set(name, box);
    const points = simplifyPoints(routeComponentRelation(relation, boxes, componentNames, boundary));
    const obstacles = [...boxes]
      .filter(([name]) => name !== relation.from && name !== relation.to && name !== SYSTEM_NODE_ID)
      .map(([, box]) => box);
    return routeAroundObstacles(points, { obstacles });
  }
  const routed = layout.edges[`edge:${id}`];
  if (!routed) return [];
  const reversed = layoutReversed(relation, kinds, direction, parentChildLayout, boundary !== null);
  const points = reversed ? [...routed.points].reverse() : routed.points;
  // ELK returns edge coordinates relative to the lowest common ancestor of the
  // endpoints. Use-case ↔ use-case edges live inside the system container, so
  // their routes are container-relative and must be moved to canvas space.
  if (
    boundary
    && kinds.get(relation.from) === "usecase"
    && kinds.get(relation.to) === "usecase"
  ) {
    return points.map((point) => ({ x: point.x + boundary.x, y: point.y + boundary.y }));
  }
  return points;
}

/**
 * **Scene build stage**: Assembles the scene graph from the domain model and
 * the computed layout.
 *
 * Paint order: system boundary, then relationships, then nodes, so edges end
 * beneath actor/use-case/component shapes.
 */
export function buildUseCaseScene(
  model: UseCaseModel,
  layout: LayoutResult,
  measurer: TextMeasurer,
  direction: Direction = "LR",
  parentChildLayout: Direction = direction,
): SceneGraph {
  const ids = relationIds(model);
  const boundary = systemBoundary(model, layout);
  const components = componentBoxes(model, layout, boundary, measurer);
  const componentNames = new Set(model.components.map((component) => component.id));
  const kinds = nodeKinds(model);

  // Node boxes used as label obstacles and for component routing. The system
  // container is excluded: labels live inside it, and component edges must
  // cross its boundary rather than avoid it.
  const nodeBoxes: PlacedBox[] = [
    ...Object.entries(layout.nodes)
      .filter(([id]) => id !== SYSTEM_NODE_ID)
      .map(([, box]) => box),
    ...components.values(),
  ];
  const systemLabelBox: PlacedBox | null = model.system && boundary
    ? (() => {
        const size = measurer.measure(model.system, theme.systemLabel);
        return {
          x: boundary.x + 8,
          y: boundary.y + SYSTEM_LABEL_BASELINE - size.height,
          width: size.width + 8,
          height: size.height + 6,
        };
      })()
    : null;

  // Phase 1: route every relationship.
  const initial: RoutedRelation[] = model.relations.map((relation, index) => ({
    relation,
    id: ids[index]!,
    points: routeRelation(relation, ids[index]!, layout, components, componentNames, kinds, boundary, direction, parentChildLayout),
  })).filter((item) => item.points.length >= 2);

  // Phase 2: keep routes clear of the system title. Component routes already
  // pass through the right-hand channel, so only ordinary edges are repaired.
  const repaired: RoutedRelation[] = initial.map((item) => {
    if (!systemLabelBox || touchesComponent(item.relation, componentNames)) return item;
    return {
      ...item,
      points: routeAroundObstacles(item.points, {
        obstacles: [systemLabelBox],
        avoid: initial.filter((other) => other !== item).map((other) => other.points),
        bounds: { width: layout.width, height: layout.height },
      }),
    };
  });

  // Phase 3: place labels in the first collision-free slot along each edge.
  const canvasWidth = Math.max(layout.width, ...[...components.values()].map((box) => box.x + box.width + CANVAS_MARGIN));
  const canvasHeight = Math.max(layout.height, ...[...components.values()].map((box) => box.y + box.height + CANVAS_MARGIN));
  const placedLabels: PlacedBox[] = [];
  const edges: SceneNode[] = [];
  for (const item of repaired) {
    const { relation, id, points } = item;
    const visual = RELATION_VISUAL[relation.kind];
    const markerEnd = relation.kind === "association" && relation.directed === false
      ? undefined
      : visual.markerEnd;

    const children: SceneNode[] = [{
      kind: "path", id: `edge:${id}:line`, sourceId: id,
      points, markerEnd, style: visual.style,
    }];

    const stereotype = stereotypeText(relation.kind);
    const label = stereotype ?? relation.label;
    const labelStyle = stereotype ? theme.stereotype : theme.edgeLabel;
    if (label) {
      const size = measurer.measure(label, labelStyle);
      const labelBox = placeLabelOnPath(points, { width: size.width + 6, height: size.height + 4 }, {
        obstacles: [
          ...nodeBoxes,
          ...(systemLabelBox ? [systemLabelBox] : []),
        ],
        placed: placedLabels,
        edges: repaired.filter((other) => other.id !== id).map((other) => other.points),
        bounds: { width: canvasWidth, height: canvasHeight },
      });
      placedLabels.push(labelBox);
      children.push({
        kind: "text", id: `edge:${id}:label`, sourceId: id,
        x: labelBox.x + labelBox.width / 2,
        y: labelBox.y + labelBox.height * 0.75,
        text: label, style: withFont(labelStyle, theme.font),
      });
    }

    edges.push({
      kind: "group", id: `edge:${id}`, sourceId: id, role: "edge", styleGroups: [relation.kind],
      label: `${relation.from} ${relation.kind} ${relation.to}`, children,
    });
  }

  const nodes = [
    ...model.actors.flatMap((actor) => {
      const box = layout.nodes[actor.id];
      return box ? [actorGroup(actor, box, measurer)] : [];
    }),
    ...model.useCases.flatMap((node) => {
      const box = layout.nodes[node.id];
      return box ? [useCaseGroup(node, box)] : [];
    }),
    ...model.components.flatMap((component) => {
      const box = components.get(component.id);
      return box ? [componentGroup(component, box)] : [];
    }),
  ];
  const system = systemGroup(model, boundary);
  const componentRight = Math.max(0, ...[...components.values()].map((box) => box.x + box.width));
  const componentBottom = Math.max(0, ...[...components.values()].map((box) => box.y + box.height));

  return {
    version: 1,
    width: Math.max(layout.width, componentRight + CANVAS_MARGIN),
    height: Math.max(layout.height, componentBottom + CANVAS_MARGIN),
    background: theme.background,
    title: model.title,
    root: [...(system ? [system] : []), ...edges, ...nodes],
  };
}

/**
 * **Top-level use case renderer**: model → measure → layout → scene.
 */
export async function useCaseModelToScene(model: UseCaseModel, env: UseCaseEnv): Promise<SceneGraph> {
  const direction = env.direction ?? "LR";
  const parentChildLayout = env.parentChildLayout ?? direction;
  const layout = await env.layout.layout(toLayoutGraph(model, env));
  return buildUseCaseScene(model, layout, env.measurer, direction, parentChildLayout);
}
