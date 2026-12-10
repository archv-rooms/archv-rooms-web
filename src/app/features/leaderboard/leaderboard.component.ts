import { TranslatePipe } from '../../core/i18n/translate.pipe';
import {
  Component, inject, OnInit, OnDestroy, signal, computed,
  HostListener, ElementRef, PLATFORM_ID
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { LeaderboardService } from '../../core/services/leaderboard.service';
import { FriendService } from '../../core/services/friend.service';
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';
import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';

@Component({
  selector: 'app-leaderboard',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent],
  templateUrl: './leaderboard.component.html',
  styleUrls: ['./leaderboard.component.scss']
})
export class LeaderboardComponent implements OnInit, OnDestroy {
  private leaderboardService = inject(LeaderboardService);
  private friendService = inject(FriendService);
  private router = inject(Router);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  // ── Sidebar / Topbar ──
  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  // ── Leaderboard ──
  ranking = signal<any[]>([]);
  history = signal<any[]>([]);
  games = signal<any[]>([]);

  selectedGameId = signal<number | undefined>(undefined);

  isLoadingRanking = signal(false);   // carga "dura" (mostra skeleton)
  isRefreshing = signal(false);       // troca de filtro (mantém a lista e anima)
  isLoadingHistory = signal(false);
  isLoadingGames = signal(false);
  rankingError = signal(false);
  historyError = signal(false);

  private meId = signal<number | null>(null);
  private now = signal(Date.now());

  // ── Ao vivo: partidas novas e destaque no ranking ──
  newKeys = signal<Set<string>>(new Set());     // partidas que acabaram de chegar
  bumpIds = signal<Set<string>>(new Set());     // jogadores que acabaram de ganhar tempo
  private knownKeys = new Set<string>();
  private pendingBump = new Set<string>();
  private prevSeconds = new Map<string, number>();
  private liveRefresh = false;
  private flashTimers: any[] = [];

  // feed: esconde partidas de 0s (poluem e parecem bug)
  feed = computed(() =>
    this.history().filter(m => (m?.durationSeconds ?? 0) >= 1).slice(0, 15)
  );

  // quem jogou nos últimos 10 min (no jogo filtrado, se houver filtro)
  private activeNames = computed(() => {
    const limit = this.now() - 10 * 60 * 1000;
    const names = new Set<string>();
    for (const m of this.history()) {
      const t = new Date(m?.playedAt).getTime();
      if (!isNaN(t) && t >= limit && m?.username) names.add(m.username);
    }
    return names;
  });

  // sua posição no ranking atual
  me = computed(() => {
    const id = this.meId();
    if (id == null) return null;
    const r = this.ranking();
    const idx = r.findIndex(e => e?.userId === id);
    if (idx < 0) return null;
    const mine = r[idx];
    const above = idx > 0 ? r[idx - 1] : null;
    return {
      pos: idx + 1,
      entry: mine,
      gap: above ? Math.max(0, (above.totalSeconds || 0) - (mine.totalSeconds || 0)) : 0,
    };
  });

  currentUser: any = this.parseCurrentUser();

  // ── Modal do jogador ──
  playerProfile = signal<any>(null);
  isLoadingProfile = signal(false);
  showProfileModal = signal(false);
  showMatches = signal(false);   // "últimas partidas" começa recolhido
  friendRequestStatus = signal<'idle' | 'loading' | 'sent' | 'error'>('idle');

  // ── Zoom da foto (lightbox) ──
  avatarZoom = signal<{ src: string; name: string } | null>(null);

  readonly publicFeaturedGames = computed(() => {
    const games = this.playerProfile()?.featuredGames;
    return Array.isArray(games) ? games.filter(game => game?.visibility === 'public') : [];
  });

