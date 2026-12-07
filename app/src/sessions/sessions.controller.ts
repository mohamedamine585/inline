import {
  Body,
  Delete,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  CreateMessageDto,
  CreateScriptDto,
  CreateSessionDto,
  UpdateProfileDto,
  UpdateSessionDto,
} from './session.dto';
import { OptionalSessionGuard } from './session.guard';
import { SessionsService } from './sessions.service';
import type { SessionRequest } from './session.types';

@Controller('sessions')
@UseGuards(OptionalSessionGuard)
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Get()
  list(@Req() request: SessionRequest) {
    return this.sessions.list(request);
  }

  @Get('usage')
  usage(@Req() request: SessionRequest) {
    return this.sessions.usage(request);
  }

  @Get('profile')
  profile(@Req() request: SessionRequest) {
    return this.sessions.getProfile(request);
  }

  @Patch('profile')
  updateProfile(@Body() dto: UpdateProfileDto, @Req() request: SessionRequest) {
    return this.sessions.updateProfile(dto.display_name, request);
  }

  @Get('history')
  history(
    @Req() request: SessionRequest,
    @Query('q') query = '',
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1,
    @Query('pageSize', new DefaultValuePipe(10), ParseIntPipe) pageSize = 10,
  ) {
    return this.sessions.search(request, query, page, pageSize);
  }

  @Delete()
  deleteAll(@Req() request: SessionRequest) {
    return this.sessions.deleteAll(request);
  }

  @Post()
  async create(
    @Body() dto: CreateSessionDto,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.sessions.create(dto.title, request);
    response.cookie('inline_session', result.token, this.sessions.sessionCookieOptions());
    return result.session;
  }

  @Get(':sessionId')
  get(@Param('sessionId', new ParseUUIDPipe()) sessionId: string, @Req() request: SessionRequest) {
    return this.sessions.get(sessionId, request);
  }

  @Patch(':sessionId')
  rename(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Body() dto: UpdateSessionDto,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.rename(sessionId, dto.title, request);
  }

  @Delete(':sessionId')
  delete(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.delete(sessionId, request);
  }

  @Post(':sessionId/activate')
  async activate(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.sessions.activate(sessionId, request);
    response.cookie('inline_session', result.token, this.sessions.sessionCookieOptions());
    return result.session;
  }

  @Get(':sessionId/messages')
  messages(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.listMessages(sessionId, request);
  }

  @Post(':sessionId/messages')
  addMessage(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Body() dto: CreateMessageDto,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.addMessage(sessionId, dto.content, request);
  }

  @Get(':sessionId/activity')
  activity(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.listActivity(sessionId, request);
  }

  @Get(':sessionId/scripts')
  scripts(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.listScripts(sessionId, request);
  }

  @Get(':sessionId/token-consumption')
  tokenConsumption(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.listTokenConsumption(sessionId, request);
  }

  @Post(':sessionId/scripts')
  addScript(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Body() dto: CreateScriptDto,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.addScript(
      sessionId,
      dto.type,
      dto.source,
      dto.prompt ?? 'Manual editor save',
      request,
    );
  }

  @Get(':sessionId/scripts/:version')
  script(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Param('version', ParseIntPipe) version: number,
    @Req() request: SessionRequest,
  ) {
    return this.sessions.getScript(sessionId, version, request);
  }
}
