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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GenerateService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const render_service_1 = require("../render/render.service");
const prompts_1 = require("./prompts");
const MAX_ATTEMPTS = 3;
let GenerateService = class GenerateService {
    renderer;
    client;
    model;
    constructor(renderer, cfg) {
        this.renderer = renderer;
        this.client = new sdk_1.default({ apiKey: cfg.getOrThrow('ANTHROPIC_API_KEY') });
        this.model = cfg.getOrThrow('ANTHROPIC_MODEL');
    }
    async generate(prompt, type) {
        const messages = [{ role: 'user', content: prompt }];
        let yaml = '';
        let diagnostics = [];
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            const res = await this.client.messages.create({
                model: this.model,
                max_tokens: 2000,
                system: (0, prompts_1.systemPrompt)(type),
                messages,
            });
            yaml = this.extractYaml(res.content.map((b) => (b.type === 'text' ? b.text : '')).join(''));
            ({ diagnostics } = await this.renderer.render(yaml));
            const errors = diagnostics.filter((d) => d.severity === 'error');
            if (errors.length === 0)
                return { yaml, diagnostics, attempts: attempt };
            messages.push({ role: 'assistant', content: yaml }, {
                role: 'user',
                content: `The YAML has errors. Fix them and return only the corrected YAML.\n${JSON.stringify(errors)}`,
            });
        }
        return { yaml, diagnostics, attempts: MAX_ATTEMPTS };
    }
    extractYaml(text) {
        const fenced = text.match(/```(?:ya?ml)?\s*([\s\S]*?)```/);
        return (fenced ? fenced[1] : text).trim();
    }
};
exports.GenerateService = GenerateService;
exports.GenerateService = GenerateService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [render_service_1.RenderService,
        config_1.ConfigService])
], GenerateService);
//# sourceMappingURL=generate.service.js.map