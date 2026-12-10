import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { Component, inject, OnInit, OnDestroy, signal, computed, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { NotificationService } from '../../core/services/notification.service';
import { FriendService } from '../../core/services/friend.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [TranslatePipe, CommonModule, UserAvatarComponent, HeaderActionsComponent, MobileNavigationComponent],
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.scss']
})
export class NotificationsComponent implements OnInit, OnDestroy {
  private notificationService = inject(NotificationService);
  private friendService = inject(FriendService);
  private router = inject(Router);

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  notifications = signal<any[]>([]);
  isLoading = signal(false);
  loadError = signal(false);
  respondingId = signal<number | null>(null);
  activeFilter = signal<'all' | 'unread'>('all');

  feedbackMessage = signal('');
  feedbackType = signal<'success' | 'error'>('success');
  private feedbackTimer: any;

  private readonly knownTypes = ['friend_request', 'friend_accepted', 'activity', 'challenge'];

  unreadCount = computed(() => this.notifications().filter(n => !n.read).length);

  filteredNotifications = computed(() => {
    const all = this.notifications();
    return this.activeFilter() === 'unread' ? all.filter(n => !n.read) : all;
  });

  groupedNotifications = computed(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const groups: Record<string, any[]> = { hoje: [], ontem: [], anteriores: [] };

    for (const n of this.filteredNotifications()) {
      const d = new Date(n.createdAt);
      d.setHours(0, 0, 0, 0);
      if (d.getTime() === today.getTime()) groups['hoje'].push(n);
      else if (d.getTime() === yesterday.getTime()) groups['ontem'].push(n);
      else groups['anteriores'].push(n);
    }

    return [
      { label: 'hoje', items: groups['hoje'] },
      { label: 'ontem', items: groups['ontem'] },
      { label: 'anteriores', items: groups['anteriores'] },
    ].filter(g => g.items.length > 0);
  });

  ngOnInit(): void {
    this.checkAuth();
    this.loadNotifications();
  }

  ngOnDestroy(): void {
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearTimeout(this.feedbackTimer);
  }

  private checkAuth(): void {
    const token = localStorage.getItem('@archv:token');
    this.isLoggedIn = !!token;
    try {
      const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
      this.userName = user?.name?.trim() || 'Player 1';
      this.isAdmin = user?.role === 'admin';
    } catch {
      this.userName = '';
    }
  }

  logout(): void {
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    this.isLoggedIn = false;
    this.userName = '';
    this.isAdmin = false;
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
  loadNotifications(): void {
    this.isLoading.set(true);
    this.loadError.set(false);
    this.notificationService.getNotifications().subscribe({
      next: (res) => {
        if (res.success) this.notifications.set(res.data);
        else this.loadError.set(true);
        this.isLoading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.isLoading.set(false);
      }
    });
  }

  setFilter(filter: 'all' | 'unread'): void {
    this.activeFilter.set(filter);
  }

  markAsRead(n: any): void {
    if (!n || n.read) return;
    this.notificationService.markAsRead(n.id).subscribe({
      next: () => {
        this.notifications.update(list =>
          list.map(item => item.id === n.id ? { ...item, read: true } : item)
        );
      }
    });
  }

  onCardEnter(e: Event, n: any): void {
    if (e.target === e.currentTarget) this.markAsRead(n);
  }

  markAllAsRead(): void {
    this.notificationService.markAllAsRead().subscribe({
      next: () => {
        this.notifications.update(list => list.map(n => ({ ...n, read: true })));
        this.showFeedback('Todas marcadas como lidas.', 'success');
      },
      error: () => this.showFeedback('Erro ao marcar como lidas.', 'error')
    });
  }

  deleteNotification(id: number): void {
    this.notificationService.deleteNotification(id).subscribe({
      next: () => {
        this.notifications.update(list => list.filter(n => n.id !== id));
      },
      error: () => this.showFeedback('Erro ao remover notificação.', 'error')
    });
  }

  respondFriendRequest(n: any, status: 'accepted' | 'rejected'): void {
    const friendshipId = n.data?.friendshipId;
    if (!friendshipId || this.respondingId() !== null) return;

    this.respondingId.set(n.id);
    this.friendService.respondRequest(friendshipId, status).subscribe({
      next: () => {
        const msg = status === 'accepted' ? 'Amizade aceita!' : 'Convite recusado.';
        this.showFeedback(msg, 'success');
        this.notifications.update(list =>
          list.map(item => item.id === n.id ? { ...item, read: true, _responded: true } : item)
        );
        this.respondingId.set(null);
      },
      error: () => {
        this.showFeedback('Erro ao responder convite.', 'error');
        this.respondingId.set(null);
      }
    });
  }

  showFeedback(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.feedbackTimer);
    this.feedbackMessage.set(message);
    this.feedbackType.set(type);
    this.feedbackTimer = setTimeout(() => this.feedbackMessage.set(''), 3000);
  }

  // ── Helpers de template ──
  isKnownType(type: string): boolean {
    return this.knownTypes.includes(type);
  }

  iconClass(type: string): string {
    if (type === 'friend_request' || type === 'friend_accepted') return 'ico--friend';
    if (type === 'activity') return 'ico--activity';
    if (type === 'challenge') return 'ico--challenge';
    return 'ico--other';
  }

  trackById = (_: number, item: any) => item?.id;
  trackGroup = (_: number, g: { label: string }) => g.label;
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';