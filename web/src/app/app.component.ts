import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, HostListener, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { SceneBoardComponent } from './scene-board.component';
import type { SceneGraph } from './scene-types';

type DiagramType = 'class' | 'activity';
type PanelTab = 'preview' | 'source';
type WorkspacePage = 'studio' | 'profile' | 'settings';

interface Diagnostic {
  severity: 'error' | 'warning' | 'info';
  message: string;
  code?: string;
  line?: number;
  col?: number;
}

interface RenderResponse {
  svg: string | null;
  scene: SceneGraph | null;
  diagnostics: Diagnostic[];
}

interface SvgResponse {
  svg: string;
}

type GenerateResponse =
  | {
      outcome: 'diagram';
      yaml: string;
      diagnostics: Diagnostic[];
      attempts: number;
      sessionId: string;
      scriptVersion: number;
    }
  | {
      outcome: 'out_of_scope';
      message: string;
      attempts: number;
      sessionId: string;
      scriptVersion: null;
    };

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

const API_URL = '/api';
const AUTH_URL = '/auth';

interface AuthUserResponse {
  user: { id: string; email: string };
}

interface AuthMessageResponse {
  message: string;
}

interface AccountProfile {
  id: string;
  email: string;
  display_name: string;
}

interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  last_seen_at: string;
  message_count: number;
  last_activity: string | null;
  latest_script_version: number | null;
}

interface ConversationHistoryResponse {
  items: ConversationSummary[];
  total: number;
  page: number;
  pageSize: number;
}

interface StoredMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ScriptSummary {
  id: string;
  version: number;
  diagram_type: DiagramType;
  prompt: string;
  created_at: string;
}

interface StoredScript extends ScriptSummary {
  source: string;
}

