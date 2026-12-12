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
const node_crypto_1 = require("node:crypto");
const generate_data_service_1 = require("./generate-data.service");
const generate_dto_1 = require("./generate.dto");
const generate_service_1 = require("./generate.service");
const session_guard_1 = require("../sessions/session.guard");
const SESSION_TTL_DAYS = 30;
let GenerateController = class GenerateController {
    generateService;
    data;
    constructor(generateService, data) {
        this.generateService = generateService;
        this.data = data;
    }
    async generate(dto, request, response) {
        const ip = request.ip ?? request.socket?.remoteAddress ?? null;
        if (!ip)
            throw new common_1.BadRequestException('The request IP address is unavailable.');
        const userAgentValue = request.headers['user-agent'];
        const userAgent = Array.isArray(userAgentValue)
            ? userAgentValue[0]
            : (userAgentValue ?? null);
        let quotaReserved = false;
        let sessionId = request.sessionId;
        let scriptVersion = null;
        try {
            if (!request.auth) {
                if (!(await this.data.reserveTrialUsage(ip))) {
                    throw new common_1.HttpException('The free trial allows 3 diagrams per IP address.', common_1.HttpStatus.TOO_MANY_REQUESTS);
                }
                quotaReserved = true;
            }
            if (!sessionId) {
                sessionId = (0, node_crypto_1.randomUUID)();
                const token = (0, node_crypto_1.randomBytes)(32).toString('hex');
                const tokenHash = (0, node_crypto_1.createHash)('sha256').update(token).digest('hex');
                const title = dto.prompt.trim().replace(/\s+/g, ' ').slice(0, 120);
                await this.data.createSession({
                    id: sessionId,
                    userId: request.auth?.userId ?? null,
                    tokenHash,
                    title: title || 'New conversation',
                    ipAddress: ip,
                    userAgent,
                    ttlDays: SESSION_TTL_DAYS,
                });
                response.cookie('inline_session', token, {
                    httpOnly: true,
                    secure: process.env.COOKIE_SECURE === 'true' ||
                        (process.env.NODE_ENV === 'production' &&
                            process.env.COOKIE_SECURE !== 'false'),
                    sameSite: 'lax',
                    path: '/',
                    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
                });
            }
            else {
                await this.data.touchSession({
                    id: sessionId,
                    title: dto.prompt.trim().replace(/\s+/g, ' '),
                });
            }
            await this.data.insertMessage({
                id: (0, node_crypto_1.randomUUID)(),
                sessionId,
                role: 'user',
                content: dto.prompt,
            });
            const result = await this.generateService.generate(dto.prompt, dto.type, dto.currentSource, sessionId, dto.currentVersion);
            await this.data.insertTokenConsumption({
                id: (0, node_crypto_1.randomUUID)(),
                sessionId,
                model: result.tokenUsage.model,
                inputTokens: result.tokenUsage.inputTokens,
                outputTokens: result.tokenUsage.outputTokens,
                totalTokens: result.tokenUsage.totalTokens,
            });
            const assistantContent = result.outcome === 'out_of_scope'
                ? result.message
                : result.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
                    ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
                    : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
            await this.data.insertMessage({
                id: (0, node_crypto_1.randomUUID)(),
                sessionId,
                role: 'assistant',
                content: assistantContent,
            });
            if (result.outcome === 'out_of_scope') {
                await this.releaseTrial(ip, quotaReserved);
                quotaReserved = false;
                return { ...result, sessionId, scriptVersion: null };
            }
            scriptVersion = await this.data.saveGeneratedScript({
                id: (0, node_crypto_1.randomUUID)(),
                sessionId,
                userId: request.auth?.userId ?? null,
                type: dto.type,
                prompt: dto.prompt,
                source: result.yaml,
                ipAddress: ip,
                userAgent,
                attempts: result.attempts,
            });
            quotaReserved = false;
            return { ...result, sessionId, scriptVersion };
        }
        catch (error) {
            await this.releaseTrial(ip, quotaReserved);
            throw error;
        }
    }
    async releaseTrial(ip, reserved) {
        if (!reserved || !ip)
            return;
        await this.data.releaseTrialUsage(ip);
    }
};
exports.GenerateController = GenerateController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.UseGuards)(session_guard_1.OptionalSessionGuard),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [generate_dto_1.GenerateDto, Object, Object]),
    __metadata("design:returntype", Promise)
], GenerateController.prototype, "generate", null);
exports.GenerateController = GenerateController = __decorate([
    (0, common_1.Controller)('generate'),
    __metadata("design:paramtypes", [generate_service_1.GenerateService,
        generate_data_service_1.GenerateDataService])
], GenerateController);
//# sourceMappingURL=generate.controller.js.map