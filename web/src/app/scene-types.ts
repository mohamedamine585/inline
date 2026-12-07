export interface SceneStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dash?: string;
  radius?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textAnchor?: 'start' | 'middle' | 'end';
}

export interface SceneRect {
  kind: 'rect';
  id: string;
  sourceId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style: SceneStyle;
}

export interface SceneEllipse {
  kind: 'ellipse';
  id: string;
  sourceId?: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  style: SceneStyle;
}

export interface SceneText {
  kind: 'text';
  id: string;
  sourceId?: string;
  x: number;
  y: number;
  text: string;
  style: SceneStyle;
}

export interface ScenePath {
  kind: 'path';
  id: string;
  sourceId?: string;
  points: { x: number; y: number }[];
  markerStart?: string;
  markerEnd?: string;
  style: SceneStyle;
}

export interface SceneGroup {
  kind: 'group';
  id: string;
  sourceId?: string;
  role?: string;
  label?: string;
  children: SceneNode[];
}

export type SceneNode = SceneRect | SceneEllipse | SceneText | ScenePath | SceneGroup;

export interface SceneGraph {
  version: 1;
  width: number;
  height: number;
  background: string;
  title?: string;
  root: SceneNode[];
}
