import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, HostListener, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { environment } from '../../../environments/environments';
import { SaveService, SaveSlot } from '../../core/services/save.service';
import { SessionService } from '../../core/services/session.service';
import { FloatingDragDirective } from '../../shared/floating-drag.directive';

interface Game {
  id: number;
  title: string;
  console: string;
  image: string;
  fileUrl?: string;
  accessLevel: number;
  planId?: number;
}

// ─── Netplay (mesmo servidor e versão do app) ───
const NETPLAY_URL = 'https://archv-netplay-new.onrender.com';
const EJS_NETPLAY_VERSION = '4.3.0-pre';
const CONTROLS_GUIDE_KEY = 'archv.skip-controls-guide';

// ─── Conversão do estado do emulador (Uint8Array <-> base64) ───

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(
      null,
      Array.from(bytes.subarray(i, i + chunk))
    );
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

@Component({
  selector: 'app-rooms',
  standalone: true,
  imports: [TranslatePipe, CommonModule, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent, FloatingDragDirective],
  templateUrl: './rooms.component.html',
  styleUrls: ['./rooms.component.scss']
})
export class RoomsComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  private saveService = inject(SaveService);
  private sessionService = inject(SessionService);
  private sanitizer = inject(DomSanitizer);

  game: Game | null = null;
  isLoading = true;
  errorMessage = '';
  accessDenied = false;
  canRetry = false;
  imgFailed = false;
  private gameId: number | null = null;

  isLoggedIn = false;
  isAdmin = false;
  userName = '';
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  feedbackMessage = '';
  feedbackType: 'success' | 'error' = 'success';
  private feedbackTimer: any;
  isDownloading = false;

  // Emulador
  showEmulator = false;
  emulatorReady = false;
  private ejsScript?: HTMLScriptElement;
  private startTimer: any;

  // Netplay (modo online)
  netplayMode = false;
  netplayHtml: SafeHtml | null = null;

  // Save
  readonly slots = [1, 2, 3];
  showSavePanel = false;
  saveSlots: SaveSlot[] = [];
  saveMessage = '';
  isSaving = false;

  // Sessão
  currentSessionId: number | null = null;

  ngOnInit(): void {
    this.checkAuth();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) {
      this.gameId = id;
      this.loadGame(id);
    } else {
      this.errorMessage = 'ID do jogo não encontrado.';
      this.isLoading = false;
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearTimeout(this.feedbackTimer);
    // se sair da página com o emulador aberto, encerra a sessão e limpa o script
    this.endSession();
    this.teardownEmulator();
  }

  private checkAuth(): void {
    const token = localStorage.getItem('@archv:token');
    this.isLoggedIn = !!token;
    try {
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.userName = user?.name?.trim() || 'USER';
      this.isAdmin = user?.role === 'admin';
    } catch {
      this.userName = 'USER';
    }
  }

  logout(): void {
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    this.isLoggedIn = false;
    this.isAdmin = false;
    this.userName = '';
    this.menuOpen = false;
    this.router.navigate(['/home']);
  }

  // ── Menu do usuário ──
  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  toggleMenu(e: Event): void {
    e.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  go(path: string): void {
    this.menuOpen = false;
    this.navigate(path);
  }

  @HostListener('document:click')
  closeMenu(): void {
    this.menuOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.menuOpen = false;
    if (this.showSavePanel) this.closeSavePanel();
  }

  navigate(path: string): void {
    this.router.navigate([path]);
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }

  // ── Easter egg: 3 cliques rápidos no ícone Home ──
  onHomeIconClick(): void {
    this.eggClickCount++;
    clearTimeout(this.eggClickTimer);
    if (this.eggClickCount >= 3) {
      this.eggClickCount = 0;
      this.triggerJumpscare();
      return;
    }
    this.eggClickTimer = setTimeout(() => {
      this.eggClickCount = 0;
      this.navigate('/home');
    }, 300);
  }

  triggerJumpscare(): void {
    if (this.jumpscareActive) return;
    this.jumpscareActive = true;
    this.jumpscareTimer = setTimeout(() => this.dismissJumpscare(), 24000);
  }

  dismissJumpscare(): void {
    this.jumpscareActive = false;
    clearTimeout(this.jumpscareTimer);
  }

  // ── Feedback ──
  showFeedback(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.feedbackTimer);
    this.feedbackMessage = message;
    this.feedbackType = type;
    this.feedbackTimer = setTimeout(() => {
      this.feedbackMessage = '';
      this.cdr.detectChanges();
    }, 3000);
    this.cdr.detectChanges();
  }

  // ── Jogo ──
  loadGame(id: number): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.accessDenied = false;
    this.canRetry = false;
    this.imgFailed = false;
    this.game = null;

    const token = localStorage.getItem('@archv:token');
    const options = token
      ? { headers: new HttpHeaders({ Authorization: `Bearer ${token}` }) }
      : {};

    this.http.get<{ success: boolean; data: Game; message: string }>(
      `${environment.apiUrl}/games/${id}`,
      options
    ).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.game = res.data;
        } else {
          this.errorMessage = res.message || 'Artefato não encontrado no arquivo.';
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        if (err.status === 403) {
          this.accessDenied = true;
          this.errorMessage = 'Seu plano não permite acesso a este jogo. Faça upgrade para continuar.';
        } else if (err.status === 404) {
          this.errorMessage = 'Artefato não encontrado no arquivo.';
        } else {
          this.canRetry = true;
          this.errorMessage = 'Falha ao carregar o artefato. Verifique sua conexão.';
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  retry(): void {
    if (this.gameId) this.loadGame(this.gameId);
  }

  downloadRom(): void {
    const url = this.game?.fileUrl;
    if (!url) { this.showFeedback('Arquivo não disponível.', 'error'); return; }
    if (this.isDownloading) return;

    this.isDownloading = true;
    fetch(url)
      .then(res => {
        if (!res.ok) throw new Error('download');
        return res.blob();
      })
      .then(blob => {
        const ext = url.split('.').pop()?.split('?')[0] ?? 'zip';
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = `${this.game!.title}.${ext}`;
        a.click();
        URL.revokeObjectURL(href);
        this.showFeedback('Download iniciado.', 'success');
      })
      .catch(() => this.showFeedback('Erro ao baixar o arquivo.', 'error'))
      .finally(() => {
        this.isDownloading = false;
        this.cdr.detectChanges();
      });
  }

  // ─── Emulador ────────────────────────────────────────────

  @ViewChild('controlsGuide') private controlsGuide?: ElementRef<HTMLDialogElement>;
  skipControlsGuide = false;

  showControlsGuide(): void {
    this.skipControlsGuide = this.isControlsGuideSkipped();
    const dialog = this.controlsGuide?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }

  confirmControls(): void {
    try {
      if (this.skipControlsGuide) localStorage.setItem(CONTROLS_GUIDE_KEY, 'true');
      else localStorage.removeItem(CONTROLS_GUIDE_KEY);
    } catch { /* The preference is optional when storage is unavailable. */ }
    this.controlsGuide?.nativeElement.close();
    this.playGame(true);
  }

  private isControlsGuideSkipped(): boolean {
    try { return localStorage.getItem(CONTROLS_GUIDE_KEY) === 'true'; }
    catch { return false; }
  }

  playGame(controlsConfirmed = false): void {
    if (!this.game?.fileUrl) { this.showFeedback('Arquivo não disponível.', 'error'); return; }
    if (this.showEmulator) return;
    if (!controlsConfirmed && !this.isControlsGuideSkipped()) {
      this.showControlsGuide();
      return;
    }

    // Inicia a sessão antes de abrir o emulador
    this.sessionService.startSession(this.game.id).subscribe({
      next: (res: any) => {
        const id = res?.data?.session?.id ?? null;
        if (!this.showEmulator) {
          // o emulador foi fechado antes da resposta chegar: encerra na hora
          if (id !== null) this.sessionService.endSession(id).subscribe({ error: () => {} });
          return;
        }
        this.currentSessionId = id;
      },
      error: () => {
        // Falha silenciosa: não impede o jogo de abrir
      }
    });

    this.netplayMode = false;
    this.netplayHtml = null;
    this.showEmulator = true;
    this.emulatorReady = false;
    this.cdr.detectChanges();

    this.startTimer = setTimeout(() => this.startEmulator(), 100);
  }

  // Modo normal: EmulatorJS "stable" direto na página
  private startEmulator(): void {
    this.teardownEmulator();

    (window as any).EJS_player = '#game-container';
    (window as any).EJS_core = this.getEmulatorCore();
    (window as any).EJS_gameUrl = this.game!.fileUrl;
    (window as any).EJS_pathtodata = 'https://cdn.emulatorjs.org/stable/data/';
    (window as any).EJS_startOnLoaded = true;

    (window as any).EJS_onGameStart = () => {
      this.emulatorReady = true;
      this.cdr.detectChanges();
    };

    const script = document.createElement('script');
    script.src = 'https://cdn.emulatorjs.org/stable/data/loader.js';
    document.body.appendChild(script);
    this.ejsScript = script;
  }

  // Liga/desliga o modo online (netplay)
  toggleNetplay(): void {
    if (!this.game?.fileUrl) return;

    this.teardownEmulator();
    this.emulatorReady = false;
    this.showSavePanel = false;
    this.netplayMode = !this.netplayMode;

    if (this.netplayMode) {
      this.netplayHtml = this.sanitizer.bypassSecurityTrustHtml(this.buildNetplayHtml());
      this.cdr.detectChanges();
    } else {
      this.netplayHtml = null;
      this.cdr.detectChanges();
      this.startTimer = setTimeout(() => this.startEmulator(), 100);
    }
  }

  // Página do iframe do modo online (igual ao buildHtml do app)
  private buildNetplayHtml(): string {
    const g = this.game!;
    const core = JSON.stringify(this.getEmulatorCore(true));
    const url = JSON.stringify(g.fileUrl || '').replace(/</g, '\\u003c');
    const dataPath = `https://cdn.emulatorjs.org/${EJS_NETPLAY_VERSION}/data/`;

    return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
  #game-container { width: 100%; height: 100%; }
</style>
</head>
<body>
<div id="game-container"></div>
<script>
  window.EJS_player = '#game-container';
  window.EJS_core = ${core};
  window.EJS_gameUrl = ${url};
  window.EJS_pathtodata = '${dataPath}';
  window.EJS_startOnLoaded = true;
  window.EJS_threads = false;
  window.EJS_color = '#8E7CF0';

  window.EJS_gameID = ${Number(g.id) || 1};
  window.EJS_netplayServer = '${NETPLAY_URL}';
  window.EJS_netplayICEServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' }
  ];

  window.EJS_onGameStart = function () {
    window.parent.postMessage('ejs-game-started', '*');
  };
</script>
<script src="${dataPath}loader.js"></script>
</body>
</html>`;
  }

  // Pega o emulador certo (normal = página, online = dentro do iframe)
  private getEjs(): any {
    if (this.netplayMode) {
      const frame = document.getElementById('netplay-frame') as HTMLIFrameElement | null;
      return (frame?.contentWindow as any)?.EJS_emulator;
    }
    return (window as any).EJS_emulator;
  }

  @HostListener('window:message', ['$event'])
  onFrameMessage(e: MessageEvent): void {
    if (e.data !== 'ejs-game-started' || !this.netplayMode) return;
    const frame = document.getElementById('netplay-frame') as HTMLIFrameElement | null;
    if (e.source !== frame?.contentWindow) return;
    this.emulatorReady = true;
    this.cdr.detectChanges();
  }

  closeEmulator(): void {
    this.endSession();
    this.teardownEmulator();
    this.showEmulator = false;
    this.emulatorReady = false;
    this.showSavePanel = false;
    this.netplayMode = false;
    this.netplayHtml = null;
    this.cdr.detectChanges();
  }

  private endSession(): void {
    if (this.currentSessionId !== null) {
      this.sessionService.endSession(this.currentSessionId).subscribe({
        error: () => {
          // Falha silenciosa
        }
      });
      this.currentSessionId = null;
    }
  }

  private teardownEmulator(): void {
    clearTimeout(this.startTimer);

    const ejs = (window as any).EJS_emulator;
    if (ejs) {
      try { ejs.pause(); } catch {}
      try {
        const ctx = ejs.gameManager?.audioContext;
        if (ctx && ctx.state !== 'closed') ctx.close();
      } catch {}
    }

    // evita empilhar um loader.js novo a cada vez que o jogo abre
    this.ejsScript?.remove();
    this.ejsScript = undefined;
    delete (window as any).EJS_emulator;
    delete (window as any).EJS_onGameStart;
  }

  // ─── Save Panel ──────────────────────────────────────────

  async openSavePanel(): Promise<void> {
    if (!this.game) return;
    this.showSavePanel = true;
    this.saveMessage = '';

    this.saveSlots = await this.saveService.loadAllLocal(this.game.id);

    if (this.isLoggedIn) {
      const cloud = await this.saveService.loadFromCloud(this.game.id);
      cloud.forEach(cs => {
        const local = this.saveSlots.find(s => s.slot === cs.slot);
        const cloudDate = new Date(cs.updatedAt ?? 0).getTime();
        const localDate = new Date(local?.updatedAt ?? 0).getTime();
        if (!local || cloudDate > localDate) {
          const idx = this.saveSlots.findIndex(s => s.slot === cs.slot);
          if (idx >= 0) this.saveSlots[idx] = cs;
          else this.saveSlots.push(cs);
        }
      });
      this.saveSlots.sort((a, b) => a.slot - b.slot);
    } else {
      this.saveMessage = 'Sem login: o save fica só neste navegador.';
    }

    this.cdr.detectChanges();
  }

  closeSavePanel(): void {
    this.showSavePanel = false;
    this.cdr.detectChanges();
  }

  async saveToSlot(slot: number): Promise<void> {
    if (!this.game || this.isSaving) return;
    const ejs = this.getEjs();
    if (!ejs || !ejs.gameManager || typeof ejs.gameManager.getState !== 'function') {
      this.saveMessage = 'Emulador não pronto.';
      return;
    }

    this.isSaving = true;
    this.saveMessage = '';

    try {
      const raw = await ejs.gameManager.getState();
      if (!raw || !raw.length) throw new Error('estado vazio');

      const bytes: Uint8Array = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      const saveData = { state: bytesToBase64(bytes) };

      await this.saveService.save(this.game.id, slot, saveData);

      const idx = this.saveSlots.findIndex(s => s.slot === slot);
      const entry: SaveSlot = { slot, saveData, updatedAt: new Date().toISOString() };
      if (idx >= 0) this.saveSlots[idx] = entry;
      else this.saveSlots.push(entry);
      this.saveSlots.sort((a, b) => a.slot - b.slot);

      this.saveMessage = this.isLoggedIn
        ? `Slot ${slot} salvo.`
        : `Slot ${slot} salvo só neste navegador (sem login).`;
    } catch (e) {
      console.warn('[save] erro ao salvar:', e);
      this.saveMessage = 'Erro ao salvar. Tente de novo.';
    }

    this.isSaving = false;
    this.cdr.detectChanges();
  }

  async loadFromSlot(slot: number): Promise<void> {
    if (!this.game) return;
    const ejs = this.getEjs();
    if (!ejs || !ejs.gameManager || typeof ejs.gameManager.loadState !== 'function') {
      this.saveMessage = 'Emulador não pronto.';
      return;
    }

    const entry = this.saveSlots.find(s => s.slot === slot);
    if (!entry) { this.saveMessage = `Slot ${slot} vazio.`; return; }

    let data: any = entry.saveData;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { data = null; }
    }

    if (!data || typeof data.state !== 'string') {
      this.saveMessage = `Slot ${slot} é um save antigo e não pode ser carregado. Salve de novo.`;
      this.cdr.detectChanges();
      return;
    }

    try {
      const bytes = base64ToBytes(data.state);
      ejs.gameManager.loadState(bytes);
      this.saveMessage = `Slot ${slot} carregado.`;
      this.showSavePanel = false;
    } catch (e) {
      console.warn('[save] erro ao carregar:', e);
      this.saveMessage = 'Erro ao carregar o save.';
    }

    this.cdr.detectChanges();
  }

  slotDate(slot: number): string {
    const entry = this.saveSlots.find(s => s.slot === slot);
    if (!entry?.updatedAt) return 'vazio';
    return new Date(entry.updatedAt).toLocaleString('pt-BR');
  }

  // ─── Utilitários ─────────────────────────────────────────

  // netplay = true usa o mesmo core do app (ex.: Mega Drive = segaMD)
  getEmulatorCore(netplay = false): string {
    const cores: Record<string, string> = {
      'NES': 'nes', 'SNES': 'snes9x', 'SFC': 'snes9x',
      'GBA': 'gba', 'GB': 'gambatte', 'GBC': 'gambatte',
      'GAME BOY': 'gambatte', 'N64': 'n64',
      'PS1': 'pcsx_rearmed', 'PSX': 'pcsx_rearmed',
      'MD': 'genesis_plus_gx', 'MEGA DRIVE': 'genesis_plus_gx',
    };
    const core = cores[this.game?.console?.toUpperCase() ?? ''] ?? 'nes';
    return netplay && core === 'genesis_plus_gx' ? 'segaMD' : core;
  }

  getRegion(consoleName: string): string {
    const regions: Record<string, string> = {
      SNES: 'NTSC-J / PAL', SFC: 'NTSC-J', PS1: 'NTSC-U',
      PSX: 'NTSC-U', N64: 'NTSC-U / PAL', GBA: 'NTSC-U / PAL',
      MD: 'NTSC-U / PAL', NES: 'NTSC-U', GB: 'NTSC-J / U'
    };
    return regions[consoleName?.toUpperCase()] ?? 'MULTI';
  }

  getFormat(consoleName: string): string {
    const formats: Record<string, string> = {
      SNES: 'SFC CART [32MBIT]', SFC: 'SFC CART [32MBIT]',
      PS1: 'CD-ROM [700MB]', PSX: 'CD-ROM [700MB]',
      N64: 'N64 CART [64MBIT]', GBA: 'GBA CART [16MBIT]',
      MD: 'MD CART [16MBIT]', NES: 'NES CART [8MBIT]'
    };
    return formats[consoleName?.toUpperCase()] ?? 'UNKNOWN';
  }

  formatId(id: number): string {
    return id.toString().padStart(6, '0');
  }
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';
