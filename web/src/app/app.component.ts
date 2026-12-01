import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';

type DiagramType = 'class' | 'activity';
type PanelTab = 'preview' | 'source';

interface Diagnostic {
  severity: 'error' | 'warning' | 'info';
  message: string;
  code?: string;
  line?: number;
  col?: number;
}

interface RenderResponse {
  svg: string | null;
  diagnostics: Diagnostic[];
}

interface GenerateResponse {
  yaml: string;
  diagnostics: Diagnostic[];
  attempts: number;
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface Example {
  title: string;
  description: string;
  type: DiagramType;
  prompt: string;
}

const API_URL = 'http://localhost:3000';

const EXAMPLES: Example[] = [
  {
    title: 'Order management',
    description: 'Map out a commerce domain',
    type: 'class',
    prompt:
      'Create a class diagram for an online shop with Customer, Order, OrderLine, and Product. Show that customers place orders and that orders contain order lines.',
  },
  {
    title: 'Payment flow',
    description: 'Show a process from start to finish',
    type: 'activity',
    prompt:
      'Create an activity diagram for checkout: validate the cart, check inventory, collect payment, then either confirm the order or show an out-of-stock message.',
  },
  {
    title: 'Team directory',
    description: 'Visualize people and relationships',
    type: 'class',
    prompt:
      'Create a class diagram for a team directory with Employee, Team, Manager, and Project. Show manager inheritance and team membership.',
  },
];

const STARTER_SOURCE = `meta:
  inline: 1
  type: class
  title: Order System

model:
  Customer:
    tags: [entity]
    members:
      - id: UUID
      - name: String
      - placeOrder(): Order
  Order:
    tags: [entity]
    members:
      - id: UUID
      - total: Money
      - cancel(): void
  OrderLine:
    members:
      - quantity: int
  Product:
    members:
      - sku: String
      - price: Money
  relations:
    - Customer 1 -> * Order : places
    - Order 1 *-- 1..* OrderLine
    - OrderLine * -> 1 Product : references

layout:
  direction: LR`;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './app.component.html',
})
export class AppComponent implements OnDestroy {
  private readonly http = inject(HttpClient);

  readonly examples = EXAMPLES;
  readonly messages: ChatMessage[] = [
    {
      role: 'assistant',
      content:
        'I can help you turn an idea into a clear diagram. Describe what you have in mind, or edit the Inline source directly.',
    },
  ];

  prompt = '';
  source = STARTER_SOURCE;
  diagramType: DiagramType = 'class';
  activeTab: PanelTab = 'preview';
  isBusy = false;
  hasRendered = false;
  previewUrl: string | null = null;
  diagnostics: Diagnostic[] = [];
  statusMessage = '';
  copyLabel = 'Copy source';
  showExamples = true;
  panelWidth = 43.5;
  previewZoom = 1;
  panX = 0;
  panY = 0;
  isPanning = false;

  private layoutElement: HTMLElement | null = null;
  private lastPanX = 0;
  private lastPanY = 0;

  get hasErrors(): boolean {
    return this.diagnostics.some((diagnostic) => diagnostic.severity === 'error');
  }

  ngOnDestroy(): void {
    this.revokePreviewUrl();
  }

  selectExample(example: Example): void {
    this.prompt = example.prompt;
    this.diagramType = example.type;
    this.showExamples = false;
  }

  startNew(): void {
    this.prompt = '';
    this.source = STARTER_SOURCE;
    this.diagramType = 'class';
    this.activeTab = 'preview';
    this.hasRendered = false;
    this.diagnostics = [];
    this.statusMessage = '';
    this.showExamples = true;
    this.setPreview(null);
    this.resetPreviewZoom();
    this.messages.splice(1);
  }

  sendPrompt(): void {
    const prompt = this.prompt.trim();
    if (prompt.length < 3 || this.isBusy) return;

    this.messages.push({ role: 'user', content: prompt });
    this.prompt = '';
    this.showExamples = false;
    this.isBusy = true;
    this.statusMessage = '';
    this.messages.push({ role: 'assistant', content: 'Working on your diagram…' });

    this.http
      .post<GenerateResponse>(`${API_URL}/generate`, {
        prompt,
        type: this.diagramType,
      })
      .subscribe({
        next: (result) => {
          this.source = result.yaml;
          this.diagnostics = result.diagnostics ?? [];
          this.activeTab = 'preview';
          this.messages[this.messages.length - 1].content = this.hasErrors
            ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
            : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
          this.renderSource();
        },
        error: (error: unknown) => {
          this.isBusy = false;
          this.messages[this.messages.length - 1].content = this.requestError(
            error,
            'I couldn’t generate the diagram.',
          );
        },
      });
  }

