"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RenderService = void 0;
const common_1 = require("@nestjs/common");
const inline_diagrams_1 = require("inline-diagrams");
const MAX_SCENE_NODES = 5000;
const MAX_COORDINATE = 1_000_000;
const MARKERS = new Set(['triangle-hollow', 'diamond-hollow', 'diamond-filled', 'arrow-open']);
function objectValue(value, name) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new common_1.BadRequestException(`${name} must be an object`);
    }
    return value;
}
function stringValue(value, name, maxLength = 500) {
    if (typeof value !== 'string' || value.length > maxLength) {
        throw new common_1.BadRequestException(`${name} must be a string no longer than ${maxLength} characters`);
    }
    return value;
}
function optionalString(value, name, maxLength = 500) {
    return value === undefined ? undefined : stringValue(value, name, maxLength);
}
function colorValue(value, name) {
    const color = optionalString(value, name);
    if (color !== undefined &&
        !/^(?:#[\da-f]{3,8}|[a-z]{1,30}|(?:rgb|hsl)a?\([\d.%\s,/-]+\)|none|transparent)$/i.test(color)) {
        throw new common_1.BadRequestException(`${name} must be a plain CSS color`);
    }
    return color;
}
function numberValue(value, name, minimum = -MAX_COORDINATE) {
    if (typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value < minimum ||
        value > MAX_COORDINATE) {
        throw new common_1.BadRequestException(`${name} must be a finite number in range`);
    }
    return value;
}
function optionalNumber(value, name, minimum = 0) {
    return value === undefined ? undefined : numberValue(value, name, minimum);
}
function sceneStyle(value) {
    const style = objectValue(value, 'scene node style');
    const fontWeight = optionalString(style['fontWeight'], 'fontWeight', 20);
    const fontStyle = optionalString(style['fontStyle'], 'fontStyle', 20);
    const textAnchor = optionalString(style['textAnchor'], 'textAnchor', 20);
    if (fontWeight !== undefined && fontWeight !== 'normal' && fontWeight !== 'bold') {
        throw new common_1.BadRequestException('fontWeight must be normal or bold');
    }
    if (fontStyle !== undefined && fontStyle !== 'normal' && fontStyle !== 'italic') {
        throw new common_1.BadRequestException('fontStyle must be normal or italic');
    }
    if (textAnchor !== undefined && !['start', 'middle', 'end'].includes(textAnchor)) {
        throw new common_1.BadRequestException('textAnchor must be start, middle, or end');
    }
    return {
        fill: colorValue(style['fill'], 'fill'),
        stroke: colorValue(style['stroke'], 'stroke'),
        dash: optionalString(style['dash'], 'dash'),
        fontFamily: optionalString(style['fontFamily'], 'fontFamily'),
        strokeWidth: optionalNumber(style['strokeWidth'], 'strokeWidth'),
        radius: optionalNumber(style['radius'], 'radius'),
        fontSize: optionalNumber(style['fontSize'], 'fontSize'),
        fontWeight: fontWeight,
        fontStyle: fontStyle,
        textAnchor: textAnchor,
    };
}
function sceneNode(value, budget, depth = 0) {
    budget.count += 1;
    if (budget.count > MAX_SCENE_NODES || depth > 20) {
        throw new common_1.BadRequestException('Scene graph exceeds supported complexity');
    }
    const node = objectValue(value, 'scene node');
    const id = stringValue(node['id'], 'scene node id', 500);
    const sourceId = optionalString(node['sourceId'], 'scene node sourceId');
    const style = node['kind'] === 'group' ? undefined : sceneStyle(node['style']);
    switch (node['kind']) {
        case 'rect':
            return {
                kind: 'rect',
                id,
                sourceId,
                x: numberValue(node['x'], 'rect x'),
                y: numberValue(node['y'], 'rect y'),
                width: numberValue(node['width'], 'rect width', 0),
                height: numberValue(node['height'], 'rect height', 0),
                style: style,
            };
        case 'text':
            return {
                kind: 'text',
                id,
                sourceId,
                x: numberValue(node['x'], 'text x'),
                y: numberValue(node['y'], 'text y'),
                text: stringValue(node['text'], 'text content', 10000),
                style: style,
            };
        case 'ellipse':
            return {
                kind: 'ellipse',
                id,
                sourceId,
                cx: numberValue(node['cx'], 'ellipse cx'),
                cy: numberValue(node['cy'], 'ellipse cy'),
                rx: numberValue(node['rx'], 'ellipse rx', 0),
                ry: numberValue(node['ry'], 'ellipse ry', 0),
                style: style,
            };
        case 'path': {
            if (!Array.isArray(node['points']) || node['points'].length > MAX_SCENE_NODES) {
                throw new common_1.BadRequestException('Path points must be a bounded array');
            }
            const markerStart = optionalString(node['markerStart'], 'markerStart', 40);
            const markerEnd = optionalString(node['markerEnd'], 'markerEnd', 40);
            for (const marker of [markerStart, markerEnd]) {
                if (marker !== undefined && !MARKERS.has(marker)) {
                    throw new common_1.BadRequestException('Scene contains an unsupported marker');
                }
            }
            return {
                kind: 'path',
                id,
                sourceId,
                points: node['points'].map((point, index) => {
                    const coordinates = objectValue(point, `path point ${index}`);
                    return {
                        x: numberValue(coordinates['x'], 'path point x'),
                        y: numberValue(coordinates['y'], 'path point y'),
                    };
                }),
                markerStart: markerStart,
                markerEnd: markerEnd,
                style: style,
            };
        }
        case 'group': {
            if (!Array.isArray(node['children']) || node['children'].length > MAX_SCENE_NODES) {
                throw new common_1.BadRequestException('Group children must be a bounded array');
            }
            return {
                kind: 'group',
                id,
                sourceId,
                role: optionalString(node['role'], 'group role'),
                label: optionalString(node['label'], 'group label'),
                children: node['children'].map((child) => sceneNode(child, budget, depth + 1)),
            };
        }
        default:
            throw new common_1.BadRequestException('Scene contains an unsupported node kind');
    }
}
function validatedScene(value) {
    const scene = objectValue(value, 'scene');
    if (scene['version'] !== 1)
        throw new common_1.BadRequestException('Unsupported scene graph version');
    if (!Array.isArray(scene['root']) || scene['root'].length > MAX_SCENE_NODES) {
        throw new common_1.BadRequestException('Scene root must be a bounded array');
    }
    const background = colorValue(scene['background'], 'scene background');
    if (!background)
        throw new common_1.BadRequestException('scene background is required');
    const budget = { count: 0 };
    return {
        version: 1,
        width: numberValue(scene['width'], 'scene width', 1),
        height: numberValue(scene['height'], 'scene height', 1),
        background,
        title: optionalString(scene['title'], 'scene title', 1000),
        root: scene['root'].map((node) => sceneNode(node, budget)),
    };
}
let RenderService = class RenderService {
    async render(source) {
        try {
            const result = await (0, inline_diagrams_1.render)(source);
            return {
                svg: result.svg ?? null,
                scene: result.scene ?? null,
                diagnostics: result.diagnostics ?? [],
            };
        }
        catch (e) {
            return {
                svg: null,
                scene: null,
                diagnostics: [{ severity: 'error', message: e.message }],
            };
        }
    }
    renderScene(scene) {
        return { svg: (0, inline_diagrams_1.renderSvg)(validatedScene(scene)) };
    }
};
exports.RenderService = RenderService;
exports.RenderService = RenderService = __decorate([
    (0, common_1.Injectable)()
], RenderService);
//# sourceMappingURL=render.service.js.map