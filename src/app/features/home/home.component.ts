import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { environment } from '../../../environments/environments';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';

interface Game {
  id: number;
  title: string;
  console: string;
  image: string;
}

interface Platform {
  name: string;
  count: number;
  pct: number;
}

interface PlatformsResponse {
  success: boolean;
  data: {
    platforms: Platform[];
    totalGames: number;
    totalPlatforms: number;
  };
}

interface NavItem {
  path: string;
  label: string;
  icon: string; // atributo "d" do <path>
  auth?: boolean;
  admin?: boolean;
}

const NAV: NavItem[] = [
  { path: '/home',        label: 'Home',        icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  { path: '/library',     label: 'Biblioteca',  icon: 'M3 6h18M3 10h18M3 14h12M3 18h8' },
  { path: '/pricing',     label: 'Planos',      icon: 'M3 7l4 4 5-6 5 6 4-4-2 11H5L3 7zM5 21h14' },
  { path: '/donate',      label: 'Apoiar',      icon: 'M12 21C12 21 3 14.5 3 8.5a4.5 4.5 0 0 1 9-0.5 4.5 4.5 0 0 1 9 .5c0 6-9 12.5-9 12.5z' },
  { path: '/profile',     label: 'Perfil',      auth: true, icon: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c0-4 3.6-7 8-7s8 3 8 7' },
  { path: '/friends',     label: 'Amigos',      auth: true, icon: 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.13a4 4 0 0 1 0 7.75M21 21v-2a4 4 0 0 0-3-3.85' },
  { path: '/multiplayer', label: 'Multiplayer', auth: true, icon: 'M5 6h14a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM6 12h4M8 10v4M16 10.5v1M18 12.5v1' },
  { path: '/leaderboard', label: 'Leaderboard', auth: true, icon: 'M3 20h18M8 20V10m4 10V4m4 16v-6' },
  { path: '/history',     label: 'Histórico',   auth: true, icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 3' },
  { path: '/admin',       label: 'Admin',       admin: true, icon: 'M12 2l3 7h7l-6 4.5 2.3 7L12 17l-6.3 3.5L8 13 2 8.5h7z' }
];

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [TranslatePipe, CommonModule, UserAvatarComponent, SupportLinkComponent, MobileNavigationComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss']
})
export class HomeComponent implements OnInit, OnDestroy {

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  unreadCount = 0;
  menuOpen = false;

  games: Game[] = [];
  loadingGames = false;
  gamesError = '';

  platforms: Platform[] = [];
  totalGames = 0;
  heroPlats: Platform[] = [];
  platformsFailed = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;
  private gamesTimer: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.loadPlatforms();
    this.checkAuth();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearTimeout(this.gamesTimer);
  }

  // ── Dados derivados ──
  get navItems(): NavItem[] {
    return NAV.filter(i => (!i.auth || this.isLoggedIn) && (!i.admin || this.isAdmin));
  }

  get firstName(): string {
    return (this.userName || '').trim().split(' ')[0];
  }

  get userInitial(): string {
    return (this.userName || '?').trim().charAt(0).toUpperCase();
  }

  get featured(): Game | undefined {
    return this.games[0];
  }

  get shelf(): Game[] {
    return this.games.slice(0, 24);
  }

  trackNav = (_: number, i: NavItem) => i.path;
  trackPlat = (_: number, p: Platform) => p.name;
  trackGame = (_: number, g: Game) => g.id;

  pad(n: number): string {
    return String(n).padStart(2, '0');
  }

  // ── Auth ──
  private checkAuth(): void {
    this.isLoggedIn = this.authService.isAuthenticated();
    this.isAdmin = this.authService.getUserRole() === 'admin';

    if (this.isLoggedIn) {
      this.userName = this.authService.getUserName();
      const token = this.authService.getToken();
      if (token) {
        this.gamesTimer = setTimeout(() => this.loadGames(token), 200);
        this.loadUnreadCount();
      }
    }
  }

  private loadUnreadCount(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (res) => {
        if (res.success) this.unreadCount = res.data.count;
        this.cdr.detectChanges();
      }
    });
  }

  logout(): void {
    clearTimeout(this.gamesTimer);
    this.authService.logout();
    this.isLoggedIn = false;
    this.userName = '';
    this.games = [];
    this.menuOpen = false;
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
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  // ── Dados ──
  private loadPlatforms(): void {
    this.platformsFailed = false;

    this.http.get<PlatformsResponse>(`${environment.apiUrl}/platforms`).subscribe({
      next: (res) => {
        if (res.success) {
          this.platforms = res.data.platforms;
          this.totalGames = res.data.totalGames;
          this.heroPlats = [...this.platforms].sort((a, b) => b.count - a.count).slice(0, 6);
        } else {
          this.platformsFailed = true;
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('[home] erro ao carregar plataformas:', err);
        this.platformsFailed = true;
        this.cdr.detectChanges();
      }
    });
  }

  private loadGames(token: string): void {
    this.loadingGames = true;
    this.gamesError = '';

    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<{ success: boolean; data: { games: Game[] }; message: string }>(
      `${environment.apiUrl}/library`, { headers }
    ).subscribe({
      next: (res) => {
        if (res.success) this.games = res.data.games;
        else this.gamesError = res.message;
        this.loadingGames = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.gamesError = 'Falha ao carregar acervo.';
        this.loadingGames = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Navegação ──
  navigate(path: string): void { this.router.navigate([path]); }

  openPlatform(p: Platform): void {
    this.router.navigate(['/library'], { queryParams: { console: p.name } });
  }

  onInitializeLink(): void {
    this.router.navigate([this.isLoggedIn ? '/library' : '/register']);
  }

  onGameClick(game: Game): void { this.router.navigate(['/rooms', game.id]); }

  onImgError(event: Event): void {
    (event.target as HTMLImageElement).src = 'assets/placeholder-game.png';
  }

  isActive(path: string): boolean { return this.router.url === path; }

  onNavClick(path: string): void {
    if (path === '/home') this.onHomeIconClick();
    else this.navigate(path);
  }

  // ── Easter egg (3 cliques no Home) ──
  onHomeIconClick(): void {
    this.navigate('/home');
    this.eggClickCount++;
    clearTimeout(this.eggClickTimer);
    if (this.eggClickCount >= 3) {
      this.eggClickCount = 0;
      this.triggerJumpscare();
      return;
    }
    this.eggClickTimer = setTimeout(() => { this.eggClickCount = 0; }, 800);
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
}