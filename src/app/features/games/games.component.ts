import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environments';
import { RevealDirective, TiltDirective } from '../../shared/scroll-fx.directive';
import { AuthService } from '../../core/services/auth.service';

interface Game {
  id: number;
  title: string;
  console: string;
  image: string;
  accessLevel: number;
  fileUrl: string | null;
}

interface FilterChip {
  value: string;
  label: string;
  count: number;
}

@Component({
  selector: 'app-games',
  standalone: true,
  imports: [HeaderActionsComponent, TranslatePipe, CommonModule, RouterLink, RouterLinkActive, FormsModule, RevealDirective, TiltDirective, MobileNavigationComponent],
  templateUrl: './games.component.html',
  styleUrls: ['./games.component.scss']
})
export class GamesComponent implements OnInit {
  games: Game[] = [];
  filteredGames: Game[] = [];
  filters: FilterChip[] = [{ value: 'TODOS', label: 'TODOS', count: 0 }];
  activeFilter = 'TODOS';
  searchQuery = '';
  loading = true;
  error = false;
  selectedGame: Game | null = null;
  skeletons = Array.from({ length: 12 });

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, protected readonly auth: AuthService) {}

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = false;
    this.http.get<{ success: boolean; data: Game[] }>(`${environment.apiUrl}/games`)
      .subscribe({
        next: (res) => {
          this.games = res.data;
          this.buildFilters();
          this.applyFilters();
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.error = true;
          this.loading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private buildFilters() {
    const map = new Map<string, number>();
    for (const g of this.games) map.set(g.console, (map.get(g.console) ?? 0) + 1);
    const rest = [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([value, count]) => ({ value, label: value.toUpperCase(), count }));
    this.filters = [{ value: 'TODOS', label: 'TODOS', count: this.games.length }, ...rest];
  }

  get consolesCount(): number { return Math.max(this.filters.length - 1, 0); }

  get hasActiveFilters(): boolean {
    return this.activeFilter !== 'TODOS' || !!this.searchQuery.trim();
  }

  setFilter(value: string) {
    this.activeFilter = value;
    this.applyFilters();
  }

  onSearchChange(value: string) {
    this.searchQuery = value ?? '';
    this.applyFilters();
  }

  clearSearch() {
    this.searchQuery = '';
    this.applyFilters();
  }

  clearFilters() {
    this.searchQuery = '';
    this.activeFilter = 'TODOS';
    this.applyFilters();
  }

  applyFilters() {
    let result = this.games;
    if (this.activeFilter !== 'TODOS') {
      result = result.filter(g => g.console === this.activeFilter);
    }
    const q = this.searchQuery.toLowerCase().trim();
    if (q) {
      result = result.filter(g => g.title.toLowerCase().includes(q) || g.console.toLowerCase().includes(q));
    }
    this.filteredGames = result;
    this.cdr.detectChanges();
  }

  trackGame = (_: number, g: Game) => g.id;
  trackFilter = (_: number, f: FilterChip) => f.value;

  onImgError(event: Event) {
    (event.target as HTMLImageElement).src = 'assets/placeholder-game.png';
  }

  openModal(game: Game) { this.selectedGame = game; }
  closeModal() { this.selectedGame = null; }
  isLocked(game: Game): boolean { return game.accessLevel > 0; }

  formatId(id: number): string {
    return id.toString().padStart(6, '0');
  }

  getRegion(console: string): string {
    const map: Record<string, string> = {
      NES: 'NTSC-U', SNES: 'NTSC-J / PAL', SFC: 'NTSC-J',
      GBA: 'NTSC-U / PAL', GB: 'NTSC-J / U', GBC: 'NTSC-J / U',
      N64: 'NTSC-U / PAL', PS1: 'NTSC-U', PSX: 'NTSC-U',
      MD: 'NTSC-U / PAL',
    };
    return map[console?.toUpperCase()] ?? 'MULTI';
  }

  getFormat(console: string): string {
    const map: Record<string, string> = {
      NES: 'NES CART [8MBIT]', SNES: 'SFC CART [32MBIT]',
      SFC: 'SFC CART [32MBIT]', GBA: 'GBA CART [16MBIT]',
      GB: 'GB CART [8MBIT]', GBC: 'GBC CART [8MBIT]',
      N64: 'N64 CART [64MBIT]', PS1: 'CD-ROM [700MB]',
      PSX: 'CD-ROM [700MB]', MD: 'MD CART [16MBIT]',
    };
    return map[console?.toUpperCase()] ?? 'UNKNOWN';
  }
}
