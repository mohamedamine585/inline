"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  formatDiagnostic: () => formatDiagnostic,
  loadInline: () => loadInline,
  render: () => render,
  renderSvg: () => renderSvg
});
module.exports = __toCommonJS(src_exports);

// ../core/src/measure.ts
var ApproxTextMeasurer = class {
  /**
   * @param text - The string to measure.
   * @param style - Only `style.fontSize` and `style.fontWeight` are inspected.
   * @returns Approximate `{ width, height }` in pixels.
   */
  measure(text, style) {
    const size = style.fontSize ?? 13;
    const factor = style.fontWeight === "bold" ? 0.62 : 0.56;
    return { width: Math.ceil(text.length * size * factor), height: Math.ceil(size * 1.2) };
  }
};

// ../core/src/diagnostics.ts
function createDiagnostics() {
  const items = [];
  return {
    items,
    error: (code, message, range) => void items.push({ severity: "error", code, message, range }),
    warn: (code, message, range) => void items.push({ severity: "warning", code, message, range }),
    hasErrors: () => items.some((d) => d.severity === "error")
  };
}
function formatDiagnostic(d, file = "input") {
  const pos = d.range ? `${d.range.start.line}:${d.range.start.col}` : "-";
  return `${file}:${pos} ${d.severity} ${d.code} ${d.message}`;
}

// ../parser/src/index.ts
var import_yaml = require("yaml");
var import_yaml2 = require("yaml");
function toRange(start, end, lc) {
  const s = lc.linePos(start);
  const e = lc.linePos(end);
  return {
    start: { line: s.line, col: s.col, offset: start },
    end: { line: e.line, col: e.col, offset: end }
  };
}
function rangeOf(node, ctx) {
  const r = node?.range;
  return r ? toRange(r[0], r[1], ctx.lc) : void 0;
}
function asString(node) {
  if (!(0, import_yaml.isScalar)(node)) return void 0;
  const v = node.value;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return void 0;
}
function isNullNode(node) {
  return node == null || (0, import_yaml.isScalar)(node) && node.value == null;
}
function findPair(map, key) {
  return map.items.find((p) => asString(p.key) === key);
}
function entryText(node) {
  const s = asString(node);
  if (s !== void 0) return s;
  if ((0, import_yaml.isMap)(node) && node.items.length === 1) {
    const p = node.items[0];
    const k = asString(p.key);
    if (k === void 0) return void 0;
    if (isNullNode(p.value)) return k;
    const v = asString(p.value);
    return v === void 0 ? void 0 : `${k}: ${v}`;
  }
  return void 0;
}
var DIRECTIONS = ["TB", "LR", "BT", "RL"];
function readLayoutOptions(loaded, fallback = "TB") {
  const node = loaded.layout;
  if (!(0, import_yaml.isMap)(node)) return fallback;
  const pair = findPair(node, "direction");
  if (!pair) return fallback;
  const v = asString(pair.value)?.toUpperCase();
  if (v && DIRECTIONS.includes(v)) return v;
  loaded.ctx.diag.warn("W_BAD_DIRECTION", `layout.direction must be one of ${DIRECTIONS.join(", ")}; using ${fallback}`, rangeOf(pair.value, loaded.ctx));
  return fallback;
}
var SECTIONS = ["meta", "model", "style", "layout"];
function loadInline(text, diag) {
  const lc = new import_yaml.LineCounter();
  const doc = (0, import_yaml.parseDocument)(text, { lineCounter: lc, uniqueKeys: true, prettyErrors: false });
  const ctx = { lc, diag };
  for (const e of doc.errors)
    diag.error(`YAML_${e.code}`, e.message.split("\n")[0] ?? e.message, toRange(e.pos[0], e.pos[1], lc));
  for (const w of doc.warnings)
    diag.warn(`YAML_${w.code}`, w.message.split("\n")[0] ?? w.message, toRange(w.pos[0], w.pos[1], lc));
  if (doc.errors.length > 0) return null;
  const root = doc.contents;
  if (!(0, import_yaml.isMap)(root)) {
    diag.error("E_NOT_A_MAP", "An inline file must be a YAML mapping with `meta` and `model` sections");
    return null;
  }
  const sections = /* @__PURE__ */ new Map();
  for (const p of root.items) {
    const name = asString(p.key);
    if (name === void 0 || !SECTIONS.includes(name)) {
      diag.warn(
        "W_UNKNOWN_SECTION",
        `Unknown top-level section "${name ?? "?"}" (expected ${SECTIONS.join(", ")})`,
        rangeOf(p.key, ctx)
      );
      continue;
    }
    sections.set(name, p);
  }
  const metaPair = sections.get("meta");
  const modelPair = sections.get("model");
  if (!metaPair) diag.error("E_MISSING_META", "Missing `meta` section (needs at least `type`)");
  if (!modelPair) diag.error("E_MISSING_MODEL", "Missing `model` section");
  if (!metaPair || !modelPair) return null;
  const metaNode = metaPair.value;
  if (!(0, import_yaml.isMap)(metaNode)) {
    diag.error("E_BAD_META", "`meta` must be a mapping, e.g. `type: class`", rangeOf(metaPair.key, ctx));
    return null;
  }
  const typePair = findPair(metaNode, "type");
  const type = typePair ? asString(typePair.value) : void 0;
  if (!type) {
    diag.error("E_MISSING_TYPE", 'meta.type is required, e.g. "type: class"', rangeOf(metaNode, ctx) ?? rangeOf(metaPair.key, ctx));
    return null;
  }
  const verPair = findPair(metaNode, "inline");
  if (verPair) {
    const v = (0, import_yaml.isScalar)(verPair.value) ? verPair.value.value : void 0;
    if (v !== 1) diag.warn("W_FORMAT_VERSION", `Unsupported format version ${String(v)}; this engine reads version 1`, rangeOf(verPair.value, ctx));
  }
  const titlePair = findPair(metaNode, "title");
  return {
    meta: {
      inline: verPair && (0, import_yaml.isScalar)(verPair.value) && typeof verPair.value.value === "number" ? verPair.value.value : void 0,
      type,
      title: titlePair ? asString(titlePair.value) : void 0,
      typeRange: rangeOf(typePair?.value, ctx)
    },
    model: modelPair.value,
    style: sections.get("style")?.value,
    layout: sections.get("layout")?.value,
    ctx
  };
}

