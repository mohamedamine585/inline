import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { OptionalSessionGuard } from './session.guard';
import { SessionsService } from './sessions.service';

@Module({
  controllers: [SessionsController],
  providers: [OptionalSessionGuard, SessionsService],
  exports: [OptionalSessionGuard, SessionsService],
})
export class SessionsModule {}
