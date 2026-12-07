import {
  BadRequestException,
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { GenerateDataService } from './generate-data.service';
import { GenerateDto } from './generate.dto';
import { GenerateService } from './generate.service';
import { OptionalSessionGuard } from '../sessions/session.guard';
import type { SessionRequest } from '../sessions/session.types';

const SESSION_TTL_DAYS = 30;

@Controller('generate')
export class GenerateController {
  constructor(
    private readonly generateService: GenerateService,
    private readonly data: GenerateDataService,
  ) {}

  @Post()
  @UseGuards(OptionalSessionGuard)
  async generate(
    @Body() dto: GenerateDto,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const ip = request.ip ?? request.socket?.remoteAddress ?? null;
    if (!ip)
      throw new BadRequestException('The request IP address is unavailable.');
    const userAgentValue = request.headers['user-agent'];
    const userAgent = Array.isArray(userAgentValue)
      ? userAgentValue[0]
      : (userAgentValue ?? null);
    let quotaReserved = false;
    let sessionId = request.sessionId;
    let scriptVersion: number | null = null;

    try {
      if (!request.auth) {
        if (!(await this.data.reserveTrialUsage(ip))) {
          throw new HttpException(
            'The free trial allows 3 diagrams per IP address.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        quotaReserved = true;
      }

      if (!sessionId) {
        sessionId = randomUUID();
        const token = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(token).digest('hex');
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
          secure:
            process.env.COOKIE_SECURE === 'true' ||
            (process.env.NODE_ENV === 'production' &&
              process.env.COOKIE_SECURE !== 'false'),
          sameSite: 'lax',
          path: '/',
          maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
        });
      } else {
        await this.data.touchSession({
          id: sessionId,
          title: dto.prompt.trim().replace(/\s+/g, ' '),
        });
      }

      await this.data.insertMessage({
        id: randomUUID(),
        sessionId,
        role: 'user',
        content: dto.prompt,
      });
      const result = await this.generateService.generate(
        dto.prompt,
        dto.type,
        dto.currentSource,
        sessionId,
        dto.currentVersion,
      );
      await this.data.insertTokenConsumption({
        id: randomUUID(),
        sessionId,
        model: result.tokenUsage.model,
        inputTokens: result.tokenUsage.inputTokens,
        outputTokens: result.tokenUsage.outputTokens,
        totalTokens: result.tokenUsage.totalTokens,
      });
      const assistantContent =
        result.outcome === 'out_of_scope'
          ? result.message
          : result.diagnostics.some(
                (diagnostic) => diagnostic.severity === 'error',
              )
            ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
            : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
      await this.data.insertMessage({
        id: randomUUID(),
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
        id: randomUUID(),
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
    } catch (error) {
      await this.releaseTrial(ip, quotaReserved);
      throw error;
    }
  }

  private async releaseTrial(
    ip: string | null,
    reserved: boolean,
  ): Promise<void> {
    if (!reserved || !ip) return;
    await this.data.releaseTrialUsage(ip);
  }
}
