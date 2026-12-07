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
import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';

@Component({
  selector: 'app-leaderboard',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, UserAvatarComponent, SupportLinkComponent, MobileNavigationComponent],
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

  /** soft = atualização silenciosa (filtro/polling): sem skeleton */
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
  trackEntry = (i: number, e: any) => e?.userId ?? `pos-${i}`;
  trackMatch = (_: number, m: any) => m?.id ?? `${m?.gameId}|${m?.username}|${m?.playedAt}`;

  flipIdOf(e: any, i: number): string | number {
    return e?.userId ?? `pos-${i}`;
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

  navigateToGame(gameId: number): void {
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

    setTimeout(() => {
      this.animateNumbers();
      this.scrambleAll();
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