import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SupportLinkComponent } from '../support-link/support-link.component';
import { UserAvatarComponent } from '../user-avatar/user-avatar.component';

@Component({
  selector: 'app-header-actions',
  imports: [RouterLink, RouterLinkActive, TranslatePipe, SupportLinkComponent, UserAvatarComponent],
  host: { '[hidden]': 'authenticatedOnly() && !hasSession()' },
  template: `
    @if (!authenticatedOnly() || hasSession()) {
      <app-support-link />
    }
    @if (hasSession()) {
      <a class="notification-link" routerLink="/notifications" routerLinkActive="selected"
        [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page"
        [attr.aria-label]="('Notificações' | t) + (unread() ? ' (' + unread() + ')' : '')"
        [attr.title]="'Notificações' | t">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>
        </svg>
        @if (unread() > 0) {
          <span class="unread-badge" aria-hidden="true" [attr.data-count]="unread() > 99 ? '99+' : unread()"></span>
        }
      </a>
    }
    <ng-content select="[headerAccount]">
      @if (hasSession()) {
        <a class="profile-link" routerLink="/profile" [attr.aria-label]="'Perfil' | t">
          <span class="account-avatar" appUserAvatar account [fallback]="initial"></span>
          @if (showAccountName()) { <span class="account-name">{{ accountName }}</span> }
        </a>
      }
    </ng-content>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; flex: 0 0 auto; gap: 0.125rem; max-inline-size: 100%; }
    :host([hidden]) { display: none; }
    .profile-link {
      display: inline-flex;
      align-items: center;
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
      gap: .5rem;
      justify-content: center;
      padding-inline: .25rem;
      color: var(--appearance-text, #e8e6f3);
      text-decoration: none;
    }
    .profile-link:focus-visible {
      outline: 2px solid var(--appearance-accent, #b8a4fb);
      outline-offset: 2px;
    }
    .account-avatar {
      display: grid;
      place-items: center;
      inline-size: 1.75rem;
      block-size: 1.75rem;
      border: 1px solid var(--appearance-accent, #b8a4fb);
      background: var(--color-bg-panel, #211932);
      overflow: hidden;
    }
    .account-name { max-inline-size: 7rem; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
    @media (max-width: 560px) {
      .account-name { display: none; }
    }
    .notification-link {
      box-sizing: border-box;
      position: relative;
      display: grid;
      place-items: center;
      min-inline-size: 2.75rem;
      min-block-size: 2.75rem;
      color: var(--appearance-text, #e8e6f3);
      border: 2px solid transparent;
    }
    .notification-link svg { width: 20px; height: 20px; }
    .notification-link:hover, .notification-link.selected {
      border-color: var(--appearance-accent, #b8a4fb);
    }
    .notification-link.selected {
      color: #fff;
      background: var(--appearance-primary, #5b36a0);
    }
    .notification-link:focus-visible {
      outline: 2px solid var(--appearance-accent, #b8a4fb);
      outline-offset: 2px;
    }
    .unread-badge::before { content: attr(data-count); }
    .unread-badge {
      position: absolute;
      inset-block-start: 1px;
      inset-inline-end: 1px;
      min-inline-size: 1rem;
      padding-inline: 0.2rem;
      color: #211932;
      background: #fff;
      font-size: 0.625rem;
      line-height: 1rem;
      text-align: center;
    }
  `,
})
export class HeaderActionsComponent {
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly fetchedCount = signal(0);

  readonly authenticated = input<boolean>();
  readonly authenticatedOnly = input(false);
  readonly showAccountName = input(false);
  readonly unreadCount = input<number | null>(null);
  protected readonly hasSession = computed(() => this.authenticated() ?? this.auth.isAuthenticated());
  protected readonly unread = computed(() => this.unreadCount() ?? this.fetchedCount());
  protected get accountName(): string { return this.auth.getUserName(); }
  protected get initial(): string { return this.accountName.slice(0, 1).toUpperCase(); }

  constructor() {
    effect(onCleanup => {
      this.fetchedCount.set(0);
      if (!this.hasSession() || this.unreadCount() !== null) return;
      const request = this.notifications.getUnreadCount().subscribe({
        next: response => {
          const count = response.data?.count;
          if (response.success && Number.isSafeInteger(count) && count > 0) this.fetchedCount.set(count);
        },
        error: () => this.fetchedCount.set(0),
      });
      onCleanup(() => request.unsubscribe());
    });
  }
}
