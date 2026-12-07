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
const database_service_1 = require("../database/database.service");
const generate_dto_1 = require("./generate.dto");
const generate_service_1 = require("./generate.service");
const session_guard_1 = require("../sessions/session.guard");
const SESSION_TTL_DAYS = 30;
let GenerateController = class GenerateController {
    generateService;
    database;
    constructor(generateService, database) {
        this.generateService = generateService;
        this.database = database;
    }
    async generate(dto, request, response) {
        const ip = request.ip ?? request.socket?.remoteAddress ?? null;
        if (!ip)
            throw new common_1.BadRequestException('The request IP address is unavailable.');
        const userAgentValue = request.headers['user-agent'];
        const userAgent = Array.isArray(userAgentValue) ? userAgentValue[0] : userAgentValue ?? null;
        let quotaReserved = false;
        let sessionId = request.sessionId;
        let scriptVersion = null;
        try {
            const quota = await this.database.inline.query(`INSERT INTO trial_usage (ip_address, diagrams_used)
         VALUES ($1, 1)
         ON CONFLICT (ip_address) DO UPDATE SET
           diagrams_used = trial_usage.diagrams_used + 1,
           updated_at = now()
         WHERE trial_usage.diagrams_used < 3
         RETURNING diagrams_used`, [ip]);
            if (!quota.rows[0]) {
                throw new common_1.HttpException('The free trial allows 3 diagrams per IP address.', common_1.HttpStatus.TOO_MANY_REQUESTS);
            }
            quotaReserved = true;
            if (!sessionId) {
                sessionId = (0, node_crypto_1.randomUUID)();
                const token = (0, node_crypto_1.randomBytes)(32).toString('hex');
                const tokenHash = (0, node_crypto_1.createHash)('sha256').update(token).digest('hex');
                const title = dto.prompt.trim().replace(/\s+/g, ' ').slice(0, 120);
                await this.database.inline.query(`INSERT INTO inline_sessions
             (id, token_hash, title, ip_address, user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5, now() + ($6 * interval '1 day'))`, [sessionId, tokenHash, title || 'New conversation', ip, userAgent, SESSION_TTL_DAYS]);
                response.cookie('inline_session', token, {
                    httpOnly: true,
                    secure: process.env.COOKIE_SECURE === 'true' ||
                        (process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false'),
                    sameSite: 'lax',
                    path: '/',
                    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
                });
            }
            else {
                await this.database.inline.query(`UPDATE inline_sessions
           SET last_seen_at = now(),
               title = CASE
                 WHEN title = 'New conversation' THEN LEFT($2, 120)
                 ELSE title
               END
           WHERE id = $1`, [sessionId, dto.prompt.trim().replace(/\s+/g, ' ')]);
            }
            await this.database.inline.query(`INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'user', $3)`, [(0, node_crypto_1.randomUUID)(), sessionId, dto.prompt]);
            const result = await this.generateService.generate(dto.prompt, dto.type, dto.currentSource);
            await this.database.inline.query(`INSERT INTO token_consumption
           (id, session_id, model, input_tokens, output_tokens, total_tokens)
         VALUES ($1, $2, $3, $4, $5, $6)`, [
                (0, node_crypto_1.randomUUID)(),
                sessionId,
                result.tokenUsage.model,
                result.tokenUsage.inputTokens,
                result.tokenUsage.outputTokens,
                result.tokenUsage.totalTokens,
            ]);
            const assistantContent = result.outcome === 'out_of_scope'
                ? result.message
                : result.diagnostics.some((diagnostic) => diagnostic.severity === 'error')
                    ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
                    : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
            await this.database.inline.query(`INSERT INTO messages (id, session_id, role, content)
         VALUES ($1, $2, 'assistant', $3)`, [(0, node_crypto_1.randomUUID)(), sessionId, assistantContent]);
            if (result.outcome === 'out_of_scope') {
                await this.releaseTrial(ip, quotaReserved);
                quotaReserved = false;
                return { ...result, sessionId, scriptVersion: null };
            }
            const client = await this.database.inline.connect();
            try {
                await client.query('BEGIN');
                await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [sessionId]);
                const versionResult = await client.query('SELECT COALESCE(MAX(version), 0) + 1 AS next_version FROM scripts WHERE session_id = $1', [sessionId]);
                const version = versionResult.rows[0]?.next_version;
                if (version === undefined)
                    throw new Error('Unable to allocate a script version.');
                scriptVersion = version;
                await client.query(`INSERT INTO scripts (id, session_id, version, diagram_type, prompt, source)
           VALUES ($1, $2, $3, $4, $5, $6)`, [(0, node_crypto_1.randomUUID)(), sessionId, version, dto.type, dto.prompt, result.yaml]);
                await client.query(`INSERT INTO inline_activities
             (id, user_id, session_id, action, ip_address, user_agent, details)
           VALUES ($1, $2, $3, 'diagram_generated', $4, $5, $6)`, [
                    (0, node_crypto_1.randomUUID)(),
                    request.auth?.userId ?? null,
                    sessionId,
                    ip,
                    userAgent,
                    JSON.stringify({ type: dto.type, version, attempts: result.attempts }),
                ]);
                await client.query('COMMIT');
            }
            catch (error) {
                await client.query('ROLLBACK');
                throw error;
            }
            finally {
                client.release();
            }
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
        await this.database.inline.query(`UPDATE trial_usage
       SET diagrams_used = GREATEST(diagrams_used - 1, 0), updated_at = now()
       WHERE ip_address = $1`, [ip]);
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
        database_service_1.DatabaseService])
], GenerateController);
//# sourceMappingURL=generate.controller.js.map