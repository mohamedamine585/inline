import type { Response } from 'express';
import { DatabaseService } from '../database/database.service';
import { GenerateDto } from './generate.dto';
import { GenerateService } from './generate.service';
import type { SessionRequest } from '../sessions/session.types';
export declare class GenerateController {
    private readonly generateService;
    private readonly database;
    constructor(generateService: GenerateService, database: DatabaseService);
    generate(dto: GenerateDto, request: SessionRequest, response: Response): Promise<{
        sessionId: string;
        scriptVersion: null;
        outcome: "out_of_scope";
        message: string;
        attempts: number;
        tokenUsage: import("./generate.service").TokenUsage;
    } | {
        sessionId: string;
        scriptVersion: number;
        outcome: "diagram";
        yaml: string;
        diagnostics: import("../render/render.service").RenderDiagnostic[];
        attempts: number;
        tokenUsage: import("./generate.service").TokenUsage;
    }>;
    private releaseTrial;
}
