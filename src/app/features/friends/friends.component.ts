import { SupportLinkComponent } from '../../shared/components/support-link/support-link.component';
import { MobileNavigationComponent } from '../../shared/components/mobile-navigation/mobile-navigation.component';
import { ChatViewportDirective } from '../../shared/chat-viewport.directive';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectorRef, Component, inject, OnInit, OnDestroy, signal, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { FriendService } from '../../core/services/friend.service';
import { ChatService, ChatMessage } from '../../core/services/chat.service';
import { NotificationService } from '../../core/services/notification.service';
import { FriendProfileModalComponent } from './friend-profile-modal/friend-profile-modal.component';
import { I18nService } from '../../core/i18n/i18n.service';

@Component({
  selector: 'app-friends',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, FriendProfileModalComponent, UserAvatarComponent, SupportLinkComponent, MobileNavigationComponent, ChatViewportDirective],
  templateUrl: './friends.component.html',
  styleUrls: ['./friends.component.scss']
})
export class FriendsComponent implements OnInit, OnDestroy {
  private friendService = inject(FriendService);
  private chatService = inject(ChatService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly i18n = inject(I18nService);

  @ViewChild('chatMessages') chatMessagesEl!: ElementRef;
  @ViewChild('chatPanel') private chatPanel?: ElementRef<HTMLElement>;

  isLoggedIn = false;
  userName = '';
  isAdmin = false;
  unreadCount = 0;
  menuOpen = false;

  jumpscareActive = false;
  jumpscareVideoUrl = '/videos/hihi.mp4';
  private jumpscareTimer: any;
  private eggClickCount = 0;
  private eggClickTimer: any;

  friends = signal<any[]>([]);
  pendingRequests = signal<any[]>([]);
  searchResults = signal<any[]>([]);
  friendsActivity = signal<any[]>([]);

  searchQuery = '';
  isLoadingFriends = signal(false);
  isLoadingPending = signal(false);
  isSearching = signal(false);
  isLoadingActivity = signal(false);
  feedbackMessage = signal('');
  feedbackType = signal<'success' | 'error'>('success');
  private feedbackTimer: any;

  // ── MODAL ──
  selectedFriend: any = null;

  // ── CHAT ──
  chatOpen = false;
  activeFriend: any = null;
  messages: ChatMessage[] = [];
  newMessage = '';
  isLoadingMessages = false;
  currentUserId: number | null = null;
  chatPinned = false;
  chatOffset = { x: 0, y: 0 };
  chatError = '';
  clearingChat = false;
  readonly deletingMessages = new Set<number>();
  private drag?: { pointer: number; x: number; y: number };
  private chatVersion = 0;
  private clearedThroughId = 0;
  private activeConversationId: number | null = null;
  private msgSubscription?: Subscription;

  // ── ACTIVITY POLLING ──
  private activityPollInterval: any;

  ngOnInit(): void {
    this.checkAuth();
    this.loadFriends();
    this.loadPending();
    this.loadFriendsActivity();
    this.loadUnreadCount();
    this.chatService.connect();

    this.activityPollInterval = setInterval(() => {
      this.loadFriendsActivity();
    }, 30000);
  }

  ngOnDestroy(): void {
    this.chatVersion++;
    clearTimeout(this.jumpscareTimer);
    clearTimeout(this.eggClickTimer);
    clearTimeout(this.feedbackTimer);
    clearInterval(this.activityPollInterval);
    this.msgSubscription?.unsubscribe();
    this.chatService.disconnect();
  }

  private checkAuth(): void {
    const token = localStorage.getItem('@archv:token');
    const user = JSON.parse(localStorage.getItem('@archv:user') || '{}');
    this.isLoggedIn = !!token;
    this.currentUserId = Number(user?.id ?? this.userIdFromToken(token)) || null;
    this.userName = user?.name?.trim() || 'Player 1';
    this.isAdmin = user?.role === 'admin';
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
  loadFriends(): void {
    this.isLoadingFriends.set(true);
    this.friendService.getFriends().subscribe({
      next: (res) => {
        if (res.success) this.friends.set(res.data);
        this.isLoadingFriends.set(false);
      },
      error: () => {
        this.showFeedback('Erro ao carregar amigos.', 'error');
        this.isLoadingFriends.set(false);
      }
    });
  }

  loadPending(): void {
    this.isLoadingPending.set(true);
    this.friendService.getPending().subscribe({
      next: (res) => {
        if (res.success) this.pendingRequests.set(res.data);
        this.isLoadingPending.set(false);
      },
      error: () => this.isLoadingPending.set(false)
    });
  }

  loadFriendsActivity(): void {
    this.isLoadingActivity.set(true);
    this.friendService.getFriendsActivity().subscribe({
      next: (res) => {
        this.friendsActivity.set(Array.isArray(res) ? res : (res.data || []));
        this.isLoadingActivity.set(false);
      },
      error: () => this.isLoadingActivity.set(false)
    });
  }

  private loadUnreadCount(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (res) => {
        if (res.success) this.unreadCount = res.data.count;
      }
    });
  }

