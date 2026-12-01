import { Module } from '@nestjs/common';
import { RenderModule } from '../render/render.module';
import { GenerateController } from './generate.controller';
import { GenerateService } from './generate.service';

@Module({
  imports: [RenderModule],
  controllers: [GenerateController],
  providers: [GenerateService],
})
export class GenerateModule {}