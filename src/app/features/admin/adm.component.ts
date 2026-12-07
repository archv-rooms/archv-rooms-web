import { AdminLabelPipe } from './admin-label.pipe';
import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { GameService } from '../../core/services/game.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environments';
import { ThemeService, THEMES, Theme } from '../../core/services/theme.service';
import { AdminUserEditorComponent } from './admin-user-editor.component';

@Component({
  selector: 'app-adm',
  standalone: true,
  imports: [AdminLabelPipe, TranslatePipe, CommonModule, FormsModule, AdminUserEditorComponent, SupportLinkComponent, MobileNavigationComponent],
  templateUrl: './adm.component.html',
  styleUrls: ['./adm.component.scss']
})
export class AdmComponent implements OnInit {

  private gameService = inject(GameService);
  private http        = inject(HttpClient);
  private authService = inject(AuthService);
  private cdr         = inject(ChangeDetectorRef);
  private router      = inject(Router);
  private api         = environment.apiUrl;
  themeService        = inject(ThemeService);  // público para uso no template

  currentSection = 'games';
  errorMessage = '';

  // GAMES
  games: any[] = [];
  filteredGames: any[] = [];
  gameSearch = '';
  gamePlatformFilter = '';
  showGameModal = false;
  editingGame = false;
  gameForm: any = { title: '', platform: 'NES', coverUrl: '', accessLevel: 1, planId: null };
  selectedImage: File | null = null;
  selectedRoom: File | null = null;

  // USERS
  users: any[] = [];
  filteredUsers: any[] = [];
  userSearch = '';
  managedUser: { id: number; name: string } | null = null;
  managedUserAudit = '';
  userStats = { total: 0, online: 0, banned: 0, newLast24h: 0 };

  // CATEGORIES
  categories: any[] = [];
  showCategoryModal = false;
  editingCategory = false;
  categoryForm: any = { name: '' };

  // THEMES
  allThemes: Theme[] = Object.values(THEMES);
  activeThemeName: string = '';

  // ── BAN ──────────────────────────────────────────────────────
  showBanModal = false;

  banForm: {
    userId: number | null;
    userName: string;
    userEmail: string;
    type: 'temporary' | 'permanent';
    durationHours: number;
    reason: string;
  } = {
    userId: null,
    userName: '',
    userEmail: '',
    type: 'temporary',
    durationHours: 24,
    reason: ''
  };

  readonly banDurationPresets = [
    { label: '1H',   hours: 1   },
    { label: '6H',   hours: 6   },
    { label: '12H',  hours: 12  },
    { label: '24H',  hours: 24  },
    { label: '3D',   hours: 72  },
    { label: '7D',   hours: 168 },
    { label: '30D',  hours: 720 },
  ];

  readonly banReasonPresets = [
    'Spam',
    'Conteúdo impróprio',
    'Abuso de sistema',
    'Pirataria',
    'Múltiplas contas',
    'Violação de TOS',
  ];

  ngOnInit(): void {
    this.loadGames();
    this.loadUsers();
    this.loadCategories();
    this.loadActiveTheme();
  }

  private get authHeaders() {
    return { Authorization: `Bearer ${this.authService.getToken()}` };
  }

  // ── NAVEGAÇÃO ─────────────────────────────────────────────
  navigateToHome(): void {
    this.router.navigate(['/']);
  }

  // ── GAMES ─────────────────────────────────────────────────
  loadGames(): void {
    this.gameService.getGames().subscribe({
      next: (res) => {
        this.games = res.data;
        this.filteredGames = res.data;
        this.cdr.detectChanges();
      },
      error: () => { this.errorMessage = 'Erro ao carregar jogos'; this.cdr.detectChanges(); }
    });
  }

  filterGames(): void {
    const search = this.gameSearch.toLowerCase();
    this.filteredGames = this.games.filter(game => {
      const matchSearch = game.title?.toLowerCase().includes(search);
      const matchPlataforma = !this.gamePlatformFilter || game.console === this.gamePlatformFilter;
      return matchSearch && matchPlataforma;
    });
  }

  openGameModal(game?: any): void {
    this.showGameModal = true;
    this.editingGame = !!game;

    if (game) {
      const platformMap: Record<string, string> = {
        'MD': 'MEGA DRIVE',
        'GB': 'GAME BOY',
      };
      const platform = platformMap[game.console] ?? game.console;
      this.gameForm = {
        ...game,
        platform,
        coverUrl: game.image ?? ''
      };
    } else {
      this.gameForm = { title: '', platform: 'NES', coverUrl: '', accessLevel: 1, planId: null };
    }

    this.selectedImage = null;
    this.selectedRoom = null;
    this.cdr.detectChanges();
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedImage = input.files?.[0] ?? null;
  }

  onRoomSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedRoom = input.files?.[0] ?? null;
  }

  closeGameModal(): void {
    this.showGameModal = false;
    this.cdr.detectChanges();
  }

  changeSection(section: string): void {
    this.currentSection = section;

    if (section === 'users' && this.users.length === 0) this.loadUsers();
    if (section === 'games' && this.games.length === 0) this.loadGames();
    if (section === 'themes') this.loadActiveTheme();

    this.cdr.detectChanges();
  }

  saveGame(): void {
    if (this.editingGame) {
      const payload: any = {
        title: this.gameForm.title,
        platform: this.gameForm.platform,
        accessLevel: this.gameForm.accessLevel,
        coverUrl: this.gameForm.coverUrl || undefined,
      };

      this.gameService.updateGame(this.gameForm.id, payload).subscribe({
        next: (res) => {
          const id = res.data?.id ?? this.gameForm.id;
          this.uploadGameFiles(id, () => { this.loadGames(); this.closeGameModal(); });
        },
        error: () => alert('Erro ao atualizar jogo')
      });
    } else {
      this.gameService.createGame(this.gameForm).subscribe({
        next: (res) => {
          const id = res.data?.id;
          if (!id) { this.loadGames(); this.closeGameModal(); return; }
          this.uploadGameFiles(id, () => { this.loadGames(); this.closeGameModal(); });
        },
        error: () => alert('Erro ao criar jogo')
      });
    }
  }

  private uploadGameFiles(gameId: number, onDone: () => void): void {
    const uploads: Promise<void>[] = [];

    if (this.selectedImage) {
      const fd = new FormData();
      fd.append('image', this.selectedImage);
      uploads.push(
        this.http.patch(`${this.api}/games/${gameId}/image`, fd, {
          headers: { Authorization: `Bearer ${this.authService.getToken()}` }
        }).toPromise().then(() => {})
      );
    }

    if (this.selectedRoom) {
      const fd = new FormData();
      fd.append('file', this.selectedRoom);
      uploads.push(
        this.http.patch(`${this.api}/games/${gameId}/file`, fd, {
          headers: { Authorization: `Bearer ${this.authService.getToken()}` }
        }).toPromise().then(() => {})
      );
    }

    Promise.all(uploads)
      .then(onDone)
      .catch(() => { alert('Jogo salvo, mas erro no upload dos arquivos.'); onDone(); });
  }

  deleteGame(id: number): void {
    if (!confirm('Excluir este jogo?')) return;
    this.gameService.deleteGame(id).subscribe({
      next: () => { this.loadGames(); this.cdr.detectChanges(); },
      error: () => alert('Erro ao excluir jogo')
    });
  }

  // ── USERS ─────────────────────────────────────────────────
  loadUsers(): void {
    this.http.get<any>(`${this.api}/admin/users`, { headers: this.authHeaders }).subscribe({
      next: (res) => {
        this.users = res.data;
        this.filterUsers();
        const h24atras = new Date(Date.now() - 24 * 60 * 60 * 1000);
        this.userStats.total      = res.data.length;
        this.userStats.online     = 0;
        this.userStats.banned     = res.data.filter((u: any) => u.role === 'banned').length;
        this.userStats.newLast24h = res.data.filter((u: any) => new Date(u.createdAt) >= h24atras).length;
        this.cdr.detectChanges();
      },
      error: () => { this.errorMessage = 'Erro ao carregar usuários'; this.cdr.detectChanges(); }
    });
  }

  filterUsers(): void {
    const search = this.userSearch.toLowerCase();
    this.filteredUsers = this.users.filter(u =>
      u.name?.toLowerCase().includes(search) || u.email?.toLowerCase().includes(search)
    );
  }

  manageUser(user: { id: number; name: string }): void {
    if (!this.authService.isAdmin() || !Number.isSafeInteger(user.id) || user.id <= 0) return;
    this.managedUserAudit = '';
    this.managedUser = { id: user.id, name: user.name };
  }

  managedUserSaved(auditId: string): void {
    this.managedUserAudit = auditId;
    this.loadUsers();
  }

  promoteToAdmin(user: any): void {
    if (!confirm(`Promover "${user.name}" a administrador?`)) return;
    this.http.patch(`${this.api}/admin/users/${user.id}/role`, { role: 'admin' }, { headers: this.authHeaders }).subscribe({
      next: () => { user.role = 'admin'; this.cdr.detectChanges(); },
      error: () => alert('Erro ao promover usuário')
    });
  }

  demoteFromAdmin(user: any): void {
    if (!confirm(`Revogar cargo de admin de "${user.name}"? Ele voltará a ser um usuário comum.`)) return;
    this.http.patch(`${this.api}/admin/users/${user.id}/role`, { role: 'user' }, { headers: this.authHeaders }).subscribe({
      next: () => { user.role = 'user'; this.cdr.detectChanges(); },
      error: () => alert('Erro ao revogar cargo de admin')
    });
  }

  // ── BAN ───────────────────────────────────────────────────
  openBanModal(user: any): void {
    this.banForm = {
      userId:        user.id,
      userName:      user.name,
      userEmail:     user.email,
      type:          'temporary',
      durationHours: 24,
      reason:        ''
    };
    this.showBanModal = true;
    this.cdr.detectChanges();
  }

  closeBanModal(): void {
    this.showBanModal = false;
    this.cdr.detectChanges();
  }

  confirmBan(): void {
    if (!this.banForm.reason.trim() || !confirm('Confirmar o banimento desta conta?')) return;

    const payload: any = {
      type:   this.banForm.type,
      reason: this.banForm.reason,
      ...(this.banForm.type === 'temporary' && { durationHours: this.banForm.durationHours })
    };

    this.http
      .post(`${this.api}/admin/users/${this.banForm.userId}/ban`, payload, { headers: this.authHeaders })
      .subscribe({
        next: () => {
          const target = this.users.find(u => u.id === this.banForm.userId);
          if (target) target.role = 'banned';
          this.filteredUsers = [...this.filteredUsers];
          this.userStats.banned = this.users.filter(u => u.role === 'banned').length;
          this.closeBanModal();
          this.cdr.detectChanges();
        },
        error: (err) => alert(err.error?.message || 'Erro ao executar ban')
      });
  }

  unbanUser(user: any): void {
    if (!confirm(`Remover ban de ${user.name}?`)) return;
    this.http
      .post(`${this.api}/admin/users/${user.id}/unban`, {}, { headers: this.authHeaders })
      .subscribe({
        next: () => {
          user.role = 'user';
          this.userStats.banned = this.users.filter(u => u.role === 'banned').length;
          this.filteredUsers = [...this.filteredUsers];
          this.cdr.detectChanges();
        },
        error: (err) => alert(err.error?.message || 'Erro ao remover ban')
      });
  }

  deleteUser(user: any): void {
    if (!confirm(`Deletar "${user.name}" permanentemente?\n\nIsso apaga também pagamentos, assinaturas e mensagens dele. Não dá para desfazer.`)) return;
    this.http
      .delete(`${this.api}/admin/users/${user.id}`, { headers: this.authHeaders })
      .subscribe({
        next: () => {
          this.users = this.users.filter(u => u.id !== user.id);
          this.filterUsers();
          const h24atras = new Date(Date.now() - 24 * 60 * 60 * 1000);
          this.userStats.total      = this.users.length;
          this.userStats.banned     = this.users.filter(u => u.role === 'banned').length;
          this.userStats.newLast24h = this.users.filter(u => new Date(u.createdAt) >= h24atras).length;
          this.cdr.detectChanges();
        },
        error: (err) => alert(err.error?.message || 'Erro ao deletar usuário')
      });
  }

  // ── CATEGORIES ────────────────────────────────────────────
  loadCategories(): void {
    this.http.get<any>(`${this.api}/admin/categories`, { headers: this.authHeaders }).subscribe({
      next: (res) => { this.categories = res.data; this.cdr.detectChanges(); },
      error: () => { this.errorMessage = 'Erro ao carregar categorias'; this.cdr.detectChanges(); }
    });
  }

  openCategoryModal(cat?: any): void {
    this.showCategoryModal = true;
    this.editingCategory = !!cat;
    this.categoryForm = cat ? { ...cat } : { name: '' };
    this.cdr.detectChanges();
  }

  closeCategoryModal(): void {
    this.showCategoryModal = false;
    this.cdr.detectChanges();
  }

  saveCategory(): void {
    const url = this.editingCategory
      ? `${this.api}/admin/categories/${this.categoryForm.id}`
      : `${this.api}/admin/categories`;
    const req = this.editingCategory
      ? this.http.put(url, { name: this.categoryForm.name }, { headers: this.authHeaders })
      : this.http.post(url, { name: this.categoryForm.name }, { headers: this.authHeaders });
    req.subscribe({
      next: () => { this.loadCategories(); this.closeCategoryModal(); },
      error: () => alert('Erro ao salvar categoria')
    });
  }

  deleteCategory(id: number): void {
    if (!confirm('Excluir categoria?')) return;
    this.http.delete(`${this.api}/admin/categories/${id}`, { headers: this.authHeaders }).subscribe({
      next: () => { this.loadCategories(); this.cdr.detectChanges(); },
      error: () => alert('Erro ao excluir categoria')
    });
  }

  // ── THEMES ────────────────────────────────────────────────
  loadActiveTheme(): void {
    this.http.get<{ themeKey: string }>(`${this.api}/admin/theme`).subscribe({
      next: (res) => {
        this.activeThemeName = res.themeKey;
        this.cdr.detectChanges();
      },
      error: () => {
        this.activeThemeName = this.themeService.getActiveTheme().name;
        this.cdr.detectChanges();
      }
    });
  }

  setTheme(themeName: string | null): void {
    this.themeService.setGlobalTheme(themeName).then(() => {
      this.activeThemeName = themeName ?? 'default';
      this.cdr.detectChanges();
    }).catch(() => {
      alert('Erro ao salvar tema global.');
    });
  }
}