  renderSource(): void {
    this.isBusy = true;
    this.statusMessage = '';
    this.http
      .post<RenderResponse>(`${API_URL}/render`, { source: this.source })
      .subscribe({
        next: (result) => {
          this.hasRendered = true;
          this.diagnostics = result.diagnostics ?? [];
          this.setPreview(result.svg && !this.hasErrors ? result.svg : null);
          this.isBusy = false;
          if (this.hasErrors) this.activeTab = 'source';
          if (!result.svg && !this.hasErrors) {
            this.statusMessage = 'The renderer did not return an SVG preview.';
          }
        },
        error: (error: unknown) => {
          this.isBusy = false;
          this.statusMessage = this.requestError(error, 'Rendering failed.');
        },
      });
  }

  onSourceChange(value: string): void {
    this.source = value;
    this.statusMessage = '';
  }

  onPromptKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendPrompt();
    }
  }

  setTab(tab: PanelTab): void {
    this.activeTab = tab;
    if (tab === 'source') this.showExamples = false;
  }

  async copySource(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.source);
      this.copyLabel = 'Source copied';
      window.setTimeout(() => (this.copyLabel = 'Copy source'), 1800);
    } catch (error: unknown) {
      this.statusMessage = `Could not copy source: ${this.errorMessage(error)}`;
    }
  }

  downloadSource(): void {
    this.downloadFile('diagram.inline.yml', this.source, 'text/yaml;charset=utf-8');
  }

  downloadSvg(): void {
    if (!this.previewUrl) return;
    this.downloadFile('diagram.svg', this.previewUrl, 'image/svg+xml');
  }

  startResize(event: PointerEvent): void {
    if (window.matchMedia('(max-width: 760px)').matches) return;
    event.preventDefault();
    this.layoutElement = (event.currentTarget as HTMLElement).parentElement;
  }

  @HostListener('window:pointermove', ['$event'])
  resizePanel(event: PointerEvent): void {
    if (!this.layoutElement) return;
    const bounds = this.layoutElement.getBoundingClientRect();
    const width = ((bounds.right - event.clientX) / bounds.width) * 100;
    this.panelWidth = Math.min(60, Math.max(34, width));
  }

  @HostListener('window:pointerup')
  stopResize(): void {
    this.layoutElement = null;
    this.isPanning = false;
  }

  resizePanelWithKeyboard(event: KeyboardEvent): void {
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    this.panelWidth = Math.min(60, Math.max(34, this.panelWidth + direction * 2));
  }

  zoomPreviewBy(delta: number): void {
    this.setPreviewZoom(this.previewZoom + delta);
  }

  resetPreviewZoom(): void {
    this.previewZoom = 1;
    this.panX = 0;
    this.panY = 0;
  }

  onPreviewWheel(event: WheelEvent): void {
    event.preventDefault();
    this.setPreviewZoom(this.previewZoom + (event.deltaY < 0 ? 0.1 : -0.1));
  }

  startPreviewPan(event: PointerEvent): void {
    if (this.previewZoom <= 1) return;
    this.isPanning = true;
    this.lastPanX = event.clientX;
    this.lastPanY = event.clientY;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  movePreviewPan(event: PointerEvent): void {
    if (!this.isPanning) return;
    this.panX += event.clientX - this.lastPanX;
    this.panY += event.clientY - this.lastPanY;
    this.lastPanX = event.clientX;
    this.lastPanY = event.clientY;
  }

  onPreviewLoaded(event: Event): void {
    const image = event.currentTarget as HTMLImageElement;
    const canvas = image.parentElement;
    if (!canvas || !image.naturalWidth || !image.naturalHeight) return;

    const availableWidth = Math.max(1, canvas.clientWidth - 32);
    const availableHeight = Math.max(1, canvas.clientHeight - 32);
    const fitScale = Math.min(
      availableWidth / image.naturalWidth,
      availableHeight / image.naturalHeight,
    );
    const readableScale = 15 / (13 * fitScale);
    this.setPreviewZoom(Math.min(2.4, Math.max(1, readableScale)));
  }

  private downloadFile(name: string, content: string, type: string): void {
    const anchor = document.createElement('a');
    const url = content.startsWith('blob:')
      ? content
      : URL.createObjectURL(new Blob([content], { type }));
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    if (url !== content) URL.revokeObjectURL(url);
  }

  private setPreview(svg: string | null): void {
    this.revokePreviewUrl();
    this.previewUrl = svg
      ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      : null;
    this.resetPreviewZoom();
  }

  private setPreviewZoom(zoom: number): void {
    this.previewZoom = Math.min(4, Math.max(0.5, Math.round(zoom * 10) / 10));
    if (this.previewZoom === 1) {
      this.panX = 0;
      this.panY = 0;
    }
  }

  private revokePreviewUrl(): void {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null;
  }

  private requestError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Could not reach the Inline API. Make sure the backend is running at http://localhost:3000.';
    }
    return `${fallback} ${this.errorMessage(error)}`;
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = (error.error as { message?: unknown } | null)?.message;
      if (typeof message === 'string') return message;
      if (Array.isArray(message)) return message.join(', ');
      return error.message;
    }
    return error instanceof Error ? error.message : 'An unexpected error occurred.';
  }
}
