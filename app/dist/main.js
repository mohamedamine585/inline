"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const common_1 = require("@nestjs/common");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api');
    const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
    app.set('trust proxy', trustProxyHops > 0 ? trustProxyHops : false);
    app.useGlobalPipes(new common_1.ValidationPipe({ whitelist: true, transform: true }));
    const webOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:4001')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    app.enableCors({ origin: webOrigins, credentials: true });
    const port = Number(process.env.PORT ?? 3001);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('PORT must be an integer between 1 and 65535.');
    }
    await app.listen(port);
}
void bootstrap();
//# sourceMappingURL=main.js.map