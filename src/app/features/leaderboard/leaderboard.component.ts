import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, inject, OnInit, OnDestroy, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LeaderboardService } from '../../core/services/leaderboard.service';
import { FriendService } from '../../core/services/friend.service';
import { RevealDirective } from '../../shared/scroll-fx.directive';

@Component({
  selector: 'app-leaderboard',
  standalone: true,
  imports: [MobileNavigationComponent, TranslatePipe, CommonModule, FormsModule, RevealDirective],
  templateUrl: './leaderboard.component.html',
  styleUrls: ['./leaderboard.component.scss']
})
export class LeaderboardComponent implements OnInit, OnDestroy {
  private leaderboardService = inject(LeaderboardService);
  private friendService = inject(FriendService);
  private router = inject(Router);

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

  isLoadingRanking = signal(false);
  isLoadingHistory = signal(false);
  isLoadingGames = signal(false);
  rankingError = signal(false);
  historyError = signal(false);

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

  currentUser: any = this.parseCurrentUser();

  // ── Modal do jogador ──
  playerProfile = signal<any>(null);
  isLoadingProfile = signal(false);
  showProfileModal = signal(false);
  friendRequestStatus = signal<'idle' | 'loading' | 'sent' | 'error'>('idle');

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
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
  }

  private checkAuth(): void {
    try {
      const token = localStorage.getItem('@archv:token');
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.isLoggedIn = !!token;
      this.userName = user?.username || user?.name || '';
      this.isAdmin = user?.role === 'admin';
      this.currentUser = user;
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

  loadRanking(): void {
    this.isLoadingRanking.set(true);
    this.rankingError.set(false);
    this.ranking.set([]);
    this.leaderboardService.getRanking(this.selectedGameId()).subscribe({
      next: (res) => {
        this.ranking.set(res.success && res.data.length > 0 ? res.data : []);
        this.isLoadingRanking.set(false);
      },
      error: () => {
        this.ranking.set([]);
        this.rankingError.set(true);
        this.isLoadingRanking.set(false);
      }
    });
  }

  loadHistory(): void {
    this.isLoadingHistory.set(true);
    this.historyError.set(false);
    this.history.set([]);
    this.leaderboardService.getHistory(this.selectedGameId()).subscribe({
      next: (res) => {
        this.history.set(res.success && res.data.length > 0 ? res.data : []);
        this.isLoadingHistory.set(false);
      },
      error: () => {
        this.history.set([]);
        this.historyError.set(true);
        this.isLoadingHistory.set(false);
      }
    });
  }

  onGameFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.selectedGameId.set(value ? Number(value) : undefined);
    this.loadRanking();
    this.loadHistory();
  }

  clearGameFilter(): void {
    this.selectedGameId.set(undefined);
    this.loadRanking();
    this.loadHistory();
  }

  trackById = (_: number, item: any) => item?.id;
  trackPod = (_: number, p: { place: number }) => p.place;
  trackRow = (_: number, r: { pos: number; entry: any }) => r.entry?.userId ?? r.pos;

  formatTime(seconds: number): string {
    if (!seconds || seconds <= 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
  }

  getRankLabel(index: number): string {
    return `#${index + 1}`;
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