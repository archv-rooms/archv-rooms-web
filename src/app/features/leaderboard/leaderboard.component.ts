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
import { RevealDirective } from '../../shared/scroll-fx.directive';

@Component({
  selector: 'app-leaderboard',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, RevealDirective],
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

  // id do usuário logado como signal (para o "sua posição" reagir)
  private meId = signal<number | null>(null);

  // relógio para o "há 3 min" atualizar sozinho
  private now = signal(Date.now());

  // pódio: ordem visual 2º, 1º, 3º (só com 3 ou mais jogadores)
  podium = computed(() => {
    const r = this.ranking();
    if (r.length < 3) return [];
    return [
      { place: 2, entry: r[1] },
      { place: 1, entry: r[0] },
      { place: 3, entry: r[2] },
    ];
  });

  // tabela: pula o top 3 só quando o pódio existe
  tableRows = computed(() => {
    const r = this.ranking();
    const start = r.length >= 3 ? 3 : 0;
    return r.slice(start).map((entry, i) => ({ pos: start + i, entry }));
  });

  // feed: esconde partidas de 0s (poluem e parecem bug)
  feed = computed(() =>
    this.history().filter(m => (m?.durationSeconds ?? 0) >= 1).slice(0, 15)
  );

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
  friendRequestStatus = signal<'idle' | 'loading' | 'sent' | 'error'>('idle');

  // ── Animação / infra ──
  private reduceMotion = false;
  private flipState: any = null;
  private rankSub?: Subscription;
  private histSub?: Subscription;
  private tickTimer: any;
  private tickCount = 0;
  private countTweens = new Map<Element, gsap.core.Tween>();
  private rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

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
          this.loadHistory(true);
        }
      }, 30000);
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearInterval(this.tickTimer);
    this.rankSub?.unsubscribe();
    this.histSub?.unsubscribe();
    this.countTweens.forEach(t => t.kill());
    this.countTweens.clear();
  }

  private checkAuth(): void {
    try {
      const token = localStorage.getItem('@archv:token');
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.isLoggedIn = !!token;
      this.userName = user?.username || user?.name || '';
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

  /** soft = troca de filtro: mantém a lista na tela e anima a reorganização (FLIP) */
  loadRanking(soft = false): void {
    this.rankSub?.unsubscribe();
    this.rankingError.set(false);

    if (soft && this.ranking().length > 0) {
      this.isRefreshing.set(true);
      this.captureFlip();
    } else {
      this.flipState = null;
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
        this.ranking.set([]);
        this.rankingError.set(true);
        this.isLoadingRanking.set(false);
        this.isRefreshing.set(false);
      }
    });
  }

  /** soft = atualização silenciosa (filtro/polling): sem skeleton, mantém o que já está na tela */
  loadHistory(soft = false): void {
    this.histSub?.unsubscribe();

    if (!soft || this.history().length === 0) {
      this.isLoadingHistory.set(true);
      this.history.set([]);
    }
    this.historyError.set(false);

    this.histSub = this.leaderboardService.getHistory(this.selectedGameId()).subscribe({
      next: (res) => {
        this.history.set(res.success && res.data.length > 0 ? res.data : []);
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

  trackById = (_: number, item: any) => item?.id;
  trackPod = (_: number, p: { place: number }) => p.place;
  trackRow = (_: number, r: { pos: number; entry: any }) => r.entry?.userId ?? r.pos;
  trackMatch = (_: number, m: any) => m?.id ?? `${m?.gameId}|${m?.username}|${m?.playedAt}`;

  flipId(r: { pos: number; entry: any }): string | number {
    return r.entry?.userId ?? `pos-${r.pos}`;
  }

  // ── Formatação ──
  formatTime(seconds: number): string {
    if (!seconds || seconds <= 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  getRankLabel(index: number): string {
    return `#${index + 1}`;
  }

  /** "agora", "há 3 minutos", "há 2 horas", "ontem"... */
  relTime(date: string | number | Date): string {
    const t = new Date(date).getTime();
    if (isNaN(t)) return '';
    const diff = Math.min(0, Math.round((t - this.now()) / 1000)); // segundos, sempre <= 0
    const abs = Math.abs(diff);
    if (abs < 45) return this.rtf.format(0, 'second');
    if (abs < 3600) return this.rtf.format(Math.round(diff / 60), 'minute');
    if (abs < 86400) return this.rtf.format(Math.round(diff / 3600), 'hour');
    if (abs < 86400 * 7) return this.rtf.format(Math.round(diff / 86400), 'day');
    return new Date(t).toLocaleDateString('pt-BR');
  }

  /** 0..1 em relação ao 1º colocado (largura da barra de XP) */
  barRatio(seconds: number): number {
    const top = this.ranking()[0]?.totalSeconds || 1;
    return Math.max(0.04, Math.min(1, (seconds || 0) / top));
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
    (e.target as HTMLImageElement).style.display = 'none'; // foto quebrada: some e fica a inicial
  }

  modalAvatar(pp: any): string {
    const own = this.avatarOf(pp);
    if (own) return own;
    // o perfil não trouxe foto: usa a do ranking (mesmo jogador)
    const entry = this.ranking().find(r => r.userId === pp?.userId || r.username === pp?.username);
    return this.avatarOf(entry);
  }

  navigateToGame(gameId: number): void {
    if (gameId) this.router.navigate(['/rooms', gameId]);
  }

  // ══════════════ ANIMAÇÕES ══════════════

  private q(sel: string): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(sel));
  }

  /** guarda a posição atual das linhas antes de a lista mudar */
  private captureFlip(): void {
    if (!this.isBrowser || this.reduceMotion) { this.flipState = null; return; }
    const rows = this.q('.rank-row');
    this.flipState = rows.length ? Flip.getState(rows) : null;
  }

  /** roda depois que o Angular renderizou o novo ranking */
  private afterRanking(): void {
    if (!this.isBrowser) return;
    const state = this.flipState;
    this.flipState = null;

    setTimeout(() => {
      this.animateNumbers();
      if (this.reduceMotion) return;

      const rows = this.q('.rank-row');

      if (state) {
        // troca de filtro: pódio dá um "pulo" e as linhas deslizam até a nova posição
        this.bumpPodium();
        if (rows.length) {
          Flip.from(state, {
            targets: rows,
            duration: 0.7,
            ease: 'steps(12)',            // troque por 'power3.inOut' se quiser movimento liso
            onEnter: (els: any) =>
              gsap.fromTo(els, { opacity: 0, x: -24 },
                { opacity: 1, x: 0, duration: 0.5, delay: 0.2, ease: 'steps(5)', stagger: 0.02, clearProps: 'opacity,transform' })
          });
        }
      } else {
        // primeira carga: pedestais crescem e as linhas entram em escada
        this.animatePodium();
        if (rows.length) {
          gsap.from(rows, {
            opacity: 0, x: -24, duration: 0.5, ease: 'steps(5)',
            stagger: { amount: 0.7 }, delay: 0.6, clearProps: 'opacity,transform'
          });
        }
      }
    }, 30);
  }

  /** pedestais crescem em passos (8-bit), cards sobem: 3º → 2º → 1º */
  private animatePodium(): void {
    const tl = gsap.timeline();
    ['3', '2', '1'].forEach((place, i) => {
      const pod = this.q(`.pod--${place}`)[0];
      if (!pod) return;
      const plinth = pod.querySelector('.pod-plinth');
      const card = pod.querySelector('.pod-card');
      gsap.killTweensOf([plinth, card]);
      tl.fromTo(plinth, { scaleY: 0 }, { scaleY: 1, duration: 0.6, ease: 'steps(6)', clearProps: 'transform' }, i * 0.2)
        .fromTo(card, { y: 70, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.55, ease: 'steps(6)', clearProps: 'opacity,transform' }, i * 0.2 + 0.3);
    });
  }

  /** troca de filtro: cards do pódio dão um pulinho em passos */
  private bumpPodium(): void {
    const cards = this.q('.pod-card');
    if (!cards.length) return;
    gsap.fromTo(cards, { y: -10 }, { y: 0, duration: 0.4, ease: 'steps(4)', stagger: 0.06, clearProps: 'transform' });
  }

  /** contagem animada de 0 até o valor em todo elemento .js-count */
  private animateNumbers(): void {
    this.q('.js-count').forEach(el => {
      const to = Number(el.getAttribute('data-to')) || 0;
      const mode = el.getAttribute('data-mode') || 'time';
      const node = el.firstChild ?? el.appendChild(document.createTextNode(''));

      this.countTweens.get(el)?.kill();

      if (this.reduceMotion) { node.nodeValue = this.fmt(to, mode); return; }

      const o = { v: 0 };
      node.nodeValue = this.fmt(0, mode);
      const tween = gsap.to(o, {
        v: to, duration: 1.4, ease: 'power3.out',
        onUpdate: () => { node.nodeValue = this.fmt(o.v, mode); },
        onComplete: () => { node.nodeValue = this.fmt(to, mode); }
      });
      this.countTweens.set(el, tween);
    });
  }

  private fmt(v: number, mode: string): string {
    if (mode === 'int') return String(Math.round(v));
    return this.formatTime(v);
  }

  /** card do pódio inclina em 3D e a sombra dura gira para o lado oposto do mouse */
  onTilt(e: PointerEvent): void {
    if (!this.isBrowser || this.reduceMotion || e.pointerType === 'touch') return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    gsap.to(el, {
      rotationY: (px - 0.5) * 12,
      rotationX: (0.5 - py) * 12,
      transformPerspective: 600,
      duration: 0.3,
      ease: 'power2.out',
      overwrite: 'auto'
    });
    el.style.setProperty('--sx', `${Math.round(6 + (0.5 - px) * 12)}px`);
    el.style.setProperty('--sy', `${Math.round(6 + (0.5 - py) * 12)}px`);
  }

  onTiltReset(e: PointerEvent): void {
    if (!this.isBrowser || this.reduceMotion) return;
    const el = e.currentTarget as HTMLElement;
    gsap.to(el, { rotationX: 0, rotationY: 0, duration: 0.5, ease: 'steps(5)', overwrite: 'auto' });
    el.style.setProperty('--sx', '6px');
    el.style.setProperty('--sy', '6px');
  }

  // ── Modal do jogador ──
  openPlayerProfile(username: string, event?: Event): void {
    if (event) event.stopPropagation();
    if (!username) return;
    this.showProfileModal.set(true);
    this.isLoadingProfile.set(true);
    this.playerProfile.set(null);
    this.friendRequestStatus.set('idle');
    this.leaderboardService.getPlayerProfile(username).subscribe({
      next: (res) => {
        this.playerProfile.set(res.success ? res.data : null);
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
    this.friendRequestStatus.set('idle');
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
    if (this.showProfileModal()) this.closeProfileModal();
  }
}