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
let RenderService = class RenderService {
    async render(source) {
        try {
            const result = await (0, inline_diagrams_1.render)(source);
            return {
                svg: result.svg ?? null,
                diagnostics: result.diagnostics ?? [],
            };
        }
        catch (e) {
            return {
                svg: null,
                diagnostics: [{ severity: 'error', message: e.message }],
            };
        }
    }
};
exports.RenderService = RenderService;
exports.RenderService = RenderService = __decorate([
    (0, common_1.Injectable)()
], RenderService);
//# sourceMappingURL=render.service.js.map