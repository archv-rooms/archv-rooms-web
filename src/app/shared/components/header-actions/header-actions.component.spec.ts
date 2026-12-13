import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { AccountAvatarService } from '../../../core/services/account-avatar.service';
import { signal } from '@angular/core';
import { NotificationService } from '../../../core/services/notification.service';
import { HeaderActionsComponent } from './header-actions.component';

describe('HeaderActionsComponent', () => {
  const getUnreadCount = vi.fn(() => of({ success: true, data: { count: 3 } }));

  beforeEach(() => {
    getUnreadCount.mockClear();
    TestBed.configureTestingModule({
      imports: [HeaderActionsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { isAuthenticated: () => false, getUserName: () => 'Fixture player' } },
        { provide: AccountAvatarService, useValue: { avatar: signal(null), load: vi.fn() } },
        { provide: NotificationService, useValue: { getUnreadCount } },
      ],
    });
  });

  it('shows support to guests without querying private notifications', () => {
    const fixture = TestBed.createComponent(HeaderActionsComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('app-support-link a')).not.toBeNull();
    expect(root.querySelector('.notification-link')).toBeNull();
    expect(root.querySelector('.profile-link')).toBeNull();
    expect(getUnreadCount).not.toHaveBeenCalled();
  });

  it('loads the unread badge for an authenticated header and hides it after logout', () => {
    const fixture = TestBed.createComponent(HeaderActionsComponent);
    fixture.componentRef.setInput('authenticated', true);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.unread-badge')?.getAttribute('data-count')).toBe('3');
    expect(root.querySelector('.notification-link')?.nextElementSibling?.getAttribute('href')).toBe('/profile');
    expect(getUnreadCount).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('authenticated', false);
    fixture.detectChanges();
    expect(root.querySelector('.notification-link')).toBeNull();
  });

  it('uses the notifications page badge without making a duplicate request', () => {
    const fixture = TestBed.createComponent(HeaderActionsComponent);
    fixture.componentRef.setInput('authenticated', true);
    fixture.componentRef.setInput('unreadCount', 2);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.unread-badge')?.getAttribute('data-count')).toBe('2');
    expect(getUnreadCount).not.toHaveBeenCalled();
  });
});
