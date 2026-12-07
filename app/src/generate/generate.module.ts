import { Module } from '@nestjs/common';
import { RenderModule } from '../render/render.module';
import { ToolsModule } from '../tools/tools.module';
import { GenerateController } from './generate.controller';
import { GenerateDataService } from './generate-data.service';
import { GenerateService } from './generate.service';

@Module({
  imports: [RenderModule, ToolsModule.forRoot()],
  controllers: [GenerateController],
  providers: [GenerateDataService, GenerateService],
})
export class GenerateModule {}
