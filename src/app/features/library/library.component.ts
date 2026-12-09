import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, ChangeDetectorRef, HostListener, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';

import { environment } from '../../../environments/environments';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RevealDirective, TiltDirective } from '../../shared/scroll-fx.directive';

interface Game {
  id: number;
  title: string;
  console: string;
  image: string;
  accessLevel: number;
  planId?: number;
}

interface FilterChip {
  value: string;
  label: string;
  count: number;
}

type SortBy = 'default' | 'az' | 'za';

// apelidos de cada plataforma (o backend manda siglas como SFC, FC, GBC, MD…)
const PLATFORMS: { key: string; label: string; aliases: string[] }[] = [
  { key: 'nes',  label: 'NES',        aliases: ['nes', 'fc', 'famicom'] },
  { key: 'snes', label: 'SNES',       aliases: ['snes', 'sfc', 'superfamicom', 'supernintendo'] },
  { key: 'gb',   label: 'GAME BOY',   aliases: ['gb', 'gbc', 'gameboy', 'gameboycolor'] },
  { key: 'gba',  label: 'GBA',        aliases: ['gba', 'gameboyadvance'] },
  { key: 'n64',  label: 'N64',        aliases: ['n64', 'nintendo64'] },
  { key: 'ps1',  label: 'PS1',        aliases: ['ps1', 'psx', 'playstation'] },
  { key: 'md',   label: 'MEGA DRIVE', aliases: ['md', 'megadrive', 'genesis', 'segagenesis'] },
];

const norm = (s: string): string => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function platformOf(consoleName: string): { key: string; label: string } {
  const n = norm(consoleName);
  const p = PLATFORMS.find(x => x.aliases.includes(n));
  return p
    ? { key: p.key, label: p.label }
    : { key: n || 'outros', label: (consoleName || 'OUTROS').toUpperCase() };
}

@Component({
  selector: 'app-library',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, RevealDirective, TiltDirective, UserAvatarComponent, SupportLinkComponent, MobileNavigationComponent],
  templateUrl: './library.component.html',
  styleUrls: ['./library.component.scss']
})
export class LibraryComponent implements OnInit {

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  unreadCount = 0;
  menuOpen = false;

  games: Game[] = [];
  filteredGames: Game[] = [];

  favoriteIds = new Set<number>();
  showOnlyFavorites = false;

  loadingGames = false;
  gamesError = '';

  searchQuery = '';
  activeFilter = 'all';
  sortBy: SortBy = 'default';

  filters: FilterChip[] = [{ value: 'all', label: 'TODOS', count: 0 }];
  skeletons = Array.from({ length: 12 });

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private notificationService: NotificationService
  ) {}

  ngOnInit(): void {
    this.isLoggedIn = this.authService.isAuthenticated();

    if (this.isLoggedIn) {
      this.userName = this.authService.getUserName();
      this.isAdmin = this.authService.isAdmin();
      this.loadGames();
      this.loadFavorites();
      this.loadUnreadCount();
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
    this.authService.logout();
    this.isLoggedIn = false;
    this.userName = '';
    this.games = [];
    this.filteredGames = [];
    this.menuOpen = false;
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
  @HostListener('document:keydown.escape')
  closeMenu(): void {
    this.menuOpen = false;
  }

  // atalho "/" foca a busca
  @HostListener('document:keydown', ['$event'])
  onGlobalKey(e: KeyboardEvent): void {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    this.searchInput?.nativeElement.focus();
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }

  private get authHeaders(): HttpHeaders {
    const token = this.authService.getToken();
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  // ── Dados ──
  loadGames(): void {
    const token = this.authService.getToken();
    if (!token) return;

    this.loadingGames = true;
    this.gamesError = '';

    this.http.get<{
      success: boolean;
      data: { games: Game[] };
      message: string;
    }>(`${environment.apiUrl}/library`, { headers: this.authHeaders }).subscribe({
      next: (res) => {
        if (res.success) {
          this.games = res.data.games;
          this.buildFilters();
          this.applyFilters();
        } else {
          this.gamesError = res.message;
        }
        this.loadingGames = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.gamesError = 'Não foi possível carregar o acervo.';
        this.loadingGames = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadFavorites(): void {
    this.http.get<{
      success: boolean;
      data: { games: Game[] };
      message: string;
    }>(`${environment.apiUrl}/user/favorites`, { headers: this.authHeaders }).subscribe({
      next: (res) => {
        if (res.success) {
          this.favoriteIds = new Set(res.data.games.map(g => g.id));
          this.cdr.detectChanges();
        }
      },
      error: () => {}
    });
  }

  toggleFavorite(game: Game, event: Event): void {
    event.stopPropagation();

    this.http.post<{
      success: boolean;
      data: { favorited: boolean };
      message: string;
    }>(`${environment.apiUrl}/user/favorites/${game.id}`, {}, { headers: this.authHeaders }).subscribe({
      next: (res) => {
        if (res.success) {
          if (res.data.favorited) {
            this.favoriteIds.add(game.id);
          } else {
            this.favoriteIds.delete(game.id);
            if (this.showOnlyFavorites) this.applyFilters();
          }
          this.cdr.detectChanges();
        }
      },
      error: () => {}
    });
  }

  isFavorite(gameId: number): boolean {
    return this.favoriteIds.has(gameId);
  }

  // ── Filtros ──
  private buildFilters(): void {
    const map = new Map<string, FilterChip>();
    for (const g of this.games) {
      const p = platformOf(g.console);
      const chip = map.get(p.key);
      if (chip) chip.count++;
      else map.set(p.key, { value: p.key, label: p.label, count: 1 });
    }
    const rest = [...map.values()].sort((a, b) => b.count - a.count);
    this.filters = [{ value: 'all', label: 'TODOS', count: this.games.length }, ...rest];
  }

  get hasActiveFilters(): boolean {
    return this.activeFilter !== 'all' || !!this.searchQuery.trim() || this.showOnlyFavorites;
  }

  applyFilters(): void {
    const q = this.searchQuery.toLowerCase().trim();

    const list = this.games.filter(g => {
      const okFilter = this.activeFilter === 'all' || platformOf(g.console).key === this.activeFilter;
      const okSearch = !q || g.title.toLowerCase().includes(q) || g.console.toLowerCase().includes(q);
      const okFav = !this.showOnlyFavorites || this.favoriteIds.has(g.id);
      return okFilter && okSearch && okFav;
    });

    if (this.sortBy === 'az') list.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
    else if (this.sortBy === 'za') list.sort((a, b) => b.title.localeCompare(a.title, 'pt-BR'));

    this.filteredGames = list;
  }

  setFilter(value: string): void {
    this.activeFilter = value;
    this.applyFilters();
  }

  setSort(value: SortBy): void {
    this.sortBy = value;
    this.applyFilters();
  }

  toggleShowFavorites(): void {
    this.showOnlyFavorites = !this.showOnlyFavorites;
    this.applyFilters();
  }

  onSearchChange(value: string): void {
    this.searchQuery = value ?? '';
    this.applyFilters();
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.applyFilters();
  }

  clearFilters(): void {
    this.searchQuery = '';
    this.activeFilter = 'all';
    this.showOnlyFavorites = false;
    this.applyFilters();
  }

  trackGame = (_: number, g: Game) => g.id;
  trackFilter = (_: number, f: FilterChip) => f.value;

  // ── Navegação ──
  onImgError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.src = 'assets/placeholder-game.png';
  }

  navigate(path: string): void { this.router.navigate([path]); }

  onGameClick(game: Game): void { this.router.navigate(['/rooms', game.id]); }
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';