  onSearch(): void {
    if (!this.searchQuery.trim()) {
      this.searchResults.set([]);
      return;
    }
    this.isSearching.set(true);
    this.friendService.searchUsers(this.searchQuery).subscribe({
      next: (res) => {
        if (res.success) this.searchResults.set(res.data);
        this.isSearching.set(false);
      },
      error: () => {
        this.showFeedback('Erro ao buscar usuários.', 'error');
        this.isSearching.set(false);
      }
    });
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.searchResults.set([]);
  }

  sendRequest(receiverId: number): void {
    this.friendService.sendRequest(receiverId).subscribe({
      next: (res) => {
        if (res.success) {
          this.showFeedback('Convite enviado!', 'success');
          this.searchResults.update(list =>
            list.map(u => u.id === receiverId ? { ...u, requestSent: true } : u)
          );
        }
      },
      error: (err) => {
        this.showFeedback(err?.error?.message || 'Erro ao enviar convite.', 'error');
      }
    });
  }

  respondRequest(friendshipId: number, status: 'accepted' | 'rejected'): void {
    this.friendService.respondRequest(friendshipId, status).subscribe({
      next: (res) => {
        if (res.success) {
          const msg = status === 'accepted' ? 'Amizade aceita!' : 'Convite recusado.';
          this.showFeedback(msg, 'success');
          this.pendingRequests.update(list => list.filter(r => r.id !== friendshipId));
          if (status === 'accepted') this.loadFriends();
        }
      },
      error: () => this.showFeedback('Erro ao responder convite.', 'error')
    });
  }

  removeFriend(friendshipId: number): void {
    if (!confirm('Remover este amigo?')) return;
    this.friendService.removeFriend(friendshipId).subscribe({
      next: (res) => {
        if (res.success) {
          this.showFeedback('Amigo removido.', 'success');
          this.friends.update(list => list.filter(f => f.friendshipId !== friendshipId));
          this.selectedFriend = null;
        }
      },
      error: () => this.showFeedback('Erro ao remover amigo.', 'error')
    });
  }