interface UsageSummary {
  signed_in: boolean;
  email: string | null;
  conversation_count: number;
  diagrams_generated: number;
  input_tokens: string;
  output_tokens: string;
  total_tokens: string;
  guest_diagrams_used: number | null;
  guest_diagram_limit: number | null;
}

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
  imports: [FormsModule, SceneBoardComponent],
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);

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
  previewSvg: string | null = null;
  scene: SceneGraph | null = null;
  diagnostics: Diagnostic[] = [];
  statusMessage = '';
  copyLabel = 'Copy source';
  showExamples = true;
  showAuthDialog = false;
  currentPage: WorkspacePage = 'studio';
  authBusy = false;
  authEmail = '';
  authFeedback = '';
  signedInEmail = '';
  displayName = '';
  isSavingProfile = false;
  conversations: ConversationSummary[] = [];
  scriptVersions: ScriptSummary[] = [];
  selectedScriptVersion: number | null = null;
  currentSessionId = '';
  isSavingScript = false;
  isLoadingUsage = false;
  isLoadingHistory = false;
  isDeletingConversations = false;
  profileUsage: UsageSummary | null = null;
  profileFeedback = '';
  historySearch = '';
  historyItems: ConversationSummary[] = [];
  historyPage = 1;
  readonly historyPageSize = 10;
  historyTotal = 0;
  panelWidth = 43.5;
  readonly mcpOrigin = window.location.origin;
  readonly mcpEndpoint = 'http://localhost:3001/api/mcp';
  readonly mcpConfig = `{\n  "mcpServers": {\n    "inline": {\n      "type": "http",\n      "url": "http://localhost:3001/api/mcp"\n    }\n  }\n}`;
  mcpCopied = false;
  private layoutElement: HTMLElement | null = null;

  ngOnInit(): void {
    this.currentPage = this.pageFromPath(window.location.pathname);
    if (this.currentPage === 'profile') this.loadProfilePageData();

    const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (token) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
      this.verifySignIn(token);
      return;
    }

    this.http.get<AuthUserResponse>(`${AUTH_URL}/me`, { withCredentials: true }).subscribe({
      next: (result) => {
        this.signedInEmail = result.user.email;
        this.loadProfile();
        this.loadConversations(true);
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.loadConversations(true);
          return;
        }
        this.statusMessage = this.requestError(error, 'Could not load your account.');
        this.changeDetector.markForCheck();
      },
    });
  }

  get hasErrors(): boolean {
    return this.diagnostics.some((diagnostic) => diagnostic.severity === 'error');
  }

  selectExample(example: Example): void {
    this.navigateTo('studio');
    this.prompt = example.prompt;
    this.diagramType = example.type;
    this.showExamples = false;
  }

  startNew(): void {
    if (this.isBusy) return;
    this.navigateTo('studio');
    this.http.post<ConversationSummary>(`${API_URL}/sessions`, {}, { withCredentials: true }).subscribe({
      next: (session) => {
        this.currentSessionId = session.id;
        this.resetEditor();
        this.loadConversations();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.statusMessage = this.requestError(error, 'Could not start a new conversation.');
        this.changeDetector.markForCheck();
      },
    });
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
        currentSource: this.source,
        currentVersion: this.selectedScriptVersion ?? undefined,
      }, { withCredentials: true })
      .subscribe({
        next: (result) => {
          this.currentSessionId = result.sessionId;
          this.loadConversations();
          if (result.outcome === 'out_of_scope') {
            this.isBusy = false;
            this.messages[this.messages.length - 1].content = result.message;
            this.changeDetector.markForCheck();
            return;
          }

          this.source = result.yaml;
          this.selectedScriptVersion = result.scriptVersion;
          this.loadScriptVersions(result.sessionId);
          this.diagnostics = result.diagnostics ?? [];
          this.activeTab = 'preview';
          this.messages[this.messages.length - 1].content = this.hasErrors
            ? 'I drafted the diagram, but it still has issues. Check the diagnostics and update the source.'
            : 'Your diagram is ready. You can refine it here or edit the Inline source in the panel.';
          this.changeDetector.markForCheck();
          this.renderSource();
        },
        error: (error: unknown) => {
          this.isBusy = false;
          this.messages[this.messages.length - 1].content = this.requestError(
            error,
            'I couldn’t generate the diagram.',
          );
          this.changeDetector.markForCheck();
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
          this.previewSvg = result.svg && !this.hasErrors ? result.svg : null;
          this.scene = result.scene && !this.hasErrors ? result.scene : null;
          this.isBusy = false;
          if (this.hasErrors) this.activeTab = 'source';
          if (!this.scene && !this.hasErrors) {
            this.statusMessage = 'The renderer did not return a diagram scene.';
          }
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.isBusy = false;
          this.statusMessage = this.requestError(error, 'Rendering failed.');
          this.changeDetector.markForCheck();
        },
      });
  }

  onSourceChange(value: string): void {
    this.source = value;
    this.statusMessage = '';
  }

  selectConversation(conversation: ConversationSummary): void {
    if (this.isBusy || conversation.id === this.currentSessionId) return;
    this.http
      .post<ConversationSummary>(
        `${API_URL}/sessions/${conversation.id}/activate`,
        {},
        { withCredentials: true },
      )
      .subscribe({
        next: () => {
          forkJoin({
            messages: this.http.get<StoredMessage[]>(
              `${API_URL}/sessions/${conversation.id}/messages`,
              { withCredentials: true },
            ),
            scripts: this.http.get<ScriptSummary[]>(
              `${API_URL}/sessions/${conversation.id}/scripts`,
              { withCredentials: true },
            ),
          }).subscribe({
            next: ({ messages, scripts }) => {
              this.currentSessionId = conversation.id;
              this.messages.splice(
                0,
                this.messages.length,
                ...messages.map((message) => ({
                  role: message.role,
                  content: message.content,
                })),
              );
              if (!messages.length) {
                this.messages.push({
                  role: 'assistant',
                  content: 'Describe a system or process to start this conversation.',
                });
              }
              this.scriptVersions = scripts;
              this.selectedScriptVersion = scripts[0]?.version ?? null;
              this.prompt = '';
              this.showExamples = false;
              this.activeTab = 'preview';
              this.diagnostics = [];
              this.scene = null;
              this.previewSvg = null;
              this.hasRendered = false;
              const latest = scripts[0];
              if (latest) this.loadScriptVersion(latest.version);
              else {
                this.source = STARTER_SOURCE;
                this.selectedScriptVersion = null;
              }
              this.changeDetector.markForCheck();
            },
            error: (error: unknown) => {
              this.statusMessage = this.requestError(error, 'Could not load this conversation.');
              this.changeDetector.markForCheck();
            },
          });
        },
        error: (error: unknown) => {
          this.statusMessage = this.requestError(error, 'Could not open this conversation.');
          this.changeDetector.markForCheck();
        },
      });
  }

  saveScriptVersion(): void {
    if (!this.currentSessionId || this.isSavingScript) return;
    this.isSavingScript = true;
    const lastPrompt = [...this.messages].reverse().find((message) => message.role === 'user')?.content;
    this.http
      .post<StoredScript>(
        `${API_URL}/sessions/${this.currentSessionId}/scripts`,
        {
          type: this.diagramType,
          source: this.source,
          prompt: lastPrompt || 'Manual editor save',
        },
        { withCredentials: true },
      )
      .subscribe({
        next: (script) => {
          this.isSavingScript = false;
          this.scriptVersions = [
            {
              id: script.id,
              version: script.version,
              diagram_type: script.diagram_type,
              prompt: script.prompt,
              created_at: script.created_at,
            },
            ...this.scriptVersions,
          ];
          this.selectedScriptVersion = script.version;
          this.loadConversations();
          this.statusMessage = `Saved version ${script.version}.`;
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.isSavingScript = false;
          this.statusMessage = this.requestError(error, 'Could not save this script version.');
          this.changeDetector.markForCheck();
        },
      });
  }

  loadScriptVersion(version: number): void {
    if (!this.currentSessionId) return;
    this.http
      .get<StoredScript>(
        `${API_URL}/sessions/${this.currentSessionId}/scripts/${version}`,
        { withCredentials: true },
      )
      .subscribe({
        next: (script) => {
          this.source = script.source;
          this.diagramType = script.diagram_type;
          this.selectedScriptVersion = script.version;
          this.statusMessage = `Loaded version ${script.version}.`;
          this.renderSource();
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.statusMessage = this.requestError(error, 'Could not load this script version.');
          this.changeDetector.markForCheck();
        },
      });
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

  navigateTo(page: WorkspacePage): void {
    if (this.currentPage === page) return;
    const path = page === 'studio' ? '/' : `/${page}`;
    window.history.pushState({}, '', path);
    this.currentPage = page;
    if (page === 'profile') this.loadProfilePageData();
  }

  @HostListener('window:popstate')
  syncPageFromPath(): void {
    this.currentPage = this.pageFromPath(window.location.pathname);
    if (this.currentPage === 'profile') this.loadProfilePageData();
  }

  openAuthDialog(): void {
    this.authFeedback = '';
    this.showAuthDialog = true;
  }

  closeAuthDialog(): void {
    this.showAuthDialog = false;
  }

  private loadProfilePageData(): void {
    this.profileFeedback = '';
    this.loadUsage();
    this.loadConversationHistory();
    if (this.signedInEmail) this.loadProfile();
  }

  deleteConversation(conversation: ConversationSummary, event: MouseEvent): void {
    event.stopPropagation();
    if (this.isDeletingConversations) return;
    if (!window.confirm(`Delete "${conversation.title}" and its messages and scripts?`)) return;

    this.isDeletingConversations = true;
    const wasCurrent = conversation.id === this.currentSessionId;
    this.http
      .delete<{ deleted: number }>(`${API_URL}/sessions/${conversation.id}`, {
        withCredentials: true,
      })
      .subscribe({
        next: () => {
          this.isDeletingConversations = false;
          if (wasCurrent) {
            this.currentSessionId = '';
            this.resetEditor();
          }
          this.statusMessage = `Deleted "${conversation.title}".`;
          this.loadConversations(wasCurrent);
          this.loadConversationHistory();
          if (this.currentPage === 'profile') this.loadUsage();
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.isDeletingConversations = false;
          this.statusMessage = this.requestError(error, 'Could not delete this conversation.');
          this.changeDetector.markForCheck();
        },
      });
  }

  deleteAllConversations(): void {
    if (this.isDeletingConversations || this.conversations.length === 0) return;
    if (!window.confirm('Delete all conversations, messages, and saved scripts? This cannot be undone.')) {
      return;
    }

    this.isDeletingConversations = true;
    this.http.delete<{ deleted: number }>(`${API_URL}/sessions`, { withCredentials: true }).subscribe({
      next: (result) => {
        this.isDeletingConversations = false;
        this.currentSessionId = '';
        this.conversations = [];
        this.resetEditor();
        this.statusMessage = `Deleted ${result.deleted} conversation${result.deleted === 1 ? '' : 's'}.`;
        this.loadUsage();
        this.loadConversationHistory();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.isDeletingConversations = false;
        this.profileFeedback = this.requestError(error, 'Could not delete conversations.');
        this.changeDetector.markForCheck();
      },
    });
  }

  formatUsage(value: string | number): string {
    return Number(value).toLocaleString();
  }

  saveProfile(): void {
    const displayName = this.displayName.trim();
    if (!displayName || this.isSavingProfile) return;
    this.isSavingProfile = true;
    this.profileFeedback = '';
    this.http
      .patch<AccountProfile>(
        `${API_URL}/sessions/profile`,
        { display_name: displayName },
        { withCredentials: true },
      )
      .subscribe({
        next: (profile) => {
          this.displayName = profile.display_name;
          this.isSavingProfile = false;
          this.profileFeedback = 'Username updated.';
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.isSavingProfile = false;
          this.profileFeedback = this.requestError(error, 'Could not update your username.');
          this.changeDetector.markForCheck();
        },
      });
  }

  get historyRangeEnd(): number {
    return Math.min(this.historyPage * this.historyPageSize, this.historyTotal);
  }

  searchConversationHistory(): void {
    this.historyPage = 1;
    this.loadConversationHistory();
  }

  changeHistoryPage(offset: number): void {
    const pageCount = Math.max(1, Math.ceil(this.historyTotal / this.historyPageSize));
    const nextPage = this.historyPage + offset;
    if (nextPage < 1 || nextPage > pageCount) return;
    this.historyPage = nextPage;
    this.loadConversationHistory();
  }

  requestSignInLink(): void {
    const email = this.authEmail.trim();
    if (!email || this.authBusy) return;
    this.authBusy = true;
    this.authFeedback = '';
    this.http
      .post<AuthMessageResponse>(
        `${AUTH_URL}/request-link`,
        { email },
        { withCredentials: true },
      )
      .subscribe({
        next: (result) => {
          this.authBusy = false;
          this.authFeedback = result.message;
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.authBusy = false;
          this.authFeedback = this.requestError(error, 'Could not send the sign-in link.');
          this.changeDetector.markForCheck();
        },
      });
  }

  signOut(): void {
    this.http.post(`${AUTH_URL}/logout`, {}, { withCredentials: true }).subscribe({
      next: () => {
        this.signedInEmail = '';
        this.displayName = '';
        this.showAuthDialog = false;
        this.currentSessionId = '';
        this.conversations = [];
        this.resetEditor();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.statusMessage = this.requestError(error, 'Could not sign out.');
        this.changeDetector.markForCheck();
      },
    });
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

  async copyMcpConfig(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.mcpConfig);
      this.mcpCopied = true;
      window.setTimeout(() => (this.mcpCopied = false), 1800);
    } catch (error: unknown) {
      this.statusMessage = `Could not copy MCP config: ${this.errorMessage(error)}`;
    }
  }

  downloadSource(): void {
    this.downloadFile('diagram.inline.yml', this.source, 'text/yaml;charset=utf-8');
  }

  downloadSvg(): void {
    if (!this.scene) return;
    this.http
      .post<SvgResponse>(`${API_URL}/render/scene`, { scene: this.scene })
      .subscribe({
        next: (result) => this.downloadFile('diagram.svg', result.svg, 'image/svg+xml'),
        error: (error: unknown) => {
          this.statusMessage = this.requestError(error, 'Could not export the board.');
        },
      });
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
  }

  resizePanelWithKeyboard(event: KeyboardEvent): void {
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    this.panelWidth = Math.min(60, Math.max(34, this.panelWidth + direction * 2));
  }

  private downloadFile(name: string, content: string, type: string): void {
    const anchor = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], { type }));
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private pageFromPath(path: string): WorkspacePage {
    if (path === '/profile') return 'profile';
    if (path === '/settings') return 'settings';
    return 'studio';
  }

  private verifySignIn(token: string): void {
    this.http
      .post<AuthUserResponse>(`${AUTH_URL}/verify`, { token }, { withCredentials: true })
      .subscribe({
        next: (result) => {
          this.signedInEmail = result.user.email;
          this.loadProfile();
          this.authFeedback = 'Email verified. You are signed in.';
          this.showAuthDialog = true;
          this.loadConversations(true);
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.authFeedback = this.requestError(error, 'This sign-in link is invalid or expired.');
          this.showAuthDialog = true;
          this.changeDetector.markForCheck();
        },
      });
  }

  private loadConversations(restoreLatest = false): void {
    this.http.get<ConversationSummary[]>(`${API_URL}/sessions`, { withCredentials: true }).subscribe({
      next: (conversations) => {
        this.conversations = conversations;
        if (restoreLatest && !this.currentSessionId && conversations[0]) {
          this.selectConversation(conversations[0]);
        }
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
          this.statusMessage = this.requestError(error, 'Could not load conversations.');
          this.changeDetector.markForCheck();
        }
      },
    });
  }

  private loadScriptVersions(sessionId: string): void {
    this.http
      .get<ScriptSummary[]>(`${API_URL}/sessions/${sessionId}/scripts`, {
        withCredentials: true,
      })
      .subscribe({
        next: (scripts) => {
          if (sessionId === this.currentSessionId) this.scriptVersions = scripts;
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.statusMessage = this.requestError(error, 'Could not load saved script versions.');
          this.changeDetector.markForCheck();
        },
      });
  }

  private loadUsage(): void {
    this.isLoadingUsage = true;
    this.http.get<UsageSummary>(`${API_URL}/sessions/usage`, { withCredentials: true }).subscribe({
      next: (usage) => {
        this.profileUsage = usage;
        this.isLoadingUsage = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.isLoadingUsage = false;
        this.profileFeedback = this.requestError(error, 'Could not load usage.');
        this.changeDetector.markForCheck();
      },
    });
  }

  private loadProfile(): void {
    this.http.get<AccountProfile>(`${API_URL}/sessions/profile`, { withCredentials: true }).subscribe({
      next: (profile) => {
        this.displayName = profile.display_name;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.profileFeedback = this.requestError(error, 'Could not load your profile.');
        this.changeDetector.markForCheck();
      },
    });
  }

  private loadConversationHistory(): void {
    this.isLoadingHistory = true;
    const params = new URLSearchParams({
      q: this.historySearch.trim(),
      page: String(this.historyPage),
      pageSize: String(this.historyPageSize),
    });
    this.http
      .get<ConversationHistoryResponse>(`${API_URL}/sessions/history?${params}`, {
        withCredentials: true,
      })
      .subscribe({
        next: (result) => {
          const lastPage = Math.max(1, Math.ceil(result.total / this.historyPageSize));
          if (this.historyPage > lastPage) {
            this.historyPage = lastPage;
            this.loadConversationHistory();
            return;
          }
          this.historyItems = result.items;
          this.historyTotal = result.total;
          this.historyPage = result.page;
          this.isLoadingHistory = false;
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.isLoadingHistory = false;
          this.profileFeedback = this.requestError(error, 'Could not load conversation history.');
          this.changeDetector.markForCheck();
        },
      });
  }

  private resetEditor(): void {
    this.prompt = '';
    this.source = STARTER_SOURCE;
    this.diagramType = 'class';
    this.activeTab = 'preview';
    this.hasRendered = false;
    this.diagnostics = [];
    this.statusMessage = '';
    this.showExamples = true;
    this.previewSvg = null;
    this.scene = null;
    this.scriptVersions = [];
    this.selectedScriptVersion = null;
    this.messages.splice(
      0,
      this.messages.length,
      {
        role: 'assistant',
        content:
          'I can help you turn an idea into a clear diagram. Describe what you have in mind, or edit the Inline source directly.',
      },
    );
  }

  private requestError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Could not reach the Inline API. Make sure the backend is running at http://localhost:3001.';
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
