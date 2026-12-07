import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface DiagramNodeView {
  id: string;
  sourceId: string;
  role: string;
  shape: 'rect' | 'ellipse';
  x: number;
  y: number;
  width: number;
  height: number;
  title?: DiagramTextView;
  stereotype?: DiagramTextView;
  attributes: DiagramTextView[];
  methods: DiagramTextView[];
  dividers: DiagramDividerView[];
  endDot?: DiagramDotView;
  fill: string;
  stroke: string;
  strokeWidth: number;
  radius: number;
}

export interface DiagramTextView {
  text: string;
  x: number;
  y: number;
  fill: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  textAnchor: string;
}

export interface DiagramDividerView {
  x: number;
  y: number;
  width: number;
  stroke: string;
  strokeWidth: number;
}

export interface DiagramDotView {
  width: number;
  height: number;
  fill: string;
  radius: number;
}

export interface NodeLabelEdit {
  id: string;
  target: 'title' | 'attribute' | 'method';
  index?: number;
  value: string;
}

@Component({
  selector: 'app-diagram-node',
  standalone: true,
  templateUrl: './diagram-node.component.html',
  styleUrl: './diagram-node.component.css',
})
export class DiagramNodeComponent {
  @Input({ required: true }) node!: DiagramNodeView;
  @Input() selected = false;

  @Output() selectedNode = new EventEmitter<string>();
  @Output() labelEdited = new EventEmitter<NodeLabelEdit>();

  editingTarget: NodeLabelEdit['target'] | null = null;
  editingIndex = -1;
  draft = '';

  selectNode(event: MouseEvent): void {
    event.stopPropagation();
    this.selectedNode.emit(this.node.id);
  }

  anchorTransform(anchor: string): string {
    const horizontalOffset = anchor === 'middle' ? '-50%' : anchor === 'end' ? '-100%' : '0';
    return `translate(${horizontalOffset}, -0.8em)`;
  }

  beginEdit(
    event: MouseEvent,
    target: NodeLabelEdit['target'],
    index = -1,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    this.editingTarget = target;
    this.editingIndex = index;
    this.draft =
      target === 'title'
        ? (this.node.title?.text ?? '')
        : target === 'attribute'
          ? (this.node.attributes[index]?.text ?? '')
          : (this.node.methods[index]?.text ?? '');
  }

  updateDraft(event: Event): void {
    this.draft = (event.currentTarget as HTMLInputElement).value;
  }

  finishEdit(): void {
    if (!this.editingTarget) return;
    const value = this.draft.trim();
    if (!value) {
      this.cancelEdit();
      return;
    }

    const edit: NodeLabelEdit = {
      id: this.node.id,
      target: this.editingTarget,
      index: this.editingIndex >= 0 ? this.editingIndex : undefined,
      value,
    };
    if (edit.target === 'title' && this.node.title) this.node.title.text = value;
    else if (edit.target === 'attribute') {
      const attribute = this.node.attributes[edit.index!];
      if (attribute) attribute.text = value;
    } else {
      const method = this.node.methods[edit.index!];
      if (method) method.text = value;
    }

    this.labelEdited.emit(edit);
    this.cancelEdit();
  }

  cancelEdit(): void {
    this.editingTarget = null;
    this.editingIndex = -1;
    this.draft = '';
  }

  onEditKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      event.preventDefault();
      this.finishEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.cancelEdit();
    }
  }
}
