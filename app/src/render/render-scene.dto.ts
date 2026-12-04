import { IsObject } from 'class-validator';
import type { SceneGraph } from 'inline-diagrams';

export class RenderSceneDto {
  @IsObject()
  scene!: SceneGraph;
}
