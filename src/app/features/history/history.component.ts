import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HistoryPublication, SessionService } from '../../core/services/session.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [TranslatePipe, CommonModule, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss'
})
export class HistoryComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private sessionService = inject(SessionService);
  private cdr = inject(ChangeDetectorRef);

  sessions: any[] = [];
  loading = true;
  error = false;
  publicationError = '';
  clearError = '';
  clearStatus = '';
  clearingHistory = false;
  readonly pendingSessions = new Set<number>();

  userName = '';
  isLoggedIn = false;
  isAdmin = false;
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  ngOnInit(): void {
    this.checkAuth();
    this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
  }

  load(): void {
    this.loading = true;
    this.error = false;
    this.sessionService.getHistory().subscribe({
      next: (res: any) => {
        this.sessions = res?.data?.sessions ?? [];
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.sessions = [];
        this.error = true;
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  updatePublication(id: number, changes: Partial<HistoryPublication>): void {
    if (!this.beginSessionUpdate(id)) return;
    this.sessionService.updateHistorySession(id, changes).pipe(finalize(() => this.endSessionUpdate(id))).subscribe({
      next: (response) => {
        const session = response.data?.session;
        if (response.success && session?.id === id &&
          (session.visibility === 'public' || session.visibility === 'private') && typeof session.featured === 'boolean') {
          this.sessions = this.sessions.map(item => item.id === id ? { ...item, ...session } : item);
        } else {
          this.publicationError = 'Não foi possível atualizar o histórico.';
        }
      },
      error: () => { this.publicationError = 'Não foi possível atualizar o histórico.'; },
    });
  }

  deleteSession(id: number): void {
    if (!this.beginSessionUpdate(id)) return;
    this.sessionService.deleteHistorySession(id).pipe(finalize(() => this.endSessionUpdate(id))).subscribe({
      next: (response) => {
        if (response.success) this.sessions = this.sessions.filter(session => session.id !== id);
        else this.publicationError = 'Não foi possível atualizar o histórico.';
      },
      error: () => { this.publicationError = 'Não foi possível atualizar o histórico.'; },
    });
  }

  openClearHistory(dialog: HTMLDialogElement): void {
    if (!this.sessions.length || this.clearingHistory || this.pendingSessions.size) return;
    this.clearError = '';
    this.clearStatus = '';
    dialog.showModal();
  }

  clearHistory(dialog: HTMLDialogElement): void {
    if (this.clearingHistory || this.pendingSessions.size) return;
    this.clearingHistory = true;
    this.clearError = '';
    this.sessionService.clearHistory().pipe(finalize(() => {
      this.clearingHistory = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: response => {
        if (!response.success) {
          this.clearError = 'Não foi possível limpar o histórico.';
          return;
        }
        dialog.close();
        this.clearStatus = 'Histórico limpo.';
        this.load();
      },
      error: () => { this.clearError = 'Não foi possível limpar o histórico.'; },
    });
  }

  private beginSessionUpdate(id: number): boolean {
    if (this.clearingHistory || !Number.isInteger(id) || id <= 0 || this.pendingSessions.has(id)) return false;
    this.publicationError = '';
    this.pendingSessions.add(id);
    return true;
  }

  private endSessionUpdate(id: number): void {
    this.pendingSessions.delete(id);
    this.cdr.markForCheck();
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
  @HostListener('document:keydown.escape')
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
  get totalTime(): string {
    const total = this.sessions.reduce((sum, s) => sum + (s?.duration || 0), 0);
    return this.formatDuration(total);
  }

  formatDuration(seconds: number): string {
    if (!seconds || seconds <= 0) return '—';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }

  playAgain(session: any): void {
    const id = session?.game?.id ?? session?.gameId;
    if (id) this.router.navigate(['/rooms', id]);
    else this.navigate('/library');
  }
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';
