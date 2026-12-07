import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { OptionalSessionGuard } from './session.guard';
import { SessionsDataService } from './sessions-data.service';
import { SessionsService } from './sessions.service';

@Module({
  controllers: [SessionsController],
  providers: [SessionsDataService, OptionalSessionGuard, SessionsService],
  exports: [OptionalSessionGuard, SessionsService],
})
export class SessionsModule {}