  showFeedback(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.feedbackTimer);
    this.feedbackMessage.set(message);
    this.feedbackType.set(type);
    this.feedbackTimer = setTimeout(() => this.feedbackMessage.set(''), 3000);
  }

  trackById = (_: number, item: any) => item?.id;

  // ── MODAL ──
  openProfile(user: any): void {
    if (!user) return;
    this.selectedFriend = user;
  }

  // ── ACTIVITY HELPERS ──
  get playingCount(): number {
    return this.friendsActivity().filter(a => a.status === 'playing').length;
  }

  timeSince(dateStr: string | null): string {
    if (!dateStr) return '';
    const diffMs = Date.now() - new Date(dateStr).getTime();
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 60) return `${minutes}min`;
    const hours = Math.floor(diffMs / 3600000);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    const weeks = Math.floor(days / 7);
    if (weeks < 4) return `${weeks}sem`;
    const months = Math.floor(days / 30);
    return `${months}mês${months > 1 ? 'es' : ''}`;
  }

  getFriendStatus(friendId: number): string {
    const activity = this.friendsActivity().find(a => a.user?.id === friendId);
    return activity?.status ?? 'inactive';
  }

  statusLabel(status: string): string {
    if (status === 'playing') return 'jogando agora';
    if (status === 'last_played') return 'jogou recentemente';
    return 'sem atividade';
  }

  // ── CHAT ──
  get activeFriendName(): string | undefined {
    const friend = this.activeFriend;
    if (!friend) return undefined;
    return friend.name?.trim() || this.messages.find(message =>
      message.senderId === friend.id && message.sender?.name?.trim()
    )?.sender.name.trim();
  }

  private userIdFromToken(token: string | null): unknown {
    try {
      const segment = token?.split('.')[1];
      return segment ? JSON.parse(atob(segment.replace(/-/g, '+').replace(/_/g, '/'))).id : null;
    } catch {
      return null;
    }
  }

  beginChatDrag(event: PointerEvent): void {
    if (this.chatPinned || event.button !== 0 || this.drag) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
  }

  moveChatDrag(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.moveChatBy(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
  }

  endChatDrag(event: PointerEvent): void {
    if (this.drag?.pointer === event.pointerId) this.drag = undefined;
  }

  moveChatWithKeyboard(event: KeyboardEvent): void {
    const steps: Record<string, readonly [number, number]> = {
      ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24],
    };
    const direction = steps[event.key];
    if (!direction || this.chatPinned) return;
    event.preventDefault();
    this.moveChatBy(direction[0], direction[1]);
  }

  resetChatPosition(): void {
    this.drag = undefined;
    this.chatPinned = false;
    this.chatOffset = { x: 0, y: 0 };
  }

  @HostListener('window:resize')
  keepChatInViewport(): void {
    if (this.chatOpen) this.moveChatBy(0, 0);
  }

  private moveChatBy(dx: number, dy: number): void {
    const rect = this.chatPanel?.nativeElement.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(Math.max(dx, 8 - rect.left), window.innerWidth - rect.right - 8);
    const y = Math.min(Math.max(dy, 8 - rect.top), window.innerHeight - rect.bottom - 8);
    this.chatOffset = { x: this.chatOffset.x + x, y: this.chatOffset.y + y };
  }

  openChat(friend: any): void {
    this.closeChat();
    const version = this.chatVersion;
    this.activeFriend = friend;
    this.chatOpen = true;
    this.messages = [];
    this.isLoadingMessages = true;

    this.chatService.getOrCreateDirectConversation(friend.id).subscribe({
      next: (res) => {
        if (version !== this.chatVersion) return;
        if (!res.success) {
          this.failChatLoad();
          return;
        }
        const convId = res.data.conversation.id;
        this.activeConversationId = convId;
        this.chatService.joinConversation(convId);

        this.msgSubscription?.unsubscribe();
        this.msgSubscription = this.chatService.onNewMessage().subscribe(msg => {
          if (msg && msg.conversationId === this.activeConversationId && msg.id > this.clearedThroughId &&
            !this.messages.some(message => message.id === msg.id)) {
            this.messages = [...this.messages, msg];
            this.scrollToBottom();
            this.cdr.markForCheck();
          }
        });

        this.chatService.getMessages(convId).subscribe({
          next: (r) => {
            if (version !== this.chatVersion) return;
            if (!r.success) {
              this.failChatLoad();
              return;
            }
            const messages = new Map(r.data.messages.map(message => [message.id, message]));
            for (const message of this.messages) messages.set(message.id, message);
            this.messages = Array.from(messages.values()).sort((first, second) => first.id - second.id);
            this.isLoadingMessages = false;
            this.scrollToBottom();
            this.cdr.markForCheck();
          },
          error: () => { if (version === this.chatVersion) this.failChatLoad(); }
        });
      },
      error: () => { if (version === this.chatVersion) this.failChatLoad(); }
    });
  }

  closeChat(): void {
    this.chatVersion++;
    this.drag = undefined;
    this.deletingMessages.clear();
    this.clearingChat = false;
    this.clearedThroughId = 0;
    this.chatError = '';
    if (this.activeConversationId !== null) {
      this.chatService.leaveConversation(this.activeConversationId);
    }
    this.msgSubscription?.unsubscribe();
    this.chatOpen = false;
    this.activeFriend = null;
    this.messages = [];
    this.newMessage = '';
    this.activeConversationId = null;
  }

  private failChatLoad(): void {
    this.isLoadingMessages = false;
    this.chatError = 'Não foi possível carregar a conversa.';
    this.cdr.markForCheck();
  }

  deleteChatMessage(message: ChatMessage): void {
    const conversationId = this.activeConversationId;
    if (!conversationId || message.conversationId !== conversationId || message.senderId !== this.currentUserId ||
      this.clearingChat || this.deletingMessages.has(message.id)) return;
    const version = this.chatVersion;
    this.chatError = '';
    this.deletingMessages.add(message.id);
    this.chatService.deleteMessage(conversationId, message.id).pipe(finalize(() => {
      if (version !== this.chatVersion) return;
      this.deletingMessages.delete(message.id);
      this.cdr.markForCheck();
    })).subscribe({
      next: (response) => {
        if (version !== this.chatVersion) return;
        if (response.success) this.messages = this.messages.filter(item => item.id !== message.id);
        else this.chatError = 'Não foi possível apagar a mensagem.';
      },
      error: () => { if (version === this.chatVersion) this.chatError = 'Não foi possível apagar a mensagem.'; },
    });
  }

  clearChat(): void {
    const conversationId = this.activeConversationId;
    if (!conversationId || this.clearingChat || this.deletingMessages.size ||
      !window.confirm(this.i18n.translate('Limpar esta conversa apenas para você?'))) return;
    const version = this.chatVersion;
    this.chatError = '';
    this.clearingChat = true;
    this.chatService.clearConversation(conversationId).pipe(finalize(() => {
      if (version !== this.chatVersion) return;
      this.clearingChat = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: (response) => {
        if (version !== this.chatVersion) return;
        const watermark = response.data?.clearedThroughMessageId;
        if (response.success && Number.isInteger(watermark) && watermark >= 0) {
          this.clearedThroughId = Math.max(watermark, this.clearedThroughId);
          this.messages = this.messages.filter(message => message.id > this.clearedThroughId);
        } else {
          this.chatError = 'Não foi possível limpar a conversa.';
        }
      },
      error: () => { if (version === this.chatVersion) this.chatError = 'Não foi possível limpar a conversa.'; },
    });
  }

  sendMessage(): void {
    const content = this.newMessage.trim();
    if (!content || !this.activeConversationId) return;
    this.newMessage = '';
    this.chatService.sendMessage(this.activeConversationId, content).subscribe({
      error: () => this.showFeedback('Erro ao enviar mensagem.', 'error')
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.chatMessagesEl?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 50);
  }
}
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';