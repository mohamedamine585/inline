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
exports.GenerateController = void 0;
const common_1 = require("@nestjs/common");
const generate_dto_1 = require("./generate.dto");
const generate_service_1 = require("./generate.service");
let GenerateController = class GenerateController {
    generateService;
    constructor(generateService) {
        this.generateService = generateService;
    }
    generate(dto) {
        return this.generateService.generate(dto.prompt, dto.type, dto.currentSource);
    }
};
exports.GenerateController = GenerateController;
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [generate_dto_1.GenerateDto]),
    __metadata("design:returntype", void 0)
], GenerateController.prototype, "generate", null);
exports.GenerateController = GenerateController = __decorate([
    (0, common_1.Controller)('generate'),
    __metadata("design:paramtypes", [generate_service_1.GenerateService])
], GenerateController);
//# sourceMappingURL=generate.controller.js.map