  /** partidas do jogador agrupadas por jogo: quantidade, maior partida e tempo total */
  playerGames = computed(() => {
    const list: any[] = this.playerProfile()?.recentMatches ?? [];
    const map = new Map<string, { gameId: number; gameName: string; matches: number; total: number; best: number }>();

    for (const m of list) {
      const key = String(m?.gameId ?? m?.gameName);
      const g = map.get(key) ?? {
        gameId: m?.gameId,
        gameName: m?.gameName || 'jogo desconhecido',
        matches: 0, total: 0, best: 0
      };
      const d = m?.durationSeconds || 0;
      g.matches++;
      g.total += d;
      g.best = Math.max(g.best, d);
      map.set(key, g);
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  });

  /** "últimas partidas" só vale a pena quando mostra algo além do que "jogos" já mostra */
  moreMatches = computed(() =>
    (this.playerProfile()?.recentMatches?.length ?? 0) > this.playerGames().length
  );

  // ── Animação / infra ──
  private reduceMotion = false;
  private flipState: any = null;
  private rankSub?: Subscription;
  private histSub?: Subscription;
  private tickTimer: any;
  private tickCount = 0;
  private countTweens = new Map<Element, gsap.core.Tween>();
  private scrambleTimers = new Map<Element, any>();
  private rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  private readonly glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*?';

  constructor() {
    if (this.isBrowser) {
      gsap.registerPlugin(Flip);
      this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  }

  private parseCurrentUser(): any {
    try {
      return JSON.parse(localStorage.getItem('@archv:user') || '{}');
    } catch {
      return {};
    }
  }

  ngOnInit(): void {
    this.checkAuth();
    this.loadGames();
    this.loadRanking();
    this.loadHistory();

    if (this.isBrowser) {
      // a cada 30s atualiza o "há X min"; a cada 60s busca partidas novas (só com a aba visível)
      this.tickTimer = setInterval(() => {
        this.now.set(Date.now());
        this.tickCount++;
        if (this.tickCount % 2 === 0 && document.visibilityState === 'visible') {
          this.loadHistory(true, true);
        }
      }, 30000);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearInterval(this.tickTimer);
    this.flashTimers.forEach(t => clearTimeout(t));
    this.flashTimers = [];
    this.rankSub?.unsubscribe();
    this.histSub?.unsubscribe();
    this.countTweens.forEach(t => t.kill());
    this.countTweens.clear();
    this.scrambleTimers.forEach(t => clearInterval(t));
    this.scrambleTimers.clear();
  }

  private checkAuth(): void {
    try {
      const token = localStorage.getItem('@archv:token');
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.isLoggedIn = !!token;
      this.userName = user?.name?.trim() || 'Player 1';
      this.isAdmin = user?.role === 'admin';
      this.currentUser = user;
      this.meId.set(this.isLoggedIn && user?.id != null ? user.id : null);
    } catch {
      this.isLoggedIn = false;
    }
  }

  logout(): void {
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    this.isLoggedIn = false;
    this.userName = '';
    this.menuOpen = false;
    this.meId.set(null);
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

  // ── Dados ──
  loadGames(): void {
    this.isLoadingGames.set(true);
    this.leaderboardService.getGames().subscribe({
      next: (res) => {
        this.games.set(res.success && res.data.length > 0 ? res.data : []);
        this.isLoadingGames.set(false);
      },
      error: () => { this.games.set([]); this.isLoadingGames.set(false); }
    });
  }

  /**
   * soft   = mantém a lista na tela e anima a reorganização (FLIP)
   * silent = atualização ao vivo: não escurece a lista enquanto carrega
   */
  loadRanking(soft = false, silent = false): void {
    this.rankSub?.unsubscribe();
    this.rankingError.set(false);

    if (soft && this.ranking().length > 0) {
      if (!silent) this.isRefreshing.set(true);
      this.captureFlip();
    } else {
      this.flipState = null;
      this.liveRefresh = false;
      this.isLoadingRanking.set(true);
      this.ranking.set([]);
    }

    this.rankSub = this.leaderboardService.getRanking(this.selectedGameId()).subscribe({
      next: (res) => {
        this.ranking.set(res.success && res.data.length > 0 ? res.data : []);
        this.isLoadingRanking.set(false);
        this.isRefreshing.set(false);
        this.afterRanking();
      },
      error: () => {
        this.flipState = null;
        this.liveRefresh = false;
        this.ranking.set([]);
        this.rankingError.set(true);
        this.isLoadingRanking.set(false);
        this.isRefreshing.set(false);
      }
    });
  }

  /**
   * soft = atualização silenciosa (filtro/polling): sem skeleton
   * poll = veio do timer: compara com as partidas conhecidas e dispara o "ao vivo"
   */
  loadHistory(soft = false, poll = false): void {
    this.histSub?.unsubscribe();

    if (!soft || this.history().length === 0) {
      this.isLoadingHistory.set(true);
      this.history.set([]);
    }
    this.historyError.set(false);

    this.histSub = this.leaderboardService.getHistory(this.selectedGameId()).subscribe({
      next: (res) => {
        const data: any[] = res.success && res.data.length > 0 ? res.data : [];

        if (poll && this.knownKeys.size > 0) {
          const fresh = data.filter(m => (m?.durationSeconds ?? 0) >= 1 && !this.knownKeys.has(this.keyOf(m)));
          if (fresh.length) this.onNewMatches(fresh);
        } else {
          this.newKeys.set(new Set());
        }

        this.knownKeys = new Set(data.map(m => this.keyOf(m)));
        this.history.set(data);
        this.isLoadingHistory.set(false);
      },
      error: () => {
        if (!soft) {
          this.history.set([]);
          this.historyError.set(true);
        }
        this.isLoadingHistory.set(false);
      }
    });
  }

  /** chegou partida nova: destaca no feed e atualiza o ranking em silêncio */
  private onNewMatches(fresh: any[]): void {
    this.newKeys.set(new Set(fresh.map(m => this.keyOf(m))));
    this.later(() => this.newKeys.set(new Set()), 7000);

    const who = new Set<string>();
    for (const m of fresh) {
      if (m?.username) who.add(`u:${m.username}`);
      if (m?.userId != null) who.add(`i:${m.userId}`);
    }
    this.pendingBump = who;

    // guarda os tempos de antes para a contagem partir do valor antigo
    this.prevSeconds = new Map(
      this.ranking().map(e => [String(e?.userId ?? e?.username), e?.totalSeconds || 0] as [string, number])
    );
    this.liveRefresh = true;
    this.loadRanking(true, true);
  }

  onGameFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.selectedGameId.set(value ? Number(value) : undefined);
    this.loadRanking(true);
    this.loadHistory(true);
  }

  clearGameFilter(): void {
    this.selectedGameId.set(undefined);
    this.loadRanking(true);
    this.loadHistory(true);
  }

  /** clicar numa partida do feed filtra o ranking por aquele jogo */
  filterByGame(gameId: number | null | undefined): void {
    if (!gameId) return;
    const id = Number(gameId);
    if (this.selectedGameId() === id) return;
    this.selectedGameId.set(id);
    this.loadRanking(true);
    this.loadHistory(true);
  }

  trackById = (_: number, item: any) => item?.id;
  trackEntry = (i: number, e: any) => e?.userId ?? `pos-${i}`;
  trackMatch = (_: number, m: any) => this.keyOf(m);

  private keyOf(m: any): string {
    return String(m?.id ?? `${m?.gameId}|${m?.username}|${m?.playedAt}`);
  }

  private later(fn: () => void, ms: number): void {
    this.flashTimers.push(setTimeout(fn, ms));
  }

  flipIdOf(e: any, i: number): string | number {
    return e?.userId ?? `pos-${i}`;
  }

  isNewMatch(m: any): boolean {
    const s = this.newKeys();
    return s.size > 0 && s.has(this.keyOf(m));
  }

  isBumped(e: any): boolean {
    const s = this.bumpIds();
    if (s.size === 0) return false;
    return s.has(`u:${e?.username}`) || (e?.userId != null && s.has(`i:${e.userId}`));
  }

  /** usa o campo do backend se existir; senão, considera quem jogou nos últimos 10 min */
  isOnline(e: any): boolean {
    const flag = e?.online ?? e?.isOnline ?? e?.isPlaying;
    if (typeof flag === 'boolean') return flag;
    return this.activeNames().has(e?.username);
  }

  // ── Formatação ──
  formatTime(seconds: number): string {
    if (!seconds || seconds <= 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  /** 1ST, 2ND, 3RD, 04TH... (estilo tela de recorde de fliperama) */
  rankLabel(i: number): string {
    const n = i + 1;
    if (n === 1) return '1ST';
    if (n === 2) return '2ND';
    if (n === 3) return '3RD';
    return `${String(n).padStart(2, '0')}TH`;
  }

  getRankLabel(index: number): string {
    return `#${index + 1}`;
  }

  /** "agora", "há 3 minutos", "há 2 horas", "ontem"... */
  relTime(date: string | number | Date): string {
    const t = new Date(date).getTime();
    if (isNaN(t)) return '';
    const diff = Math.min(0, Math.round((t - this.now()) / 1000));
    const abs = Math.abs(diff);
    if (abs < 45) return this.rtf.format(0, 'second');
    if (abs < 3600) return this.rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return this.rtf.format(Math.round(diff / 3600), 'hour');
    if (abs < 86400 * 7) return this.rtf.format(Math.round(diff / 86400), 'day');
    return new Date(t).toLocaleDateString('pt-BR');
  }

  isCurrentUser(userId: number): boolean {
    return !!(this.currentUser?.id && this.currentUser.id === userId);
  }

  // ── Foto de perfil ──
  avatarOf(e: any): string {
    const u = e?.avatarUrl ?? e?.avatar ?? e?.photoUrl ?? e?.photo ?? e?.profileImage ?? e?.picture ?? '';
    return typeof u === 'string' ? u : '';
  }

  onAvatarError(e: Event): void {
    (e.target as HTMLImageElement).style.display = 'none';
  }

  modalAvatar(pp: any): string {
    const own = this.avatarOf(pp);
    if (own) return own;
    const entry = this.ranking().find(r => r.userId === pp?.userId || r.username === pp?.username);
    return this.avatarOf(entry);
  }

  // ── Zoom da foto ──
  openAvatar(src: string, name: string | null | undefined, event?: Event): void {
    if (event) event.stopPropagation();
    if (!src) return;
    this.avatarZoom.set({ src, name: name || '' });
  }

  closeAvatar(): void {
    this.avatarZoom.set(null);
  }

  navigateToGame(gameId: number, event?: Event): void {
    if (event) event.stopPropagation();
    if (gameId) this.router.navigate(['/rooms', gameId]);
  }

  // ══════════════ ANIMAÇÕES ══════════════

  private q(sel: string): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(sel));
  }

  private captureFlip(): void {
    if (!this.isBrowser || this.reduceMotion) { this.flipState = null; return; }
    const rows = this.q('.hs-row');
    this.flipState = rows.length ? Flip.getState(rows) : null;
  }

  private afterRanking(): void {
    if (!this.isBrowser) return;
    const state = this.flipState;
    this.flipState = null;
    const live = this.liveRefresh;
    this.liveRefresh = false;

    setTimeout(() => {
      if (live) {
        // atualização ao vivo: a linha pisca e o tempo sobe do valor antigo ao novo
        this.bumpIds.set(this.pendingBump);
        this.later(() => this.bumpIds.set(new Set()), 1800);
        this.animateLive();
      } else {
        this.animateNumbers();
        this.scrambleAll();
      }
      if (this.reduceMotion || !state) return;

      const rows = this.q('.hs-row');
      if (!rows.length) return;
      Flip.from(state, {
        targets: rows,
        duration: 0.6,
        ease: 'power3.inOut',
        stagger: 0.01,
        onEnter: (els: any) =>
          gsap.fromTo(els, { opacity: 0, x: -16 },
            { opacity: 1, x: 0, duration: 0.4, delay: 0.2, ease: 'steps(5)', stagger: 0.02, clearProps: 'opacity,transform' })
      });
    }, 30);
  }

  /** contagem animada de 0 até o valor em todo elemento .js-count */
  private animateNumbers(): void {
    this.q('.js-count').forEach(el => {
      const to = Number(el.getAttribute('data-to')) || 0;
      const node = el.firstChild ?? el.appendChild(document.createTextNode(''));

      this.countTweens.get(el)?.kill();
      if (this.reduceMotion) { node.nodeValue = this.formatTime(to); return; }

      const o = { v: 0 };
      node.nodeValue = this.formatTime(0);
      const tween = gsap.to(o, {
        v: to, duration: 1.4, ease: 'power3.out',
        onUpdate: () => { node.nodeValue = this.formatTime(o.v); },
        onComplete: () => { node.nodeValue = this.formatTime(to); }
      });
      this.countTweens.set(el, tween);
    });
  }

  /** ao vivo: só quem mudou conta, e parte do tempo antigo (não de zero) */
  private animateLive(): void {
    this.q('.hs-row').forEach(row => {
      const el = row.querySelector<HTMLElement>('.hs-time');
      if (!el) return;

      const uid = row.getAttribute('data-uid') || '';
      const to = Number(el.getAttribute('data-to')) || 0;
      const from = this.prevSeconds.get(uid);
      const node = el.firstChild ?? el.appendChild(document.createTextNode(''));

      this.countTweens.get(el)?.kill();
      if (from == null || from === to || this.reduceMotion) { node.nodeValue = this.formatTime(to); return; }

      const o = { v: from };
      node.nodeValue = this.formatTime(from);
      const tween = gsap.to(o, {
        v: to, duration: 1.2, ease: 'power2.out',
        onUpdate: () => { node.nodeValue = this.formatTime(o.v); },
        onComplete: () => { node.nodeValue = this.formatTime(to); }
      });
      this.countTweens.set(el, tween);
    });
    this.prevSeconds.clear();
  }

  /** nomes embaralham letras até formar o nome certo (efeito de fliperama) */
  private scrambleAll(): void {
    this.q('.js-scramble').forEach((el, i) => this.scramble(el, 10 + Math.min(i, 14)));
  }

  private scramble(el: HTMLElement, frames = 10): void {
    const text = el.getAttribute('data-text') || '';
    const node = el.firstChild;
    if (!node || !text) return;

    clearInterval(this.scrambleTimers.get(el));
    if (this.reduceMotion) { node.nodeValue = text; return; }

    let frame = 0;
    const id = setInterval(() => {
      frame++;
      const done = Math.floor((frame / frames) * text.length);
      node.nodeValue = text
        .split('')
        .map((c, i) => (i < done || c === ' ' ? c : this.glyphs[Math.floor(Math.random() * this.glyphs.length)]))
        .join('');
      if (frame >= frames) {
        node.nodeValue = text;
        clearInterval(id);
        this.scrambleTimers.delete(el);
      }
    }, 40);
    this.scrambleTimers.set(el, id);
  }

  /** passar o mouse na linha embaralha o nome de novo */
  onRowEnter(e: PointerEvent): void {
    if (!this.isBrowser || e.pointerType === 'touch') return;
    const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.js-scramble');
    if (el && !this.scrambleTimers.has(el)) this.scramble(el, 8);
  }

  // ── Modal do jogador ──
  openPlayerProfile(username: string | null, event?: Event): void {
    if (event) event.stopPropagation();
    if (!username) return;
    this.showProfileModal.set(true);
    this.isLoadingProfile.set(true);
    this.playerProfile.set(null);
    this.showMatches.set(false);
    this.friendRequestStatus.set('idle');
    this.leaderboardService.getPlayerProfile(username).subscribe({
      next: (res) => {
        this.playerProfile.set(res.success && res.data ? { ...res.data, username: res.data.username || username } : null);
        this.isLoadingProfile.set(false);
      },
      error: () => {
        this.isLoadingProfile.set(false);
      }
    });
  }

  closeProfileModal(): void {
    this.showProfileModal.set(false);
    this.playerProfile.set(null);
    this.showMatches.set(false);
    this.friendRequestStatus.set('idle');
    this.avatarZoom.set(null);
  }

  toggleMatches(): void {
    this.showMatches.update(v => !v);
  }

  sendFriendRequest(): void {
    const profile = this.playerProfile();
    if (!profile?.userId || !this.isLoggedIn) return;

    this.friendRequestStatus.set('loading');
    this.friendService.sendRequest(profile.userId).subscribe({
      next: () => this.friendRequestStatus.set('sent'),
      error: () => this.friendRequestStatus.set('error')
    });
  }

  @HostListener('document:keydown.escape')
  onEscPress(): void {
    this.menuOpen = false;
    // o zoom fecha primeiro; o modal do jogador continua aberto por baixo
    if (this.avatarZoom()) { this.closeAvatar(); return; }
    if (this.showProfileModal()) this.closeProfileModal();
  }
}