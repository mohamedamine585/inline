import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import {
  DiagramNodeComponent,
  type DiagramDividerView,
  type DiagramDotView,
  type DiagramTextView,
  type DiagramNodeView,
  type NodeLabelEdit,
} from './diagram-node.component';
import type { SceneGraph, SceneEllipse, SceneGroup, SceneNode, ScenePath, SceneText } from './scene-types';

interface Point {
  x: number;
  y: number;
}

interface BoardSegment extends Point {
  length: number;
  angle: number;
  color: string;
  width: number;
  dashed: boolean;
  backgroundImage?: string;
}

interface BoardLabel extends Point {
  text: string;
  color: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  anchorTransform: string;
}

interface BoardArrow extends Point {
  angle: number;
  color: string;
  kind: string;
}

interface BoardEdge {
  id: string;
  points: Point[];
  segments: BoardSegment[];
  labels: BoardLabel[];
  arrows: BoardArrow[];
}

@Component({
  selector: 'app-scene-board',
  standalone: true,
  imports: [DiagramNodeComponent],
  templateUrl: './scene-board.component.html',
  styleUrl: './scene-board.component.css',
})
export class SceneBoardComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input({ required: true }) scene!: SceneGraph;

  @ViewChild('viewport') private viewport?: ElementRef<HTMLDivElement>;

  nodes: DiagramNodeView[] = [];
  edges: BoardEdge[] = [];
  selectedNodeId: string | null = null;
  zoom = 1;
  fitScale = 1;
  isPanning = false;

  private resizeObserver?: ResizeObserver;
  private lastPointer = { x: 0, y: 0 };

  get scale(): number {
    return this.fitScale * this.zoom;
  }

  get frameWidth(): number {
    return this.scene.width * this.scale;
  }

  get frameHeight(): number {
    return this.scene.height * this.scale;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['scene'] || !this.scene) return;
    this.nodes = this.scene.root
      .filter((node): node is SceneGroup => node.kind === 'group' && node.role !== 'edge')
      .map((node) => this.toBoardNode(node))
      .filter((node): node is DiagramNodeView => node !== null);
    this.edges = this.scene.root
      .filter((node): node is SceneGroup => node.kind === 'group' && node.role === 'edge')
      .map((node) => this.toBoardEdge(node));
    this.selectedNodeId = null;
    requestAnimationFrame(() => this.fitBoard(true));
  }

  ngAfterViewInit(): void {
    if (!this.viewport) return;
    this.resizeObserver = new ResizeObserver(() => this.fitBoard(false));
    this.resizeObserver.observe(this.viewport.nativeElement);
    requestAnimationFrame(() => this.fitBoard(true));
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
  }

  editNodeLabel(edit: NodeLabelEdit): void {
    const group = this.findGroup(edit.id);
    if (!group) return;
    const suffix = edit.target === 'title'
      ? group.role === 'class' ? ':name' : ':label'
      : `:${edit.target === 'attribute' ? 'attr' : 'meth'}:${edit.index}`;
    const text = group.children.find(
      (child): child is SceneText => child.kind === 'text' && child.id.endsWith(suffix),
    );
    if (text) text.text = edit.value;
  }

  selectNode(id: string): void {
    this.selectedNodeId = id;
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    const previousScale = this.scale;
    this.zoom = this.clampZoom(this.zoom + (event.deltaY < 0 ? 0.1 : -0.1));
    this.keepViewportCenter(previousScale);
  }

  zoomBy(delta: number): void {
    const previousScale = this.scale;
    this.zoom = this.clampZoom(this.zoom + delta);
    this.keepViewportCenter(previousScale);
  }

  fitBoard(resetZoom: boolean): void {
    const viewport = this.viewport?.nativeElement;
    if (!viewport || !this.scene?.width || !this.scene.height) return;

    const availableWidth = Math.max(1, viewport.clientWidth - 48);
    const availableHeight = Math.max(1, viewport.clientHeight - 48);
    this.fitScale = Math.min(availableWidth / this.scene.width, availableHeight / this.scene.height);
    if (resetZoom) {
      this.zoom = Math.min(2.4, Math.max(1, 15 / (14 * this.fitScale)));
      viewport.scrollLeft = 0;
      viewport.scrollTop = 0;
    }
  }

  startPan(event: PointerEvent): void {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      (target !== this.viewport?.nativeElement && !target.classList.contains('board-background'))
    ) return;
    event.preventDefault();
    this.isPanning = true;
    this.lastPointer = { x: event.clientX, y: event.clientY };
    this.viewport?.nativeElement.setPointerCapture(event.pointerId);
  }

  movePan(event: PointerEvent): void {
    if (!this.isPanning || !this.viewport) return;
    const deltaX = event.clientX - this.lastPointer.x;
    const deltaY = event.clientY - this.lastPointer.y;
    this.viewport.nativeElement.scrollLeft -= deltaX;
    this.viewport.nativeElement.scrollTop -= deltaY;
    this.lastPointer = { x: event.clientX, y: event.clientY };
  }

  endPan(): void {
    this.isPanning = false;
  }

  private keepViewportCenter(previousScale: number): void {
    const viewport = this.viewport?.nativeElement;
    if (!viewport || previousScale <= 0) return;
    const nextScale = this.scale;
    const centerX = viewport.clientWidth / 2;
    const centerY = viewport.clientHeight / 2;
    requestAnimationFrame(() => {
      viewport.scrollLeft = (viewport.scrollLeft + centerX) * (nextScale / previousScale) - centerX;
      viewport.scrollTop = (viewport.scrollTop + centerY) * (nextScale / previousScale) - centerY;
    });
  }

  private clampZoom(value: number): number {
    return Math.min(4, Math.max(0.5, Math.round(value * 10) / 10));
  }

  private toBoardNode(group: SceneGroup): DiagramNodeView | null {
    const rect = group.children.find((child): child is Extract<SceneNode, { kind: 'rect' }> => child.kind === 'rect');
    const ellipse = group.children.find((child): child is SceneEllipse => child.kind === 'ellipse');
    const shape = group.children.find((child): child is ScenePath => child.kind === 'path' && child.id.endsWith(':diamond'));
    const bounds = ellipse
      ? {
          x: ellipse.cx - ellipse.rx,
          y: ellipse.cy - ellipse.ry,
          width: ellipse.rx * 2,
          height: ellipse.ry * 2,
        }
      : group.role === 'actor'
        ? this.childrenBounds(group)
        : rect
          ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
          : shape
            ? this.pathBounds(shape)
            : null;
    if (!bounds) return null;

    const texts = group.children.filter((child): child is SceneText => child.kind === 'text');
    const toTextView = (text: SceneText): DiagramTextView => ({
      text: text.text,
      x: text.x,
      y: text.y,
      fill: text.style.fill ?? '#26364a',
      fontSize: text.style.fontSize ?? 14,
      fontFamily: text.style.fontFamily ?? 'system-ui, -apple-system, "Segoe UI", sans-serif',
      fontWeight: text.style.fontWeight ?? 'normal',
      fontStyle: text.style.fontStyle ?? 'normal',
      textAnchor: text.style.textAnchor ?? 'start',
    });
    const titleNode = group.role === 'class'
      ? texts.find((item) => item.id.endsWith(':name'))
      : texts.find((item) => item.id.endsWith(':label'));
    const title = titleNode ? toTextView(titleNode) : undefined;
    const stereotypeNode = texts.find((item) => item.id.endsWith(':stereo'));
    const stereotype = stereotypeNode ? toTextView(stereotypeNode) : undefined;
    const attributes = texts
      .filter((item) => /:attr:\d+$/.test(item.id))
      .map(toTextView);
    const methods = texts
      .filter((item) => /:meth:\d+$/.test(item.id))
      .map(toTextView);
    const dividers: DiagramDividerView[] = group.children
      .filter((child): child is ScenePath => child.kind === 'path' && child.id.includes(':div:'))
      .flatMap((divider) => {
        const [start, end] = divider.points;
        return start && end ? [{
          x: start.x,
          y: start.y,
          width: end.x - start.x,
          stroke: divider.style.stroke ?? '#dbe3ee',
          strokeWidth: divider.style.strokeWidth ?? 1,
        }] : [];
      });
    const style = ellipse?.style ?? rect?.style ?? shape?.style ?? texts[0]?.style ?? {};
    const dot = group.children.find(
      (child): child is Extract<SceneNode, { kind: 'rect' }> => child.kind === 'rect' && child.id.endsWith(':dot'),
    );
    const endDot: DiagramDotView | undefined = dot ? {
      width: dot.width,
      height: dot.height,
      fill: dot.style.fill ?? '#536b83',
      radius: dot.style.radius ?? 0,
    } : undefined;

    return {
      id: group.id,
      sourceId: group.sourceId ?? group.id,
      role: group.role ?? 'action',
      shape: ellipse ? 'ellipse' : 'rect',
      ...bounds,
      title,
      stereotype,
      attributes,
      methods,
      dividers,
      endDot,
      fill: style.fill ?? 'transparent',
      stroke: style.stroke ?? 'transparent',
      strokeWidth: style.strokeWidth ?? 0,
      radius: style.radius ?? 0,
    };
  }

  private toBoardEdge(group: SceneGroup): BoardEdge {
    const path = group.children.find((child): child is ScenePath => child.kind === 'path');
    const labels = group.children
      .filter((child): child is SceneText => child.kind === 'text')
      .map((child) => ({
        x: child.x,
        y: child.y,
        text: child.text,
        color: child.style.fill ?? '#475569',
        fontSize: child.style.fontSize ?? 12,
        fontFamily: child.style.fontFamily ?? 'system-ui, sans-serif',
        fontWeight: child.style.fontWeight ?? 'normal',
        fontStyle: child.style.fontStyle ?? 'normal',
        anchorTransform: this.textAnchorTransform(child.style.textAnchor),
      }));
    const points = path?.points ?? [];
    const edge: BoardEdge = {
      id: group.id,
      points: points.map((point) => ({ ...point })),
      segments: [],
      labels,
      arrows: [],
    };
    this.updateEdgeGeometry(edge, path);
    return edge;
  }

  private findGroup(id: string): SceneGroup | undefined {
    return this.scene.root.find(
      (node): node is SceneGroup => node.kind === 'group' && node.id === id,
    );
  }

  private updateEdgeGeometry(edge: BoardEdge, path?: ScenePath): void {
    edge.segments = edge.points.slice(1).flatMap((point, index) => {
      const start = edge.points[index]!;
      const dx = point.x - start.x;
      const dy = point.y - start.y;
      const length = Math.hypot(dx, dy);
      return length > 0
        ? [{
            x: start.x,
            y: start.y,
            length,
            angle: Math.atan2(dy, dx) * (180 / Math.PI),
            color: path?.style.stroke ?? '#64748b',
            width: path?.style.strokeWidth ?? 1.5,
            dashed: !!path?.style.dash,
            backgroundImage: path?.style.dash
              ? this.dashBackground(path.style.dash, path.style.stroke ?? '#64748b')
              : undefined,
          }]
        : [];
    });
    const lastSegment = edge.segments[edge.segments.length - 1];
    const firstSegment = edge.segments[0];
    edge.arrows = [];
    if (path?.markerEnd && lastSegment) {
      const end = edge.points[edge.points.length - 1]!;
      edge.arrows.push({
        x: end.x - Math.cos(lastSegment.angle * Math.PI / 180) * 5,
        y: end.y - Math.sin(lastSegment.angle * Math.PI / 180) * 5,
        angle: lastSegment.angle,
        color: lastSegment.color,
        kind: path.markerEnd,
      });
    }
    if (path?.markerStart && firstSegment) {
      const start = edge.points[0]!;
      const angle = firstSegment.angle + 180;
      edge.arrows.push({
        x: start.x - Math.cos(angle * Math.PI / 180) * 5,
        y: start.y - Math.sin(angle * Math.PI / 180) * 5,
        angle,
        color: firstSegment.color,
        kind: path.markerStart,
      });
    }
  }

  private dashBackground(dash: string, color: string): string | undefined {
    const [on, off] = dash.trim().split(/[ ,]+/).map(Number);
    if (!Number.isFinite(on) || !Number.isFinite(off) || on <= 0 || off < 0) return undefined;
    return `repeating-linear-gradient(to right, ${color} 0 ${on}px, transparent ${on}px ${on + off}px)`;
  }

  private textAnchorTransform(anchor?: string): string {
    if (anchor === 'middle') return 'translate(-50%, -80%)';
    if (anchor === 'end') return 'translate(-100%, -80%)';
    return 'translateY(-80%)';
  }

  private childrenBounds(group: SceneGroup): { x: number; y: number; width: number; height: number } | null {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const add = (x1: number, y1: number, x2: number, y2: number): void => {
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x2);
      maxY = Math.max(maxY, y2);
    };

    for (const child of group.children) {
      if (child.kind === 'rect') {
        add(child.x, child.y, child.x + child.width, child.y + child.height);
      } else if (child.kind === 'ellipse') {
        add(child.cx - child.rx, child.cy - child.ry, child.cx + child.rx, child.cy + child.ry);
      } else if (child.kind === 'path') {
        for (const point of child.points) add(point.x, point.y, point.x, point.y);
      } else if (child.kind === 'text') {
        const fontSize = child.style.fontSize ?? 14;
        const width = child.text.length * fontSize * 0.6;
        const anchor = child.style.textAnchor ?? 'start';
        const left = anchor === 'middle' ? child.x - width / 2 : anchor === 'end' ? child.x - width : child.x;
        add(left, child.y - fontSize, left + width, child.y + fontSize * 0.3);
      }
    }
    if (!Number.isFinite(minX)) return null;
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }

  private pathBounds(path: ScenePath): { x: number; y: number; width: number; height: number } {
    const xs = path.points.map((point) => point.x);
    const ys = path.points.map((point) => point.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
}
