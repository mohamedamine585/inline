import { Body, Controller, Post } from '@nestjs/common';
import { RenderDto } from './render.dto';
import { RenderSceneDto } from './render-scene.dto';
import { RenderService } from './render.service';

@Controller('render')
export class RenderController {
  constructor(private readonly renderService: RenderService) {}

  @Post()
  render(@Body() dto: RenderDto) {
    return this.renderService.render(dto.source);
  }

  @Post('scene')
  renderScene(@Body() dto: RenderSceneDto) {
    return this.renderService.renderScene(dto.scene);
  }
}