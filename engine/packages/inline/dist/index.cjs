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
  createDiagnostics: () => createDiagnostics,
  formatDiagnostic: () => formatDiagnostic,
  listModuleTypes: () => listModuleTypes,
  loadInline: () => loadInline,
  registerModule: () => registerModule,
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
var sameAxis = (a, b) => (a === "TB" || a === "BT") === (b === "TB" || b === "BT");
var DIRECTIONS = ["TB", "LR", "BT", "RL"];
function readDirection(loaded, node, key) {
  if (!(0, import_yaml.isMap)(node)) return void 0;
  const pair = findPair(node, key);
  if (!pair) return void 0;
  const value = asString(pair.value)?.toUpperCase();
  if (value && DIRECTIONS.includes(value)) return value;
  loaded.ctx.diag.warn(
    "W_BAD_DIRECTION",
    `layout.${key} must be one of ${DIRECTIONS.join(", ")}`,
    rangeOf(pair.value, loaded.ctx)
  );
  return void 0;
}
function readLayoutSettings(loaded, fallback = "TB") {
  const direction = readDirection(loaded, loaded.layout, "direction");
  const requestedParentChild = readDirection(loaded, loaded.layout, "parent-child-layout");
  if (direction && requestedParentChild && !sameAxis(direction, requestedParentChild)) {
    loaded.ctx.diag.warn(
      "W_LAYOUT_CONFLICT",
      `layout.direction (${direction}) and layout.parent-child-layout (${requestedParentChild}) use perpendicular axes; using ${direction} for both. A single layered layout cannot satisfy both.`,
      rangeOf(loaded.layout, loaded.ctx)
    );
    return { direction, parentChildLayout: direction };
  }
  const resolved = direction ?? requestedParentChild ?? fallback;
  return { direction: resolved, parentChildLayout: requestedParentChild ?? resolved };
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
    if (v !== 1 && v !== 2) diag.warn("W_FORMAT_VERSION", `Unsupported format version ${String(v)}; this engine reads versions 1 and 2`, rangeOf(verPair.value, ctx));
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
var isReversedForLayout = (r, direction, parentChild) => (r.kind === "inheritance" || r.kind === "realization") && direction === parentChild;
var labelBox = (text, style, m) => {
  const s = m.measure(text, style);
  return { text, width: s.width + 8, height: s.height + 4 };
};
function toLayoutGraph(model, env) {
  const ids = edgeIds(model);
  const direction = env.direction ?? "TB";
  const parentChild = env.parentChildLayout ?? direction;
  return {
    direction,
    nodes: model.classes.map((c) => {
      const { w, h } = sizeOf(c, env.measurer);
      return { id: c.name, width: w, height: h };
    }),
    edges: model.relations.map((r, i) => {
      const rev = isReversedForLayout(r, direction, parentChild);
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
function edgeGroup(r, relId, layout, reversed) {
  const id = `edge:${relId}`;
  const routed = layout.edges[id];
  if (!routed) return null;
  const v = edgeVisual[r.kind];
  const points = reversed ? [...routed.points].reverse() : routed.points;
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
function buildClassScene(model, layout, direction = "TB", parentChildLayout = direction) {
  const ids = edgeIds(model);
  const edges = model.relations.map((r, i) => edgeGroup(r, ids[i], layout, isReversedForLayout(r, direction, parentChildLayout))).filter((n) => n !== null);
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
  const direction = env.direction ?? "TB";
  const parentChildLayout = env.parentChildLayout ?? direction;
  const layout = await env.layout.layout(toLayoutGraph(model, env));
  return buildClassScene(model, layout, direction, parentChildLayout);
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

// ../layout/src/routing.ts
var CLEARANCE = 6;
var MAX_PASSES = 6;
var OBSTACLE_PENALTY = 1e4;
var EDGE_PENALTY = 200;
var BOUNDS_PENALTY = 5e3;
function overlaps(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
function segmentIntersectsRect(a, b, rect) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const edges = [
    [-dx, a.x - rect.x],
    [dx, rect.x + rect.width - a.x],
    [-dy, a.y - rect.y],
    [dy, rect.y + rect.height - a.y]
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
function polylineIntersectsRect(points, rect) {
  for (let i = 1; i < points.length; i++) {
    if (segmentIntersectsRect(points[i - 1], points[i], rect)) return true;
  }
  return false;
}
function simplifyPoints(points) {
  const out = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - point.x) < 1e-6 && Math.abs(last.y - point.y) < 1e-6) continue;
    out.push(point);
  }
  for (let i = 1; i < out.length - 1; ) {
    const a = out[i - 1];
    const b = out[i];
    const c = out[i + 1];
    const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(cross) < 1e-6) out.splice(i, 1);
    else i++;
  }
  return out;
}
function polylineLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}
function pointAtDistance(points, distance) {
  if (points.length === 0) return { point: { x: 0, y: 0 }, tangent: { x: 1, y: 0 }, segment: 0 };
  if (points.length === 1) return { point: { ...points[0] }, tangent: { x: 1, y: 0 }, segment: 0 };
  let remaining = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const a2 = points[i - 1];
    const b2 = points[i];
    const length2 = Math.hypot(b2.x - a2.x, b2.y - a2.y);
    if (length2 === 0) continue;
    if (remaining <= length2) {
      const t = remaining / length2;
      return {
        point: { x: a2.x + (b2.x - a2.x) * t, y: a2.y + (b2.y - a2.y) * t },
        tangent: { x: (b2.x - a2.x) / length2, y: (b2.y - a2.y) / length2 },
        segment: i - 1
      };
    }
    remaining -= length2;
  }
  const a = points[points.length - 2];
  const b = points[points.length - 1];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return {
    point: { ...b },
    tangent: { x: (b.x - a.x) / length, y: (b.y - a.y) / length },
    segment: points.length - 2
  };
}
function scoreRoute(points, obstacles, avoid, bounds) {
  let score = polylineLength(points);
  for (const obstacle of obstacles) {
    if (polylineIntersectsRect(points, obstacle)) score += OBSTACLE_PENALTY;
  }
  for (const other of avoid) {
    for (let i = 1; i < points.length; i++) {
      for (let j = 1; j < other.length; j++) {
        if (segmentsCross(points[i - 1], points[i], other[j - 1], other[j])) score += EDGE_PENALTY;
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
function segmentsCross(a, b, c, d) {
  const dx1 = b.x - a.x;
  const dy1 = b.y - a.y;
  const dx2 = d.x - c.x;
  const dy2 = d.y - c.y;
  const denominator = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denominator) < 1e-9) return false;
  const ua = ((c.x - a.x) * dy2 - (c.y - a.y) * dx2) / denominator;
  const ub = ((c.x - a.x) * dy1 - (c.y - a.y) * dx1) / denominator;
  return ua > 1e-3 && ua < 0.999 && ub > 1e-3 && ub < 0.999;
}
function detour(points, index, rect, obstacles, avoid, bounds) {
  const p1 = points[index];
  const p2 = points[index + 1];
  const horizontal = Math.abs(p1.y - p2.y) < 1e-6;
  const vertical = Math.abs(p1.x - p2.x) < 1e-6;
  if (!horizontal && !vertical) return null;
  const candidates = [];
  const make = (insert) => {
    const next = [...points.slice(0, index + 1), ...insert, ...points.slice(index + 1)];
    return simplifyPoints(next);
  };
  if (horizontal) {
    const left = Math.min(p1.x, p2.x);
    const right = Math.max(p1.x, p2.x);
    const start = Math.max(left, rect.x);
    const end = Math.min(right, rect.x + rect.width);
    const direction = Math.sign(p2.x - p1.x) || 1;
    const a = Math.max(left, direction > 0 ? start - CLEARANCE : end + CLEARANCE);
    const b = Math.min(right, direction > 0 ? end + CLEARANCE : start - CLEARANCE);
    const sides = [rect.y, rect.y + rect.height];
    for (const side of sides) {
      const y = side < (rect.y + rect.height) / 2 ? side - CLEARANCE : side + CLEARANCE;
      const path = make([
        { x: a, y: p1.y },
        { x: a, y },
        { x: b, y },
        { x: b, y: p2.y }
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
      const x = side < (rect.x + rect.width) / 2 ? side - CLEARANCE : side + CLEARANCE;
      const path = make([
        { x: p1.x, y: a },
        { x, y: a },
        { x, y: b },
        { x: p2.x, y: b }
      ]);
      candidates.push({ points: path, score: scoreRoute(path, obstacles, avoid, bounds) });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.points ?? null;
}
function routeAroundObstacles(points, options) {
  let current = simplifyPoints(points);
  if (current.length < 2) return current;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let changed = false;
    for (const obstacle of options.obstacles) {
      for (let i = 1; i < current.length; i++) {
        if (!segmentIntersectsRect(current[i - 1], current[i], obstacle)) continue;
        const next = detour(current, i - 1, obstacle, options.obstacles, options.avoid ?? [], options.bounds);
        if (!next || next === current) continue;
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
function labelFits(box, obstacles, placed, edges, bounds) {
  if (bounds && (box.x < 0 || box.y < 0 || box.x + box.width > bounds.width || box.y + box.height > bounds.height)) {
    return false;
  }
  for (const obstacle of obstacles) if (overlaps(box, obstacle)) return false;
  for (const other of placed) if (overlaps(box, other)) return false;
  for (const edge of edges) if (polylineIntersectsRect(edge, box)) return false;
  return true;
}
function placeLabelOnPath(points, size, options) {
  const total = polylineLength(points);
  const step = Math.max(6, Math.min(16, total / 32));
  const offsets = [0];
  for (let d = step; d <= total; d += step) offsets.push(d, -d);
  const placed = options.placed ?? [];
  const edges = options.edges ?? [];
  const bounds = options.bounds;
  let fallback;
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
        const box = {
          x: cx - size.width / 2,
          y: cy - size.height / 2,
          width: size.width,
          height: size.height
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
    height: size.height
  };
}

// ../diagrams/usecase/src/theme.ts
var theme3 = {
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  /** Ellipse for use case nodes. */
  usecase: { fill: "#f3f7fd", stroke: "#91a6c3", strokeWidth: 1.5 },
  usecaseText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" },
  /** Stick-figure actor head and limbs. */
  actor: { fill: "none", stroke: "#536b83", strokeWidth: 1.6 },
  actorLine: { fill: "none", stroke: "#536b83", strokeWidth: 1.6 },
  actorText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" },
  /** System boundary rectangle (UML namespace / subject boundary). */
  system: { fill: "none", stroke: "#9aa8b8", strokeWidth: 1.25 },
  systemLabel: { fontSize: 13, fontWeight: "bold", fill: "#475569", textAnchor: "start" },
  /** External third-party component (UML component box, drawn right of the system). */
  component: { fill: "#f8fafc", stroke: "#94a3b8", strokeWidth: 1.5, radius: 6 },
  componentIcon: { fill: "none", stroke: "#64748b", strokeWidth: 1.2 },
  componentText: { fontSize: 13, fill: "#26364a", textAnchor: "middle" },
  componentStereotype: { fontSize: 11, fill: "#64748b", textAnchor: "middle", fontStyle: "italic" },
  /** Solid association line between an actor and a use case. */
  association: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" },
  /** Dashed include/extend dependency line. */
  dependency: { stroke: "#64748b", strokeWidth: 1.6, fill: "none", dash: "6 4" },
  /** Solid generalization line (hollow triangle marker is added by the scene). */
  generalization: { stroke: "#64748b", strokeWidth: 1.6, fill: "none" },
  /** «include» / «extend» stereotype on dependency arrows. */
  stereotype: { fontSize: 12, fill: "#64748b", textAnchor: "middle", fontStyle: "italic" },
  /** Optional association / generalization label. */
  edgeLabel: { fontSize: 12, fill: "#475569", textAnchor: "middle" }
};

// ../diagrams/usecase/src/toScene.ts
var ACTOR_FIGURE_H = 54;
var ACTOR_LABEL_GAP = 8;
var ACTOR_BOTTOM_PAD = 6;
var ACTOR_MIN_W = 64;
var USECASE_MIN_W = 150;
var USECASE_MIN_H = 64;
var SYSTEM_PAD = 30;
var SYSTEM_LABEL_BASELINE = 20;
var SYSTEM_NODE_ID = "@system";
var SYSTEM_PADDING = "[top=44,left=30,bottom=30,right=30]";
var ELK_DIRECTION = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };
var COMPONENT_GAP = 70;
var COMPONENT_STACK_GAP = 26;
var COMPONENT_MIN_W = 150;
var COMPONENT_H = 58;
var CANVAS_MARGIN = 40;
var withFont3 = (s, family) => ({ ...s, fontFamily: family });
var hierarchyReversed = (direction, parentChild) => direction === parentChild;
function nodeKinds(model) {
  const kinds = /* @__PURE__ */ new Map();
  for (const actor of model.actors) kinds.set(actor.id, "actor");
  for (const useCase of model.useCases) kinds.set(useCase.id, "usecase");
  for (const component of model.components) kinds.set(component.id, "component");
  return kinds;
}
function effectiveDirection(relation, kinds, direction, hasSystem) {
  if (!hasSystem) return direction;
  const insideSystem = kinds.get(relation.from) === "usecase" && kinds.get(relation.to) === "usecase";
  return insideSystem ? direction : "LR";
}
function layoutReversed(relation, kinds, direction, parentChild, hasSystem) {
  if (relation.kind === "generalization") {
    return hierarchyReversed(effectiveDirection(relation, kinds, direction, hasSystem), parentChild);
  }
  if (relation.kind === "association") {
    return kinds.get(relation.from) === "usecase" && kinds.get(relation.to) === "actor";
  }
  return false;
}
function useCaseSize(node, m) {
  const text = m.measure(node.id, theme3.usecaseText);
  return {
    width: Math.max(USECASE_MIN_W, text.width * 1.5 + 30),
    height: Math.max(USECASE_MIN_H, text.height * 1.9 + 18)
  };
}
function actorSize(actor, m) {
  const text = m.measure(actor.id, theme3.actorText);
  return {
    width: Math.max(ACTOR_MIN_W, text.width + 20),
    height: ACTOR_FIGURE_H + ACTOR_LABEL_GAP + text.height + ACTOR_BOTTOM_PAD
  };
}
function componentSize(component, m) {
  const name = m.measure(component.id, theme3.componentText);
  const stereotype = m.measure("\xABcomponent\xBB", theme3.componentStereotype);
  return {
    width: Math.max(COMPONENT_MIN_W, name.width + 40, stereotype.width + 40),
    height: COMPONENT_H
  };
}
function relationIds(model) {
  const seen = /* @__PURE__ */ new Map();
  return model.relations.map((r) => {
    const base = `${r.from}->${r.to}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}
var stereotypeText = (kind) => kind === "include" ? "\xABinclude\xBB" : kind === "extend" ? "\xABextend\xBB" : void 0;
var labelBox2 = (text, style, m) => {
  const size = m.measure(text, style);
  return { text, width: size.width + 8, height: size.height + 4 };
};
var touchesComponent = (relation, components) => components.has(relation.from) || components.has(relation.to);
function toLayoutGraph3(model, env) {
  const ids = relationIds(model);
  const direction = env.direction ?? "LR";
  const parentChild = env.parentChildLayout ?? direction;
  const components = new Set(model.components.map((component) => component.id));
  const kinds = nodeKinds(model);
  const hasSystem = Boolean(model.system && model.useCases.length > 0);
  const actorNodes = model.actors.map((actor) => ({
    id: actor.id,
    ...actorSize(actor, env.measurer),
    layoutOptions: { "elk.partition": "0" }
  }));
  const useCaseNodes = model.useCases.map((node) => ({
    id: node.id,
    ...useCaseSize(node, env.measurer)
  }));
  const containerNodes = hasSystem ? [{
    id: SYSTEM_NODE_ID,
    width: 0,
    height: 0,
    children: useCaseNodes,
    layoutOptions: {
      "elk.partition": "1",
      "elk.padding": SYSTEM_PADDING,
      // Outer frame stays horizontal (actors | system); the requested
      // direction arranges the use cases inside the system.
      "elk.direction": ELK_DIRECTION[direction]
    }
  }] : useCaseNodes.map((node) => ({ ...node, layoutOptions: { "elk.partition": "1" } }));
  return {
    // The UML frame is always horizontal: actors left, system middle,
    // third-party components right.
    direction: hasSystem ? "LR" : direction,
    nodes: [...actorNodes, ...containerNodes],
    edges: model.relations.map((relation, index) => {
      const id = `edge:${ids[index]}`;
      const reversed = layoutReversed(relation, kinds, direction, parentChild, hasSystem);
      const label = stereotypeText(relation.kind) ?? relation.label;
      const labels = label ? [{
        id: `${id}:label`,
        ...labelBox2(label, stereotypeText(relation.kind) ? theme3.stereotype : theme3.edgeLabel, env.measurer),
        placement: "center"
      }] : [];
      return {
        id,
        source: reversed ? relation.to : relation.from,
        target: reversed ? relation.from : relation.to,
        labels
      };
    }).filter((edge, index) => !touchesComponent(model.relations[index], components))
  };
}
function actorGroup(actor, box, measurer) {
  const id = `actor:${actor.id}`;
  const labelHeight = measurer.measure(actor.id, theme3.actorText).height;
  const figureHeight = Math.max(
    ACTOR_FIGURE_H,
    box.height - ACTOR_LABEL_GAP - labelHeight - ACTOR_BOTTOM_PAD
  );
  const cx = box.x + box.width / 2;
  const headRadius = Math.min(8, figureHeight * 0.14);
  const hipY = box.y + figureHeight * 0.64;
  const shoulderY = box.y + figureHeight * 0.4;
  const armSpan = Math.max(10, Math.min(24, box.width / 2 - 6));
  const legSpan = Math.max(7, Math.min(13, box.width / 4));
  const labelBaseline = box.y + figureHeight + ACTOR_LABEL_GAP + labelHeight * 0.8;
  return {
    kind: "group",
    id,
    sourceId: actor.id,
    role: "actor",
    label: `Actor: ${actor.id}`,
    children: [
      {
        kind: "rect",
        id: `${id}:head`,
        sourceId: actor.id,
        x: cx - headRadius,
        y: box.y,
        width: headRadius * 2,
        height: headRadius * 2,
        style: { ...theme3.actor, radius: headRadius }
      },
      {
        kind: "path",
        id: `${id}:body`,
        sourceId: actor.id,
        points: [
          { x: cx, y: box.y + headRadius * 2 },
          { x: cx, y: hipY }
        ],
        style: theme3.actorLine
      },
      {
        kind: "path",
        id: `${id}:arms`,
        sourceId: actor.id,
        points: [
          { x: cx - armSpan, y: shoulderY },
          { x: cx + armSpan, y: shoulderY }
        ],
        style: theme3.actorLine
      },
      {
        kind: "path",
        id: `${id}:leg-left`,
        sourceId: actor.id,
        points: [
          { x: cx, y: hipY },
          { x: cx - legSpan, y: box.y + figureHeight }
        ],
        style: theme3.actorLine
      },
      {
        kind: "path",
        id: `${id}:leg-right`,
        sourceId: actor.id,
        points: [
          { x: cx, y: hipY },
          { x: cx + legSpan, y: box.y + figureHeight }
        ],
        style: theme3.actorLine
      },
      {
        kind: "text",
        id: `${id}:label`,
        sourceId: actor.id,
        x: cx,
        y: labelBaseline,
        text: actor.id,
        style: withFont3(theme3.actorText, theme3.font)
      }
    ]
  };
}
function useCaseGroup(node, box) {
  const id = `usecase:${node.id}`;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const fontSize = theme3.usecaseText.fontSize ?? 13;
  return {
    kind: "group",
    id,
    sourceId: node.id,
    role: "usecase",
    label: `Use case: ${node.id}`,
    children: [
      {
        kind: "ellipse",
        id: `${id}:shape`,
        sourceId: node.id,
        cx,
        cy,
        rx: box.width / 2,
        ry: box.height / 2,
        style: theme3.usecase
      },
      {
        kind: "text",
        id: `${id}:label`,
        sourceId: node.id,
        x: cx,
        y: cy + fontSize * 0.35,
        text: node.id,
        style: withFont3(theme3.usecaseText, theme3.font)
      }
    ]
  };
}
function componentGroup(component, box) {
  const id = `component:${component.id}`;
  const cx = box.x + box.width / 2;
  const iconX = box.x + box.width - 34;
  const iconY = box.y + 9;
  return {
    kind: "group",
    id,
    sourceId: component.id,
    role: "component",
    label: `Component: ${component.id}`,
    children: [
      {
        kind: "rect",
        id: `${id}:body`,
        sourceId: component.id,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        style: theme3.component
      },
      {
        kind: "rect",
        id: `${id}:icon`,
        sourceId: component.id,
        x: iconX,
        y: iconY,
        width: 18,
        height: 12,
        style: theme3.componentIcon
      },
      {
        kind: "rect",
        id: `${id}:icon-tab-1`,
        sourceId: component.id,
        x: iconX - 5,
        y: iconY + 2,
        width: 6,
        height: 3,
        style: theme3.componentIcon
      },
      {
        kind: "rect",
        id: `${id}:icon-tab-2`,
        sourceId: component.id,
        x: iconX - 5,
        y: iconY + 7,
        width: 6,
        height: 3,
        style: theme3.componentIcon
      },
      {
        kind: "text",
        id: `${id}:stereotype`,
        sourceId: component.id,
        x: cx,
        y: box.y + 22,
        text: "\xABcomponent\xBB",
        style: withFont3(theme3.componentStereotype, theme3.font)
      },
      {
        kind: "text",
        id: `${id}:label`,
        sourceId: component.id,
        x: cx,
        y: box.y + box.height - 14,
        text: component.id,
        style: withFont3(theme3.componentText, theme3.font)
      }
    ]
  };
}
function systemBoundary(model, layout) {
  if (!model.system || model.useCases.length === 0) return null;
  const container = layout.nodes[SYSTEM_NODE_ID];
  if (container) return container;
  const boxes = model.useCases.map((node) => layout.nodes[node.id]).filter((box) => box !== void 0);
  if (boxes.length === 0) return null;
  const x = Math.min(...boxes.map((box) => box.x)) - SYSTEM_PAD;
  const y = Math.min(...boxes.map((box) => box.y)) - SYSTEM_PAD;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + SYSTEM_PAD;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + SYSTEM_PAD;
  return { x, y, width: right - x, height: bottom - y };
}
function componentBoxes(model, layout, boundary, m) {
  const result = /* @__PURE__ */ new Map();
  if (model.components.length === 0) return result;
  const useCaseRight = Math.max(
    0,
    ...model.useCases.map((node) => {
      const box = layout.nodes[node.id];
      return box ? box.x + box.width : 0;
    })
  );
  const actorRight = Math.max(
    0,
    ...model.actors.map((actor) => {
      const box = layout.nodes[actor.id];
      return box ? box.x + box.width : 0;
    })
  );
  const contentRight = Math.max(useCaseRight, actorRight);
  const anchorRight = boundary ? Math.max(boundary.x + boundary.width, contentRight) : Math.max(contentRight, layout.width - CANVAS_MARGIN);
  const sizes = model.components.map((component) => componentSize(component, m));
  const columnWidth = Math.max(...sizes.map((size) => size.width));
  const totalHeight = sizes.reduce((sum, size) => sum + size.height, 0) + COMPONENT_STACK_GAP * (sizes.length - 1);
  const centerY = boundary ? boundary.y + boundary.height / 2 : layout.height / 2;
  let y = Math.max(CANVAS_MARGIN, centerY - totalHeight / 2);
  const x = anchorRight + COMPONENT_GAP;
  model.components.forEach((component, index) => {
    const size = sizes[index];
    result.set(component.id, { x, y, width: Math.max(columnWidth, size.width), height: size.height });
    y += size.height + COMPONENT_STACK_GAP;
  });
  return result;
}
function systemGroup(model, boundary) {
  if (!model.system || !boundary) return null;
  const id = `system:${model.system}`;
  return {
    kind: "group",
    id,
    sourceId: model.system,
    role: "system",
    label: `System: ${model.system}`,
    children: [
      {
        kind: "rect",
        id: `${id}:boundary`,
        sourceId: model.system,
        x: boundary.x,
        y: boundary.y,
        width: boundary.width,
        height: boundary.height,
        style: theme3.system
      },
      {
        kind: "text",
        id: `${id}:label`,
        sourceId: model.system,
        x: boundary.x + 12,
        y: boundary.y + SYSTEM_LABEL_BASELINE,
        text: model.system,
        style: withFont3(theme3.systemLabel, theme3.font)
      }
    ]
  };
}
var RELATION_VISUAL = {
  association: { style: theme3.association, markerEnd: "arrow-open" },
  include: { style: theme3.dependency, markerEnd: "arrow-open" },
  extend: { style: theme3.dependency, markerEnd: "arrow-open" },
  generalization: { style: theme3.generalization, markerEnd: "triangle-hollow" }
};
var centerOf = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
function routeComponentRelation(relation, boxes, componentNames, boundary) {
  const from = boxes.get(relation.from);
  const to = boxes.get(relation.to);
  if (!from || !to) return [];
  const fromCenter = centerOf(from);
  const toCenter = centerOf(to);
  const fromIsComponent = componentNames.has(relation.from);
  const toIsComponent = componentNames.has(relation.to);
  if (fromIsComponent && toIsComponent) {
    const top = fromCenter.y <= toCenter.y ? from : to;
    const bottom = top === from ? to : from;
    const x = (top.x + top.width / 2 + bottom.x + bottom.width / 2) / 2;
    const points2 = [
      { x, y: top.y + top.height },
      { x, y: bottom.y }
    ];
    return top === from ? points2 : [...points2].reverse();
  }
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
    { x: componentBox.x, y: componentCenter.y }
  ];
  return fromIsComponent ? [...points].reverse() : points;
}
function routeRelation(relation, id, layout, componentMap, componentNames, kinds, boundary, direction, parentChildLayout) {
  if (componentNames.has(relation.from) || componentNames.has(relation.to)) {
    const boxes = new Map(Object.entries(layout.nodes));
    for (const [name, box] of componentMap) boxes.set(name, box);
    const points2 = simplifyPoints(routeComponentRelation(relation, boxes, componentNames, boundary));
    const obstacles = [...boxes].filter(([name]) => name !== relation.from && name !== relation.to && name !== SYSTEM_NODE_ID).map(([, box]) => box);
    return routeAroundObstacles(points2, { obstacles });
  }
  const routed = layout.edges[`edge:${id}`];
  if (!routed) return [];
  const reversed = layoutReversed(relation, kinds, direction, parentChildLayout, boundary !== null);
  const points = reversed ? [...routed.points].reverse() : routed.points;
  if (boundary && kinds.get(relation.from) === "usecase" && kinds.get(relation.to) === "usecase") {
    return points.map((point) => ({ x: point.x + boundary.x, y: point.y + boundary.y }));
  }
  return points;
}
function buildUseCaseScene(model, layout, measurer, direction = "LR", parentChildLayout = direction) {
  const ids = relationIds(model);
  const boundary = systemBoundary(model, layout);
  const components = componentBoxes(model, layout, boundary, measurer);
  const componentNames = new Set(model.components.map((component) => component.id));
  const kinds = nodeKinds(model);
  const nodeBoxes = [
    ...Object.entries(layout.nodes).filter(([id]) => id !== SYSTEM_NODE_ID).map(([, box]) => box),
    ...components.values()
  ];
  const systemLabelBox = model.system && boundary ? (() => {
    const size = measurer.measure(model.system, theme3.systemLabel);
    return {
      x: boundary.x + 8,
      y: boundary.y + SYSTEM_LABEL_BASELINE - size.height,
      width: size.width + 8,
      height: size.height + 6
    };
  })() : null;
  const initial = model.relations.map((relation, index) => ({
    relation,
    id: ids[index],
    points: routeRelation(relation, ids[index], layout, components, componentNames, kinds, boundary, direction, parentChildLayout)
  })).filter((item) => item.points.length >= 2);
  const repaired = initial.map((item) => {
    if (!systemLabelBox || touchesComponent(item.relation, componentNames)) return item;
    return {
      ...item,
      points: routeAroundObstacles(item.points, {
        obstacles: [systemLabelBox],
        avoid: initial.filter((other) => other !== item).map((other) => other.points),
        bounds: { width: layout.width, height: layout.height }
      })
    };
  });
  const canvasWidth = Math.max(layout.width, ...[...components.values()].map((box) => box.x + box.width + CANVAS_MARGIN));
  const canvasHeight = Math.max(layout.height, ...[...components.values()].map((box) => box.y + box.height + CANVAS_MARGIN));
  const placedLabels = [];
  const edges = [];
  for (const item of repaired) {
    const { relation, id, points } = item;
    const visual = RELATION_VISUAL[relation.kind];
    const markerEnd = relation.kind === "association" && relation.directed === false ? void 0 : visual.markerEnd;
    const children = [{
      kind: "path",
      id: `edge:${id}:line`,
      sourceId: id,
      points,
      markerEnd,
      style: visual.style
    }];
    const stereotype = stereotypeText(relation.kind);
    const label = stereotype ?? relation.label;
    const labelStyle = stereotype ? theme3.stereotype : theme3.edgeLabel;
    if (label) {
      const size = measurer.measure(label, labelStyle);
      const labelBox3 = placeLabelOnPath(points, { width: size.width + 6, height: size.height + 4 }, {
        obstacles: [
          ...nodeBoxes,
          ...systemLabelBox ? [systemLabelBox] : []
        ],
        placed: placedLabels,
        edges: repaired.filter((other) => other.id !== id).map((other) => other.points),
        bounds: { width: canvasWidth, height: canvasHeight }
      });
      placedLabels.push(labelBox3);
      children.push({
        kind: "text",
        id: `edge:${id}:label`,
        sourceId: id,
        x: labelBox3.x + labelBox3.width / 2,
        y: labelBox3.y + labelBox3.height * 0.75,
        text: label,
        style: withFont3(labelStyle, theme3.font)
      });
    }
    edges.push({
      kind: "group",
      id: `edge:${id}`,
      sourceId: id,
      role: "edge",
      styleGroups: [relation.kind],
      label: `${relation.from} ${relation.kind} ${relation.to}`,
      children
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
    })
  ];
  const system = systemGroup(model, boundary);
  const componentRight = Math.max(0, ...[...components.values()].map((box) => box.x + box.width));
  const componentBottom = Math.max(0, ...[...components.values()].map((box) => box.y + box.height));
  return {
    version: 1,
    width: Math.max(layout.width, componentRight + CANVAS_MARGIN),
    height: Math.max(layout.height, componentBottom + CANVAS_MARGIN),
    background: theme3.background,
    title: model.title,
    root: [...system ? [system] : [], ...edges, ...nodes]
  };
}
async function useCaseModelToScene(model, env) {
  const direction = env.direction ?? "LR";
  const parentChildLayout = env.parentChildLayout ?? direction;
  const layout = await env.layout.layout(toLayoutGraph3(model, env));
  return buildUseCaseScene(model, layout, env.measurer, direction, parentChildLayout);
}

// ../diagrams/usecase/src/grammar.ts
var ARROWS2 = {
  "-->": { kind: "association" },
  "->": { kind: "association" },
  "<--": { kind: "association", reverse: true },
  "<-": { kind: "association", reverse: true },
  "--": { kind: "association", directed: false },
  "--|>": { kind: "generalization" },
  "<|--": { kind: "generalization", reverse: true },
  "..>": { kind: "dependency" },
  "<..": { kind: "dependency", reverse: true }
};
var ARROW_RE = new RegExp(
  `^\\s*(.+?)\\s*(${Object.keys(ARROWS2).sort((a, b) => b.length - a.length).map((a) => a.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")).join("|")})\\s*(.+?)\\s*$`
);
function normalizeStereotype(label) {
  const word = (label ?? "").replace(/[«»<>"']/g, "").trim().toLowerCase();
  return word === "extend" || word === "extends" ? "extend" : "include";
}
function parseUseCaseRelation(text) {
  const match = ARROW_RE.exec(text);
  if (!match) {
    return {
      ok: false,
      message: `Cannot parse relationship "${text}". Expected: Source <arrow> Target [: include|extend] with arrows -->, --, ..>, or --|>.`
    };
  }
  const [, rawFrom, arrow, rawTargetAndLabel] = match;
  const from = rawFrom.trim();
  let target = rawTargetAndLabel.trim();
  let label;
  const colon = target.indexOf(":");
  if (colon >= 0) {
    label = target.slice(colon + 1).trim() || void 0;
    target = target.slice(0, colon).trim();
  }
  if (!from || !target) {
    return { ok: false, message: `Missing source or target node in relationship "${text}"` };
  }
  const def = ARROWS2[arrow];
  let kind;
  if (def.kind === "dependency") {
    kind = normalizeStereotype(label);
    label = void 0;
  } else {
    kind = def.kind;
  }
  const relation = def.reverse ? { from: target, to: from, kind } : { from, to: target, kind };
  if (label !== void 0) relation.label = label;
  if (def.directed === false) relation.directed = false;
  return { ok: true, value: relation };
}

// ../diagrams/usecase/src/build.ts
function readNames(node, section, ctx) {
  if (isNullNode(node)) return [];
  if (!(0, import_yaml2.isSeq)(node)) {
    ctx.diag.error("E_BAD_LIST", `\`${section}\` must be a list of names`, rangeOf(node, ctx));
    return [];
  }
  const names = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of node.items) {
    const raw = entryText(item);
    const name = raw?.trim();
    if (!name) {
      ctx.diag.error("E_BAD_NAME", `Each ${section} entry must be a non-empty name`, rangeOf(item, ctx));
      continue;
    }
    if (seen.has(name)) {
      ctx.diag.warn("W_DUPLICATE_NODE", `${section} entry "${name}" is declared more than once; ignoring duplicate`, rangeOf(item, ctx));
      continue;
    }
    seen.add(name);
    names.push(name);
  }
  return names;
}
function relationTypeError(kind, from, to) {
  if (kind === "generalization") {
    return from === to ? void 0 : "Generalization must connect two nodes of the same kind (actor, use case, or component)";
  }
  if (kind === "include" || kind === "extend") {
    return from === "usecase" && to === "usecase" ? void 0 : `\xAB${kind}\xBB must connect two use cases`;
  }
  const valid = from === "actor" && to === "usecase" || from === "usecase" && to === "actor" || from === "component" && (to === "usecase" || to === "component") || from === "usecase" && to === "component";
  return valid ? void 0 : "An association must connect an actor to a use case, or a component to a use case or another component";
}
function buildModel3(loaded) {
  const { model, ctx, meta } = loaded;
  if (!(0, import_yaml2.isMap)(model)) {
    ctx.diag.error("E_BAD_MODEL", "`model` must be a mapping with actors, usecases, and optional system/relations", rangeOf(model, ctx));
    return null;
  }
  let systemNode;
  let actorsNode;
  let useCasesNode;
  let componentsNode;
  let relationsNode;
  for (const pair of model.items) {
    const key = asString(pair.key);
    if (key === "system") {
      systemNode = pair.value;
      continue;
    }
    if (key === "actors") {
      actorsNode = pair.value;
      continue;
    }
    if (key === "usecases") {
      useCasesNode = pair.value;
      continue;
    }
    if (key === "components") {
      componentsNode = pair.value;
      continue;
    }
    if (key === "relations") {
      relationsNode = pair.value;
      continue;
    }
    ctx.diag.warn(
      "W_UNKNOWN_KEY",
      `Unknown key "${key ?? "?"}" in use case model (expected system, actors, usecases, components, relations)`,
      rangeOf(pair.key, ctx)
    );
  }
  let system;
  if (!isNullNode(systemNode)) {
    system = asString(systemNode)?.trim();
    if (!system) ctx.diag.error("E_BAD_SYSTEM", "`system` must be a non-empty text label", rangeOf(systemNode, ctx));
  }
  const actorNames = readNames(actorsNode, "actors", ctx);
  const useCaseNames = readNames(useCasesNode, "usecases", ctx);
  const componentNames = readNames(componentsNode, "components", ctx);
  const known = /* @__PURE__ */ new Map();
  for (const name of actorNames) known.set(name, "actor");
  for (const name of useCaseNames) {
    if (known.has(name)) {
      ctx.diag.error("E_DUPLICATE_NODE", `"${name}" is declared more than once (actor, use case, or component)`, rangeOf(useCasesNode, ctx));
      continue;
    }
    known.set(name, "usecase");
  }
  for (const name of componentNames) {
    if (known.has(name)) {
      ctx.diag.error("E_DUPLICATE_NODE", `"${name}" is declared more than once (actor, use case, or component)`, rangeOf(componentsNode, ctx));
      continue;
    }
    known.set(name, "component");
  }
  const actors = actorNames.map((id) => ({ id }));
  const useCases = useCaseNames.filter((name) => known.get(name) === "usecase").map((id) => ({ id }));
  const components = componentNames.filter((name) => known.get(name) === "component").map((id) => ({ id }));
  if (actors.length === 0 && useCases.length === 0 && components.length === 0) {
    ctx.diag.error("E_EMPTY_MODEL", "The use case model has no actors, use cases, or components", rangeOf(model, ctx));
    return null;
  }
  const relations = [];
  if (!isNullNode(relationsNode)) {
    if (!(0, import_yaml2.isSeq)(relationsNode)) {
      ctx.diag.error("E_BAD_RELATIONS", "`relations` must be a list", rangeOf(relationsNode, ctx));
    } else {
      for (const item of relationsNode.items) {
        const text = entryText(item);
        if (text === void 0) {
          ctx.diag.error(
            "E_BAD_RELATION",
            "A relationship must be text like `Customer --> Browse catalog` or `Base ..> Included : include`",
            rangeOf(item, ctx)
          );
          continue;
        }
        const parsed = parseUseCaseRelation(text);
        if (!parsed.ok) {
          ctx.diag.error("E_BAD_RELATION", parsed.message, rangeOf(item, ctx));
          continue;
        }
        const relation = parsed.value;
        let valid = true;
        for (const name of [relation.from, relation.to]) {
          if (known.has(name)) continue;
          ctx.diag.error(
            "E_UNKNOWN_NODE",
            `Relationship references "${name}", which is not declared in actors or usecases`,
            rangeOf(item, ctx)
          );
          valid = false;
        }
        if (!valid) continue;
        const typeError = relationTypeError(
          relation.kind,
          known.get(relation.from),
          known.get(relation.to)
        );
        if (typeError) {
          ctx.diag.error("E_BAD_RELATION_TYPE", typeError, rangeOf(item, ctx));
          continue;
        }
        relations.push(relation);
      }
    }
  }
  return { title: meta.title, system, actors, useCases, components, relations };
}
var useCaseModule = {
  type: "usecase",
  minFormatVersion: 2,
  defaultDirection: "LR",
  buildModel: buildModel3,
  toScene: useCaseModelToScene
};

// ../layout/src/index.ts
var import_elk_bundled = __toESM(require("elkjs/lib/elk.bundled.js"), 1);
var DIRECTION = { TB: "DOWN", LR: "RIGHT", BT: "UP", RL: "LEFT" };
var hasHierarchy = (nodes) => nodes.some((node) => (node.children?.length ?? 0) > 0 || hasHierarchy(node.children ?? []));
var hasPartitions = (nodes) => nodes.some((node) => node.layoutOptions?.["elk.partition"] !== void 0 || hasPartitions(node.children ?? []));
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
  /**
   * Spend extra compute on the ordering phase. `LAYER_SWEEP` plus a high
   * thoroughness is ELK's strongest deterministic crossing minimisation;
   * render time grows, but layouts stay stable and readable.
   */
  "elk.layered.thoroughness": "12",
  "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
  "elk.layered.crossingMinimization.greedySwitch.type": "TWO_SIDED",
  "elk.layered.crossingMinimization.semiInteractive": "false",
  /** Brandes–Köpf produces balanced, symmetric node placement per layer. */
  "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
  "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
  /** Greedy cycle breaking gives deterministic results for cyclic association graphs. */
  "elk.layered.cycleBreaking.strategy": "GREEDY",
  /** Compact the result after ordering to remove unnecessary edge lengths. */
  "elk.layered.compaction.postCompaction.strategy": "EDGE_LENGTH",
  /** Reserve more space around labels so they do not touch routes. */
  "elk.spacing.edgeLabel": "8",
  "elk.layered.spacing.edgeEdgeBetweenLayers": "20",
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
    const hierarchy = hasHierarchy(g.nodes);
    const partitions = hasPartitions(g.nodes);
    const root = {
      id: "root",
      layoutOptions: {
        ...DEFAULTS,
        "elk.direction": DIRECTION[g.direction],
        ...hierarchy ? { "elk.hierarchyHandling": "INCLUDE_CHILDREN" } : {},
        ...partitions ? { "elk.partitioning.activate": "true" } : {},
        ...this.overrides
      },
      children: g.nodes.map(toElkNode),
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
    const collect = (n, offsetX, offsetY) => {
      const x = offsetX + (n.x ?? 0);
      const y = offsetY + (n.y ?? 0);
      result.nodes[n.id] = { x, y, width: n.width ?? 0, height: n.height ?? 0 };
      for (const child of n.children ?? []) collect(child, x, y);
    };
    for (const child of out.children ?? []) collect(child, 0, 0);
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
function toElkNode(n) {
  const children = n.children ?? [];
  return {
    id: n.id,
    ...children.length > 0 ? { children: children.map(toElkNode) } : { width: n.width, height: n.height },
    ...n.layoutOptions ? { layoutOptions: n.layoutOptions } : {}
  };
}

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
    case "ellipse":
      return `${ind}<ellipse cx="${num(n.cx)}" cy="${num(n.cy)}" rx="${num(n.rx)}" ry="${num(n.ry)}" ${styleAttrs(n.style, false)}${src}/>`;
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
  [activityModule.type, activityModule],
  [useCaseModule.type, useCaseModule]
]);
function registerModule(mod) {
  modules.set(mod.type, mod);
}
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
  const formatVersion = loaded.meta.inline ?? 1;
  const minVersion = mod.minFormatVersion ?? 1;
  if (formatVersion < minVersion) {
    diag.error(
      "E_FORMAT_VERSION",
      `Diagram type "${mod.type}" requires \`meta.inline: ${minVersion}\`; this document uses version ${formatVersion}`,
      loaded.meta.typeRange
    );
    return { diagnostics: diag.items };
  }
  const model = mod.buildModel(loaded);
  const settings = readLayoutSettings(loaded, mod.defaultDirection);
  if (!model || diag.hasErrors()) return { diagnostics: diag.items };
  try {
    const scene = await mod.toScene(model, {
      measurer: opts.measurer ?? new ApproxTextMeasurer(),
      layout: opts.layout ?? (sharedElk ??= new ElkLayoutEngine()),
      direction: settings.direction,
      parentChildLayout: settings.parentChildLayout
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
  createDiagnostics,
  formatDiagnostic,
  listModuleTypes,
  loadInline,
  registerModule,
  render,
  renderSvg
});
//# sourceMappingURL=index.cjs.map