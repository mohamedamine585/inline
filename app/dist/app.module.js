"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const mcp_1 = require("@nestjs/mcp");
const render_module_1 = require("./render/render.module");
const generate_module_1 = require("./generate/generate.module");
const health_controller_1 = require("./health/health.controller");
const database_module_1 = require("./database/database.module");
const sessions_module_1 = require("./sessions/sessions.module");
const inline_mcp_module_1 = require("./mcp/inline-mcp.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env', '../.env'] }),
            database_module_1.DatabaseModule,
            sessions_module_1.SessionsModule,
            render_module_1.RenderModule,
            generate_module_1.GenerateModule,
            mcp_1.McpModule.forRoot({
                name: 'inline-diagrams',
                version: '1.0.0',
                instructions: 'Inline authors UML diagrams in YAML (class, activity, use case). ' +
                    'Call inline_syntax_reference before writing a diagram, inline_validate after every edit, ' +
                    'and inline_render when the document is valid. Use inline_example for a starting point.',
            }),
            inline_mcp_module_1.InlineMcpModule,
        ],
        controllers: [health_controller_1.HealthController],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map