// ../diagrams/class/src/theme.ts
var theme = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
  box: { fill: "#f7f9fc", stroke: "#9cacc1", strokeWidth: 1.5, radius: 9 },
  header: { fontSize: 16, fontWeight: "bold", fill: "#26364a", textAnchor: "middle" },
  stereotype: { fontSize: 12, fontStyle: "italic", fill: "#718096", textAnchor: "middle" },
  member: { fontSize: 14, fill: "#334155", textAnchor: "start" },
  divider: { stroke: "#dbe3ee", strokeWidth: 1 },
  edge: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" },
  edgeLabel: { fontSize: 13, fill: "#475569", textAnchor: "middle" },
  mult: { fontSize: 12, fill: "#64748b", textAnchor: "middle" }
};

// ../diagrams/class/src/toScene.ts
var PAD = 12;
var ROW = 22;
var MIN_W = 130;
var edgeVisual = {
  association: { end: "arrow-open" },
  inheritance: { end: "triangle-hollow" },
  realization: { end: "triangle-hollow", dash: "6 4" },
  composition: { start: "diamond-filled" },
  aggregation: { start: "diamond-hollow" },
  dependency: { end: "arrow-open", dash: "6 4" }
};
var withFont = (s, family) => ({ ...s, fontFamily: family });
function sizeOf(c, m) {
  const widths = [
    m.measure(c.name, theme.header).width,
    ...c.stereotype ? [m.measure(`\xAB${c.stereotype}\xBB`, theme.stereotype).width] : [],
    ...[...c.attributes, ...c.methods].map((x) => m.measure(x.text, theme.member).width)
  ];
  const w = Math.max(MIN_W, Math.max(...widths) + PAD * 2);
  const headerRows = c.stereotype ? 2 : 1;
  const h = headerRows * ROW + PAD / 2 + Math.max(c.attributes.length, 1) * ROW + PAD / 2 + Math.max(c.methods.length, 1) * ROW + PAD / 2;
  return { w, h };
}
function edgeIds(model) {
  const seen = /* @__PURE__ */ new Map();
  return model.relations.map((r) => {
    const base = `${r.from}->${r.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}
var isReversedForLayout = (r) => r.kind === "inheritance" || r.kind === "realization";
var labelBox = (text, style, m) => {
  const s = m.measure(text, style);
  return { text, width: s.width + 8, height: s.height + 4 };
};
function toLayoutGraph(model, env) {
  const ids = edgeIds(model);
  return {
    direction: env.direction ?? "TB",
    nodes: model.classes.map((c) => {
      const { w, h } = sizeOf(c, env.measurer);
      return { id: c.name, width: w, height: h };
    }),
    edges: model.relations.map((r, i) => {
      const rev = isReversedForLayout(r);
      const id = `edge:${ids[i]}`;
      const labels = [];
      if (r.label) labels.push({ id: `${id}:label`, ...labelBox(r.label, theme.edgeLabel, env.measurer), placement: "center" });
      if (r.fromMult) labels.push({ id: `${id}:from`, ...labelBox(r.fromMult, theme.mult, env.measurer), placement: rev ? "head" : "tail" });
      if (r.toMult) labels.push({ id: `${id}:to`, ...labelBox(r.toMult, theme.mult, env.measurer), placement: rev ? "tail" : "head" });
      return { id, source: rev ? r.to : r.from, target: rev ? r.from : r.to, labels };
    })
  };
}
function classGroup(c, b) {
  const id = `class:${c.name}`;
  const out = [
    { kind: "rect", id: `${id}:box`, sourceId: c.name, x: b.x, y: b.y, width: b.width, height: b.height, style: theme.box }
  ];
  const cx = b.x + b.width / 2;
  let y = b.y;
  if (c.stereotype) {
    out.push({
      kind: "text",
      id: `${id}:stereo`,
      sourceId: c.name,
      x: cx,
      y: y + ROW * 0.8,
      text: `\xAB${c.stereotype}\xBB`,
      style: withFont(theme.stereotype, theme.font)
    });
    y += ROW;
  }
  out.push({
    kind: "text",
    id: `${id}:name`,
    sourceId: c.name,
    x: cx,
    y: y + ROW * 0.8,
    text: c.name,
    style: withFont(theme.header, theme.font)
  });
  y += ROW + PAD / 2;
  const compartment = (items, key) => {
    out.push({
      kind: "path",
      id: `${id}:div:${key}`,
      sourceId: c.name,
      points: [{ x: b.x, y }, { x: b.x + b.width, y }],
      style: theme.divider
    });
    y += PAD / 2;
    items.forEach((it, i) => {
      out.push({
        kind: "text",
        id: `${id}:${key}:${i}`,
        sourceId: `${c.name}.${it.text}`,
        x: b.x + PAD,
        y: y + ROW * 0.72,
        text: it.text,
        style: withFont(theme.member, theme.mono)
      });
      y += ROW;
    });
    if (!items.length) y += ROW;
  };
  compartment(c.attributes, "attr");
  compartment(c.methods, "meth");
  return {
    kind: "group",
    id,
    sourceId: c.name,
    role: "class",
    styleGroups: c.tags,
    label: `Class ${c.name}`,
    children: out
  };
}
function edgeGroup(r, relId, layout) {
  const id = `edge:${relId}`;
  const routed = layout.edges[id];
  if (!routed) return null;
  const v = edgeVisual[r.kind];
  const points = isReversedForLayout(r) ? [...routed.points].reverse() : routed.points;
  const children = [{
    kind: "path",
    id: `${id}:line`,
    sourceId: relId,
    points,
    markerStart: v.start,
    markerEnd: r.kind === "association" && r.directed === false ? void 0 : v.end,
    style: { ...theme.edge, ...v.dash ? { dash: v.dash } : {} }
  }];
  const text = { label: r.label, from: r.fromMult, to: r.toMult };
  const styles = { label: theme.edgeLabel, from: theme.mult, to: theme.mult };
  for (const key of ["label", "from", "to"]) {
    const box = routed.labels[`${id}:${key}`];
    const t = text[key];
    if (!box || !t) continue;
    children.push({
      kind: "text",
      id: `${id}:${key}`,
      sourceId: relId,
      x: box.x + box.width / 2,
      y: box.y + box.height * 0.75,
      text: t,
      style: withFont(styles[key], theme.font)
    });
  }
  return {
    kind: "group",
    id,
    sourceId: relId,
    role: "edge",
    styleGroups: [r.kind],
    label: `${r.kind} from ${r.from} to ${r.to}`,
    children
  };
}
function buildClassScene(model, layout) {
  const ids = edgeIds(model);
  const edges = model.relations.map((r, i) => edgeGroup(r, ids[i], layout)).filter((n) => n !== null);
  const classes = model.classes.flatMap((c) => {
    const box = layout.nodes[c.name];
    return box ? [classGroup(c, box)] : [];
  });
  return {
    version: 1,
    width: layout.width,
    height: layout.height,
    background: theme.background,
    title: model.title,
    root: [...edges, ...classes]
    // edges first so boxes paint over line ends
  };
}
async function classModelToScene(model, env) {
  const layout = await env.layout.layout(toLayoutGraph(model, env));
  return buildClassScene(model, layout);
}

// ../diagrams/class/src/grammar.ts
var MEMBER_RE = /^\s*([+\-#~])?\s*([A-Za-z_$][\w$]*)\s*(\(([^)]*)\))?\s*(?::\s*(.+?))?\s*$/;
function parseMember(text) {
  const m = MEMBER_RE.exec(text);
  if (!m) {
    return {
      ok: false,
      message: `Cannot parse member "${text}". Expected: [+|-|#|~] name [: Type] or name(params) [: ReturnType]. Quote the whole item if it contains special characters.`
    };
  }
  const [, vis, name, parens, params, type] = m;
  const isMethod = parens !== void 0;
  const text2 = (vis ? `${vis} ` : "") + name + (isMethod ? `(${(params ?? "").trim()})` : "") + (type ? `: ${type}` : "");
  return {
    ok: true,
    value: {
      text: text2,
      kind: isMethod ? "method" : "attribute",
      visibility: vis,
      name,
      type
    }
  };
}
var ARROWS = {
  "--|>": { kind: "inheritance" },
  "<|--": { kind: "inheritance", reverse: true },
  "..|>": { kind: "realization" },
  "<|..": { kind: "realization", reverse: true },
  "*--": { kind: "composition" },
  // left is the whole (composition source)
  "--*": { kind: "composition", reverse: true },
  "o--": { kind: "aggregation" },
  "--o": { kind: "aggregation", reverse: true },
  "-->": { kind: "association" },
  "->": { kind: "association" },
  "<--": { kind: "association", reverse: true },
  "<-": { kind: "association", reverse: true },
  "--": { kind: "association", directed: false },
  "..>": { kind: "dependency" },
  "<..": { kind: "dependency", reverse: true }
};
var IDENT = "[A-Za-z_]\\w*";
var MULT = `"[^"]*"|[\\w.*]+`;
var esc = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
var arrowAlt = Object.keys(ARROWS).sort((a, b) => b.length - a.length).map(esc).join("|");
var REL_RE = new RegExp(
  `^\\s*(${IDENT})\\s+(?:(${MULT})\\s+)?(${arrowAlt})\\s+(?:(${MULT})\\s+)?(${IDENT})\\s*(?:\\:\\s*(.+?))?\\s*$`
);
var KW_RE = new RegExp(`^\\s*(${IDENT})\\s+(extends|implements)\\s+(${IDENT})\\s*(?:\\:\\s*(.+?))?\\s*$`);
var unquote = (s) => s === void 0 ? void 0 : s.replace(/^"(.*)"$/, "$1");
function parseRelation(text) {
  const kw = KW_RE.exec(text);
  if (kw) {
    const [, from, word, to, label2] = kw;
    return { ok: true, value: { from, to, kind: word === "extends" ? "inheritance" : "realization", label: label2 } };
  }
  const m = REL_RE.exec(text);
  if (!m) {
    return {
      ok: false,
      message: `Cannot parse relation "${text}". Expected: A [mult] <arrow> [mult] B [: label] with spaces around the arrow (arrows: --|>  ..|>  *--  o--  ->  -->  ..>  --), or "A extends B" / "A implements B".`
    };
  }
  const [, left, leftMult, arrow, rightMult, right, label] = m;
  const def = ARROWS[arrow];
  const lm = unquote(leftMult);
  const rm = unquote(rightMult);
  const rel = def.reverse ? { from: right, to: left, kind: def.kind, fromMult: rm, toMult: lm, label } : { from: left, to: right, kind: def.kind, fromMult: lm, toMult: rm, label };
  if (def.directed === false) rel.directed = false;
  return { ok: true, value: rel };
}

// ../diagrams/class/src/build.ts
var CLASS_NAME = /^[A-Za-z_]\w*$/;
function buildClass(name, value, ctx) {
  const cls = { name, attributes: [], methods: [] };
  if (isNullNode(value)) return cls;
  let members;
  if ((0, import_yaml2.isSeq)(value)) {
    members = value;
  } else if ((0, import_yaml2.isMap)(value)) {
    for (const p of value.items) {
      const key = asString(p.key);
      if (key === "members") members = p.value;
      else if (key === "stereotype") {
        const s = asString(p.value);
        if (s === void 0) ctx.diag.error("E_BAD_STEREOTYPE", "stereotype must be text", rangeOf(p.value, ctx));
        else cls.stereotype = s;
      } else if (key === "tags") {
        if (!(0, import_yaml2.isSeq)(p.value)) ctx.diag.error("E_BAD_TAGS", "tags must be a list, e.g. [entity, aggregate]", rangeOf(p.value, ctx));
        else cls.tags = p.value.items.map(asString).filter((t) => t !== void 0);
      } else {
        ctx.diag.warn(
          "W_UNKNOWN_KEY",
          `Unknown key "${key ?? "?"}" in class ${name} (expected members, tags, stereotype)`,
          rangeOf(p.key, ctx)
        );
      }
    }
  } else {
    ctx.diag.error("E_BAD_CLASS", `Class ${name} must be a mapping or a list of members`, rangeOf(value, ctx));
    return cls;
  }
  if (isNullNode(members)) return cls;
  if (!(0, import_yaml2.isSeq)(members)) {
    ctx.diag.error("E_BAD_MEMBERS", `members of ${name} must be a list`, rangeOf(members, ctx));
    return cls;
  }
  for (const item of members.items) {
    const text = entryText(item);
    if (text === void 0) {
      ctx.diag.error("E_BAD_MEMBER", "A member must be text like `id: UUID` or `place(): Order`", rangeOf(item, ctx));
      continue;
    }
    const r = parseMember(text);
    if (!r.ok) {
      ctx.diag.error("E_BAD_MEMBER", r.message, rangeOf(item, ctx));
      continue;
    }
    (r.value.kind === "method" ? cls.methods : cls.attributes).push(r.value);
  }
  return cls;
}
function buildModel(loaded) {
  const { model, ctx, meta } = loaded;
  if (!(0, import_yaml2.isMap)(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping of class names (plus an optional `relations` list)", rangeOf(model, ctx));
    return null;
  }
  const classes = [];
  let relationsNode;
  for (const p of model.items) {
    const name = asString(p.key);
    if (name === void 0) {
      ctx.diag.error("E_BAD_CLASS_NAME", "Class names must be text", rangeOf(p.key, ctx));
      continue;
    }
    if (name === "relations") {
      relationsNode = p.value;
      continue;
    }
    if (!CLASS_NAME.test(name))
      ctx.diag.error("E_BAD_CLASS_NAME", `"${name}" is not a valid class name (letters, digits, underscore)`, rangeOf(p.key, ctx));
    classes.push(buildClass(name, p.value, ctx));
  }
  const relations = [];
  const relRanges = [];
  if (!isNullNode(relationsNode)) {
    if (!(0, import_yaml2.isSeq)(relationsNode)) {
      ctx.diag.error("E_BAD_RELATIONS", "relations must be a list", rangeOf(relationsNode, ctx));
    } else {
      for (const item of relationsNode.items) {
        const text = entryText(item);
        if (text === void 0) {
          ctx.diag.error("E_BAD_RELATION", "A relation must be text like `Customer 1 -> * Order : places`", rangeOf(item, ctx));
          continue;
        }
        const r = parseRelation(text);
        if (!r.ok) {
          ctx.diag.error("E_BAD_RELATION", r.message, rangeOf(item, ctx));
          continue;
        }
        relations.push(r.value);
        relRanges.push(rangeOf(item, ctx));
      }
    }
  }
  const declared = new Set(classes.map((c) => c.name));
  relations.forEach((r, i) => {
    for (const name of [r.from, r.to]) {
      if (declared.has(name)) continue;
      ctx.diag.warn("W_IMPLICIT_CLASS", `Class "${name}" is used in a relation but not declared in model; created it`, relRanges[i]);
      declared.add(name);
      classes.push({ name, attributes: [], methods: [] });
    }
  });
  if (classes.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The model has no classes", rangeOf(model, ctx));
    return null;
  }
  return { title: meta.title, classes, relations };
}
var classModule = {
  type: "class",
  buildModel,
  toScene: classModelToScene
};

// ../diagrams/activity/src/theme.ts
var theme2 = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  /** Rounded rectangle for action nodes. */
  action: { fill: "#f3f7fd", stroke: "#91a6c3", strokeWidth: 1.5, radius: 10 },
  actionText: { fontSize: 14, fill: "#26364a", textAnchor: "middle" },
  /** Filled diamond for decision nodes. */
  decision: { fill: "#fff8eb", stroke: "#d4a762", strokeWidth: 1.5 },
  decisionText: { fontSize: 13, fill: "#455268", textAnchor: "middle" },
  /** Filled circle for start nodes. */
  start: { fill: "#536b83" },
  /** Outer ring and inner dot for end nodes. */
  endOuter: { fill: "none", stroke: "#536b83", strokeWidth: 2.5 },
  endInner: { fill: "#536b83" },
  /** Solid thick bar for fork and join nodes. */
  forkJoin: { fill: "#536b83" },
  /** Flow edges (arrows). */
  edge: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" },
  /** Guard label style (italic, grey). */
  guard: { fontSize: 12, fill: "#718096", textAnchor: "middle", fontStyle: "italic" },
  /** Free-text edge label style. */
  edgeLabel: { fontSize: 12, fill: "#475569", textAnchor: "middle" }
};

// ../diagrams/activity/src/toScene.ts
var PAD2 = 16;
var MIN_ACTION_W = 120;
var MIN_ACTION_H = 40;
var START_SIZE = 24;
var END_SIZE = 28;
var FORK_THICKNESS = 10;
var FORK_MIN_W = 100;
var withFont2 = (s, fam) => ({ ...s, fontFamily: fam });
function nodeSizeForLayout(node, m) {
  switch (node.kind) {
    case "start":
      return { width: START_SIZE, height: START_SIZE };
    case "end":
      return { width: END_SIZE, height: END_SIZE };
    case "fork":
    case "join":
      return { width: FORK_MIN_W, height: FORK_THICKNESS };
    case "decision": {
      const { width: tw, height: th } = m.measure(node.label ?? node.id, theme2.decisionText);
      return { width: Math.max(100, tw * 2 + 24), height: Math.max(56, th * 2 + 24) };
    }
    default: {
      const { width: tw, height: th } = m.measure(node.label ?? node.id, theme2.actionText);
      return { width: Math.max(MIN_ACTION_W, tw + PAD2 * 2), height: Math.max(MIN_ACTION_H, th + PAD2) };
    }
  }
}
function edgeIds2(model) {
  const seen = /* @__PURE__ */ new Map();
  return model.edges.map((e) => {
    const base = `${e.from}->${e.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}
function toLayoutGraph2(model, env) {
  const ids = edgeIds2(model);
  return {
    direction: env.direction ?? "TB",
    nodes: model.nodes.map((n) => {
      const { width, height } = nodeSizeForLayout(n, env.measurer);
      return { id: n.id, width, height };
    }),
    edges: model.edges.map((e, i) => {
      const id = `edge:${ids[i]}`;
      const labels = [];
      if (e.guard) {
        const guardText = `[${e.guard}]`;
        const s = env.measurer.measure(guardText, theme2.guard);
        labels.push({ id: `${id}:guard`, text: guardText, width: s.width + 8, height: s.height + 4, placement: "tail" });
      }
      if (e.label) {
        const s = env.measurer.measure(e.label, theme2.edgeLabel);
        labels.push({ id: `${id}:label`, text: e.label, width: s.width + 8, height: s.height + 4, placement: "center" });
      }
      return { id, source: e.from, target: e.to, labels };
    })
  };
}
function nodeGroup(node, b) {
  const id = `activity:${node.id}`;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  switch (node.kind) {
    case "start":
      return {
        kind: "group",
        id,
        sourceId: node.id,
        role: "start",
        label: "Start",
        children: [{
          kind: "rect",
          id: `${id}:circle`,
          sourceId: node.id,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          style: { ...theme2.start, radius: b.height / 2 }
        }]
      };
    case "end":
      return {
        kind: "group",
        id,
        sourceId: node.id,
        role: "end",
        label: "End",
        children: [
          {
            kind: "rect",
            id: `${id}:ring`,
            sourceId: node.id,
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            style: { ...theme2.endOuter, radius: b.height / 2 }
          },
          {
            // Inner dot: inset by 6px on each side
            kind: "rect",
            id: `${id}:dot`,
            sourceId: node.id,
            x: b.x + 6,
            y: b.y + 6,
            width: b.width - 12,
            height: b.height - 12,
            style: { ...theme2.endInner, radius: (b.height - 12) / 2 }
          }
        ]
      };
    case "fork":
    case "join":
      return {
        kind: "group",
        id,
        sourceId: node.id,
        role: node.kind,
        label: node.kind,
        children: [{
          kind: "rect",
          id: `${id}:bar`,
          sourceId: node.id,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          style: theme2.forkJoin
        }]
      };
    case "decision": {
      const label = node.label ?? node.id;
      const fontSize = theme2.decisionText.fontSize ?? 12;
      const points = [
        { x: cx, y: b.y },
        // top vertex
        { x: b.x + b.width, y: cy },
        // right vertex
        { x: cx, y: b.y + b.height },
        // bottom vertex
        { x: b.x, y: cy },
        // left vertex
        { x: cx, y: b.y }
        // close stroke back to top
      ];
      return {
        kind: "group",
        id,
        sourceId: node.id,
        role: "decision",
        label: `Decision: ${label}`,
        children: [
          { kind: "path", id: `${id}:diamond`, sourceId: node.id, points, style: theme2.decision },
          {
            kind: "text",
            id: `${id}:label`,
            sourceId: node.id,
            x: cx,
            y: cy + fontSize * 0.35,
            text: label,
            style: withFont2(theme2.decisionText, theme2.font)
          }
        ]
      };
    }
    default: {
      const label = node.label ?? node.id;
      const fontSize = theme2.actionText.fontSize ?? 13;
      return {
        kind: "group",
        id,
        sourceId: node.id,
        role: "action",
        label,
        children: [
          {
            kind: "rect",
            id: `${id}:box`,
            sourceId: node.id,
            x: b.x,
            y: b.y,
            width: b.width,
            height: b.height,
            style: theme2.action
          },
          {
            kind: "text",
            id: `${id}:label`,
            sourceId: node.id,
            x: cx,
            y: cy + fontSize * 0.35,
            text: label,
            style: withFont2(theme2.actionText, theme2.font)
          }
        ]
      };
    }
  }
}
function edgeGroup2(e, edgeId, layout) {
  const id = `edge:${edgeId}`;
  const routed = layout.edges[id];
  if (!routed) return null;
  const children = [{
    kind: "path",
    id: `${id}:line`,
    sourceId: edgeId,
    points: routed.points,
    markerEnd: "arrow-open",
    style: theme2.edge
  }];
  const guardText = e.guard ? `[${e.guard}]` : void 0;
  for (const [key, text, style] of [
    ["guard", guardText, theme2.guard],
    ["label", e.label, theme2.edgeLabel]
  ]) {
    const box = routed.labels[`${id}:${key}`];
    if (!box || !text) continue;
    children.push({
      kind: "text",
      id: `${id}:${key}`,
      sourceId: edgeId,
      x: box.x + box.width / 2,
      y: box.y + box.height * 0.75,
      text,
      style: withFont2(style, theme2.font)
    });
  }
  return {
    kind: "group",
    id,
    sourceId: edgeId,
    role: "edge",
    label: `${e.from} \u2192 ${e.to}`,
    children
  };
}
function buildActivityScene(model, layout) {
  const ids = edgeIds2(model);
  const edges = model.edges.map((e, i) => edgeGroup2(e, ids[i], layout)).filter((n) => n !== null);
  const nodes = model.nodes.flatMap((n) => {
    const box = layout.nodes[n.id];
    return box ? [nodeGroup(n, box)] : [];
  });
  return {
    version: 1,
    width: layout.width,
    height: layout.height,
    background: theme2.background,
    title: model.title,
    root: [...edges, ...nodes]
  };
}
async function activityModelToScene(model, env) {
  const layout = await env.layout.layout(toLayoutGraph2(model, env));
  return buildActivityScene(model, layout);
}

// ../diagrams/activity/src/grammar.ts
var NODE_KINDS = ["start", "end", "action", "decision", "fork", "join"];
function parseNodeEntry(text) {
  const colonIdx = text.indexOf(":");
  if (colonIdx > 0) {
    const prefix = text.slice(0, colonIdx).trim();
    if (NODE_KINDS.includes(prefix)) {
      const name = text.slice(colonIdx + 1).trim();
      return { kind: prefix, name: name || prefix };
    }
  }
  const bare = text.trim();
  if (NODE_KINDS.includes(bare)) {
    return { kind: bare, name: bare };
  }
  return { kind: "action", name: bare };
}
function parseEdge(text) {
  const arrowIdx = text.indexOf("-->");
  if (arrowIdx < 0) {
    return { ok: false, message: `Missing --> arrow in "${text}". Expected: Source --> [guard] Target [: label]` };
  }
  const rawFrom = text.slice(0, arrowIdx).trim();
  let rest = text.slice(arrowIdx + 3).trim();
  if (!rawFrom) return { ok: false, message: `Missing source node before --> in "${text}"` };
  let guard;
  const guardMatch = /^\[([^\]]*)\]\s*(.*)$/.exec(rest);
  if (guardMatch) {
    guard = guardMatch[1].trim() || void 0;
    rest = guardMatch[2].trim();
  }
  let rawTo = rest;
  let label;
  const labelMatch = /^(.+?)\s*:\s*(.+)$/.exec(rest);
  if (labelMatch) {
    rawTo = labelMatch[1].trim();
    label = labelMatch[2].trim();
  }
  if (!rawTo) return { ok: false, message: `Missing target node after --> in "${text}"` };
  return { ok: true, value: { from: rawFrom, to: rawTo, guard, label } };
}

// ../diagrams/activity/src/build.ts
function buildModel2(loaded) {
  const { model, ctx, meta } = loaded;
  if (!(0, import_yaml2.isMap)(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping with `nodes` and/or `edges` lists", rangeOf(model, ctx));
    return null;
  }
  let nodesNode;
  let edgesNode;
  for (const p of model.items) {
    const key = asString(p.key);
    if (key === "nodes") {
      nodesNode = p.value;
      continue;
    }
    if (key === "edges") {
      edgesNode = p.value;
      continue;
    }
    ctx.diag.warn(
      "W_UNKNOWN_KEY",
      `Unknown key "${key ?? "?"}" in activity model (expected nodes, edges)`,
      rangeOf(p.key, ctx)
    );
  }
  const nodeMap = /* @__PURE__ */ new Map();
  const nodes = [];
  if (!isNullNode(nodesNode)) {
    if (!(0, import_yaml2.isSeq)(nodesNode)) {
      ctx.diag.error("E_BAD_NODES", "`nodes` must be a list", rangeOf(nodesNode, ctx));
      return null;
    }
    for (const item of nodesNode.items) {
      const text = entryText(item);
      if (text === void 0) {
        ctx.diag.error("E_BAD_NODE", "Each node entry must be text, e.g. `action: Receive Order` or `start`", rangeOf(item, ctx));
        continue;
      }
      const { kind, name } = parseNodeEntry(text);
      if (nodeMap.has(name)) {
        ctx.diag.warn("W_DUPLICATE_NODE", `Node "${name}" declared more than once; ignoring duplicate`, rangeOf(item, ctx));
        continue;
      }
      const node = { id: name, kind, label: name };
      nodes.push(node);
      nodeMap.set(name, node);
    }
  }
  const edges = [];
  if (!isNullNode(edgesNode)) {
    if (!(0, import_yaml2.isSeq)(edgesNode)) {
      ctx.diag.error("E_BAD_EDGES", "`edges` must be a list", rangeOf(edgesNode, ctx));
      return null;
    }
    for (const item of edgesNode.items) {
      const text = entryText(item);
      if (text === void 0) {
        ctx.diag.error("E_BAD_EDGE", "Each edge must be text, e.g. `start --> Receive Order`", rangeOf(item, ctx));
        continue;
      }
      const r = parseEdge(text);
      if (!r.ok) {
        ctx.diag.error("E_BAD_EDGE", r.message, rangeOf(item, ctx));
        continue;
      }
      for (const name of [r.value.from, r.value.to]) {
        if (nodeMap.has(name)) continue;
        const kind = name === "start" ? "start" : name === "end" ? "end" : "action";
        ctx.diag.warn(
          "W_IMPLICIT_NODE",
          `Node "${name}" is used in an edge but not declared in nodes; created as ${kind}`,
          rangeOf(item, ctx)
        );
        const node = { id: name, kind, label: name };
        nodes.push(node);
        nodeMap.set(name, node);
      }
      edges.push(r.value);
    }
  }
  if (nodes.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The activity model has no nodes", rangeOf(model, ctx));
    return null;
  }
  return { title: meta.title, nodes, edges };
}
var activityModule = {
  type: "activity",
  buildModel: buildModel2,
  toScene: activityModelToScene
};

// ../layout/src/index.ts
var import_elk_bundled = __toESM(require("elkjs/lib/elk.bundled.js"), 1);
var DIRECTION = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };
var DEFAULTS = {
  /** Sugiyama layered graph algorithm — produces clean top-down hierarchies. */
  "elk.algorithm": "layered",
  /** All edges are routed as orthogonal polylines (right-angle bends only). */
  "elk.edgeRouting": "ORTHOGONAL",
  "elk.padding": "[top=40,left=40,bottom=40,right=40]",
  /** Minimum horizontal/vertical gap between sibling nodes. */
  "elk.spacing.nodeNode": "50",
  /** Minimum gap between nodes in adjacent layers (vertical spacing in TB mode). */
  "elk.layered.spacing.nodeNodeBetweenLayers": "70",
  "elk.spacing.edgeNode": "25",
  // Last segment of a route must exceed the 12 px arrowhead tip, or the marker overhangs a bend.
  "elk.layered.spacing.edgeNodeBetweenLayers": "28",
  "elk.spacing.edgeEdge": "15",
  "elk.spacing.edgeLabel": "4",
  /**
   * Treats the user's declaration order as a tiebreaker when placing nodes.
   * This keeps small edits from reshuffling the entire diagram.
   */
  "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES"
};
var ElkLayoutEngine = class {
  /**
   * @param overrides - Optional ELK property overrides that replace the defaults.
   *   Useful for per-diagram-type spacing tweaks without subclassing.
   */
  constructor(overrides = {}) {
    this.overrides = overrides;
  }
  overrides;
  elk = new import_elk_bundled.default();
  /**
   * Runs ELK layout on the abstract `LayoutGraph` and returns computed
   * node bounding boxes and routed edge polylines.
   *
   * **Process:**
   * 1. Converts `LayoutGraph` to an `ElkNode` tree with merged layout options.
   * 2. Calls `elk.layout()` asynchronously.
   * 3. Extracts node positions (`x`, `y`, `width`, `height`).
   * 4. Extracts edge routes by flattening each section into a `Point[]`
   *    (`startPoint` → `bendPoints` → `endPoint`).
   * 5. Extracts label bounding boxes keyed by label `id`.
   *
   * @param g - The abstract layout graph with pre-measured node sizes.
   * @returns A `LayoutResult` with absolute coordinates for all nodes,
   *   routed paths for all edges, and positioned boxes for all labels.
   */
  async layout(g) {
    const root = {
      id: "root",
      layoutOptions: { ...DEFAULTS, "elk.direction": DIRECTION[g.direction], ...this.overrides },
      children: g.nodes.map((n) => ({ id: n.id, width: n.width, height: n.height })),
      edges: g.edges.map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
        labels: (e.labels ?? []).map((l) => ({
          id: l.id,
          text: l.text,
          width: l.width,
          height: l.height,
          layoutOptions: { "elk.edgeLabels.placement": (l.placement ?? "center").toUpperCase() }
        }))
      }))
    };
    const out = await this.elk.layout(root);
    const result = { width: out.width ?? 0, height: out.height ?? 0, nodes: {}, edges: {} };
    for (const n of out.children ?? [])
      result.nodes[n.id] = { x: n.x ?? 0, y: n.y ?? 0, width: n.width ?? 0, height: n.height ?? 0 };
    for (const e of out.edges ?? []) {
      const s = e.sections?.[0];
      if (!s || !e.id) continue;
      const points = [s.startPoint, ...s.bendPoints ?? [], s.endPoint].map((p) => ({ x: p.x, y: p.y }));
      const labels = {};
      for (const l of e.labels ?? [])
        if (l.id) labels[l.id] = { x: l.x ?? 0, y: l.y ?? 0, width: l.width ?? 0, height: l.height ?? 0 };
      result.edges[e.id] = { points, labels };
    }
    return result;
  }
};

// ../renderer-svg/src/index.ts
var esc2 = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var num = (n) => String(Math.round(n * 100) / 100);
function styleAttrs(s, isText) {
  const a = [];
  if (s.fill !== void 0) a.push(`fill="${esc2(s.fill)}"`);
  else if (!isText) a.push(`fill="none"`);
  if (s.stroke) a.push(`stroke="${esc2(s.stroke)}"`);
  if (s.strokeWidth !== void 0) a.push(`stroke-width="${s.strokeWidth}"`);
  if (s.dash) a.push(`stroke-dasharray="${esc2(s.dash)}"`);
  if (s.fontSize) a.push(`font-size="${s.fontSize}"`);
  if (s.fontFamily) a.push(`font-family="${esc2(s.fontFamily)}"`);
  if (s.fontWeight && s.fontWeight !== "normal") a.push(`font-weight="${s.fontWeight}"`);
  if (s.fontStyle && s.fontStyle !== "normal") a.push(`font-style="${s.fontStyle}"`);
  if (s.textAnchor) a.push(`text-anchor="${s.textAnchor}"`);
  return a.join(" ");
}
var markerId = (k, color) => `m-${k}-${color.replace(/[^a-z0-9]/gi, "")}`;
function markerDef(kind, color, bg) {
  const id = markerId(kind, color);
  const open = `<marker id="${id}" viewBox="0 0 14 12" refX="12" refY="6" markerWidth="14" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto-start-reverse">`;
  const shape = {
    "triangle-hollow": `<path d="M0,0 L12,6 L0,12 Z" fill="${bg}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "diamond-hollow": `<path d="M0,6 L6,0 L12,6 L6,12 Z" fill="${bg}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "diamond-filled": `<path d="M0,6 L6,0 L12,6 L6,12 Z" fill="${color}" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`,
    "arrow-open": `<path d="M1,1 L12,6 L1,11" fill="none" stroke="${color}" stroke-width="1.5" stroke-dasharray="none"/>`
  }[kind];
  return `${open}${shape}</marker>`;
}
function collectMarkers(nodes, out, bg) {
  for (const n of nodes) {
    if (n.kind === "group") collectMarkers(n.children, out, bg);
    else if (n.kind === "path") {
      const color = n.style.stroke ?? "#000";
      for (const k of [n.markerStart, n.markerEnd])
        if (k) out.set(markerId(k, color), markerDef(k, color, bg));
    }
  }
}
function renderNode(n, ind) {
  const src = "sourceId" in n && n.sourceId ? ` data-source-id="${esc2(n.sourceId)}"` : "";
  switch (n.kind) {
    case "group": {
      const role = n.role ? ` data-role="${esc2(n.role)}"` : "";
      const label = n.label ? ` role="group" aria-label="${esc2(n.label)}"` : "";
      return `${ind}<g id="${esc2(n.id)}"${role}${src}${label}>
${n.children.map((c) => renderNode(c, ind + "  ")).join("\n")}
${ind}</g>`;
    }
    case "rect": {
      const r = n.style.radius ? ` rx="${n.style.radius}"` : "";
      return `${ind}<rect x="${num(n.x)}" y="${num(n.y)}" width="${num(n.width)}" height="${num(n.height)}"${r} ${styleAttrs(n.style, false)}${src}/>`;
    }
    case "text":
      return `${ind}<text x="${num(n.x)}" y="${num(n.y)}" ${styleAttrs(n.style, true)}${src}>${esc2(n.text)}</text>`;
    case "path": {
      const d = n.points.map((p, i) => `${i ? "L" : "M"}${num(p.x)},${num(p.y)}`).join(" ");
      const color = n.style.stroke ?? "#000";
      const ms = n.markerStart ? ` marker-start="url(#${markerId(n.markerStart, color)})"` : "";
      const me = n.markerEnd ? ` marker-end="url(#${markerId(n.markerEnd, color)})"` : "";
      return `${ind}<path d="${d}" ${styleAttrs(n.style, false)}${ms}${me}${src}/>`;
    }
  }
}
function renderSvg(scene) {
  const markers = /* @__PURE__ */ new Map();
  collectMarkers(scene.root, markers, scene.background);
  const title = scene.title ? `<title>${esc2(scene.title)}</title>
` : "";
  const defs = markers.size ? `<defs>
${[...markers.values()].join("\n")}
</defs>
` : "";
  const w = num(scene.width), h = num(scene.height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
${title}${defs}<rect width="100%" height="100%" fill="${esc2(scene.background)}"/>
${scene.root.map((n) => renderNode(n, "")).join("\n")}
</svg>
`;
}

// ../engine/src/styles.ts
var STYLE_KEYS = [
  "fill",
  "textFill",
  "stroke",
  "strokeWidth",
  "dash",
  "radius",
  "fontSize",
  "fontFamily",
  "fontWeight",
  "fontStyle",
  "textAnchor"
];
var MARKERS = [
  "triangle-hollow",
  "diamond-hollow",
  "diamond-filled",
  "arrow-open"
];
var STRING_KEYS = ["fill", "textFill", "stroke", "dash", "fontFamily"];
function readStyle(node, loaded, allowMarkers = false) {
  const result = {};
  if (node === void 0) return result;
  if (!(0, import_yaml2.isMap)(node)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "A style rule must be a mapping", rangeOf(node, loaded.ctx));
    return result;
  }
  for (const pair of node.items) {
    const key = asString(pair.key);
    if (!key) {
      loaded.ctx.diag.warn("W_UNKNOWN_STYLE_KEY", "Style property names must be strings", rangeOf(pair.key, loaded.ctx));
      continue;
    }
    if (allowMarkers && (key === "marker" || key === "markerStart" || key === "markerEnd")) {
      const marker = asString(pair.value);
      if (marker === "none") {
        result[key === "markerStart" ? "markerStart" : "markerEnd"] = null;
      } else if (marker && MARKERS.includes(marker)) {
        result[key === "markerStart" ? "markerStart" : "markerEnd"] = marker;
      } else {
        loaded.ctx.diag.warn(
          "W_BAD_STYLE_VALUE",
          `${key} must be one of ${MARKERS.join(", ")}, or "none"`,
          rangeOf(pair.value, loaded.ctx)
        );
      }
      continue;
    }
    if (!STYLE_KEYS.includes(key)) {
      loaded.ctx.diag.warn("W_UNKNOWN_STYLE_KEY", `Unknown style property "${key}"`, rangeOf(pair.key, loaded.ctx));
      continue;
    }
    const value = (0, import_yaml2.isScalar)(pair.value) ? pair.value.value : void 0;
    if (STRING_KEYS.includes(key)) {
      if (typeof value !== "string") {
        loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", `${key} must be a string`, rangeOf(pair.value, loaded.ctx));
        continue;
      }
      result[key] = value;
      continue;
    }
    if (key === "fontWeight") {
      if (value === "normal" || value === "bold") result.fontWeight = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'fontWeight must be "normal" or "bold"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "fontStyle") {
      if (value === "normal" || value === "italic") result.fontStyle = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'fontStyle must be "normal" or "italic"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "textAnchor") {
      if (value === "start" || value === "middle" || value === "end") result.textAnchor = value;
      else loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", 'textAnchor must be "start", "middle", or "end"', rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || key === "fontSize" && value === 0) {
      loaded.ctx.diag.warn("W_BAD_STYLE_VALUE", `${key} must be a ${key === "fontSize" ? "positive" : "non-negative"} number`, rangeOf(pair.value, loaded.ctx));
      continue;
    }
    if (key === "strokeWidth") result.strokeWidth = value;
    else if (key === "radius") result.radius = value;
    else if (key === "fontSize") result.fontSize = value;
  }
  return result;
}
function readRules(node, loaded, allowMarkers = false) {
  const rules = /* @__PURE__ */ new Map();
  if (node === void 0) return rules;
  if (!(0, import_yaml2.isMap)(node)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "A style selector section must be a mapping", rangeOf(node, loaded.ctx));
    return rules;
  }
  for (const pair of node.items) {
    const selector = asString(pair.key);
    if (selector === void 0) {
      loaded.ctx.diag.warn("W_BAD_STYLE_KEY", "Style selectors must be strings", rangeOf(pair.key, loaded.ctx));
      continue;
    }
    rules.set(selector, readStyle(pair.value, loaded, allowMarkers));
  }
  return rules;
}
function styleForNode(style, kind) {
  const keys = kind === "rect" ? ["fill", "stroke", "strokeWidth", "dash", "radius"] : kind === "text" ? ["stroke", "strokeWidth", "dash", "fontSize", "fontFamily", "fontWeight", "fontStyle", "textAnchor"] : ["fill", "stroke", "strokeWidth", "dash"];
  const selected = {};
  if (kind === "text" && style.textFill !== void 0) selected.fill = style.textFill;
  for (const key of keys) {
    if (kind === "text" && key === "fill") continue;
    const value = style[key];
    if (value !== void 0) Object.assign(selected, { [key]: value });
  }
  return selected;
}
function mergeStyle(node, rules) {
  if (node.kind === "group" || rules.length === 0) return node;
  const merged = rules.reduce((style, rule) => ({ ...style, ...styleForNode(rule, node.kind) }), node.style);
  return { ...node, style: merged };
}
function withMarkers(node, rules) {
  if (node.kind !== "path" || rules.length === 0) return node;
  let markerStart = node.markerStart;
  let markerEnd = node.markerEnd;
  for (const rule of rules) {
    if (rule.markerStart !== void 0) markerStart = rule.markerStart ?? void 0;
    if (rule.markerEnd !== void 0) markerEnd = rule.markerEnd ?? void 0;
  }
  return { ...node, markerStart, markerEnd };
}
function applyCascade(node, cascade, rules) {
  if (node.kind === "group") {
    const isEdge = cascade.inEdge || node.role === "edge";
    const inBox = !isEdge && (node.role === "class" || node.role === "action");
    const groupStyles = [...cascade.groupStyles];
    for (const key of [node.role, ...node.styleGroups ?? []]) {
      if (key) {
        const groupRule = rules.groups.get(key);
        if (groupRule) groupStyles.push(groupRule);
      }
    }
    const arrows = isEdge ? [...cascade.arrows, ...!cascade.inEdge ? [rules.arrow] : []] : cascade.arrows;
    const individual = node.sourceId ? isEdge ? rules.edges.get(node.sourceId) : rules.nodes.get(node.sourceId) : void 0;
    if (individual) {
      if (isEdge) arrows.push(individual);
      else groupStyles.push(individual);
    }
    return {
      ...node,
      children: node.children.map((child) => applyCascade(child, { groupStyles, arrows, inEdge: isEdge, inBox }, rules))
    };
  }
  const base = cascade.inBox && node.kind === "rect" ? [rules.box] : [];
  const styled = mergeStyle(node, [...base, ...cascade.groupStyles, ...cascade.inEdge ? cascade.arrows : []]);
  return cascade.inEdge ? withMarkers(styled, cascade.arrows) : styled;
}
function clearStyleGroups(node) {
  if (node.kind !== "group") return node;
  const { styleGroups: _styleGroups, ...group } = node;
  return { ...group, children: node.children.map(clearStyleGroups) };
}
function applyStyles(scene, loaded) {
  if (loaded.style === void 0)
    return { ...scene, root: scene.root.map(clearStyleGroups) };
  if (!(0, import_yaml2.isMap)(loaded.style)) {
    loaded.ctx.diag.warn("W_BAD_STYLE", "`style` must be a mapping", rangeOf(loaded.style, loaded.ctx));
    return { ...scene, root: scene.root.map(clearStyleGroups) };
  }
  const sections = /* @__PURE__ */ new Map();
  for (const pair of loaded.style.items) {
    const key = asString(pair.key);
    if (!key || !["box", "arrow", "groups", "nodes", "edges"].includes(key)) {
      loaded.ctx.diag.warn(
        "W_UNKNOWN_STYLE_KEY",
        `Unknown style section "${key ?? "?"}" (expected box, arrow, groups, nodes, or edges)`,
        rangeOf(pair.key, loaded.ctx)
      );
      continue;
    }
    sections.set(key, pair.value);
  }
  const rules = {
    box: readStyle(sections.get("box"), loaded),
    arrow: readStyle(sections.get("arrow"), loaded, true),
    groups: readRules(sections.get("groups"), loaded),
    nodes: readRules(sections.get("nodes"), loaded),
    edges: readRules(sections.get("edges"), loaded, true)
  };
  const root = scene.root.map((node) => clearStyleGroups(applyCascade(node, { groupStyles: [], arrows: [], inEdge: false, inBox: false }, rules)));
  return { ...scene, root };
}

// ../engine/src/index.ts
var modules = /* @__PURE__ */ new Map([
  [classModule.type, classModule],
  [activityModule.type, activityModule]
]);
function listModuleTypes() {
  return [...modules.keys()];
}
var sharedElk;
async function render(source, opts = {}) {
  const diag = createDiagnostics();
  const loaded = loadInline(source, diag);
  if (!loaded) return { diagnostics: diag.items };
  const mod = modules.get(loaded.meta.type);
  if (!mod) {
    diag.error(
      "E_UNKNOWN_TYPE",
      `Unknown diagram type "${loaded.meta.type}". Available: ${listModuleTypes().join(", ")}`,
      loaded.meta.typeRange
    );
    return { diagnostics: diag.items };
  }
  const model = mod.buildModel(loaded);
  const direction = readLayoutOptions(loaded);
  if (!model || diag.hasErrors()) return { diagnostics: diag.items };
  try {
    const scene = await mod.toScene(model, {
      measurer: opts.measurer ?? new ApproxTextMeasurer(),
      layout: opts.layout ?? (sharedElk ??= new ElkLayoutEngine()),
      direction
    });
    const styledScene = applyStyles(scene, loaded);
    return { svg: renderSvg(styledScene), scene: styledScene, diagnostics: diag.items };
  } catch (e) {
    diag.error("E_LAYOUT_FAILED", e instanceof Error ? e.message : String(e));
    return { diagnostics: diag.items };
  }
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  formatDiagnostic,
  loadInline,
  render,
  renderSvg
});
//# sourceMappingURL=index.cjs.map