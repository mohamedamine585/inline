"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RenderController = void 0;
const common_1 = require("@nestjs/common");
const render_dto_1 = require("./render.dto");
const render_scene_dto_1 = require("./render-scene.dto");
const render_service_1 = require("./render.service");
let RenderController = class RenderController {
    renderService;
    constructor(renderService) {
        this.renderService = renderService;
    }
    render(dto) {
        return this.renderService.render(dto.source);
    }
    renderScene(dto) {
        return this.renderService.renderScene(dto.scene);
    }
};
exports.RenderController = RenderController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [render_dto_1.RenderDto]),
    __metadata("design:returntype", void 0)
], RenderController.prototype, "render", null);
__decorate([
    (0, common_1.Post)('scene'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [render_scene_dto_1.RenderSceneDto]),
    __metadata("design:returntype", void 0)
], RenderController.prototype, "renderScene", null);
exports.RenderController = RenderController = __decorate([
    (0, common_1.Controller)('render'),
    __metadata("design:paramtypes", [render_service_1.RenderService])
], RenderController);
//# sourceMappingURL=render.controller.js.map