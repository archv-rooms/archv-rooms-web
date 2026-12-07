import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '../core/i18n/i18n.service';
import { AuthService } from '../core/services/auth.service';
import { LeaderboardService } from '../core/services/leaderboard.service';
import { UserService } from '../core/services/user.service';
import { FriendProfileModalComponent } from '../features/friends/friend-profile-modal/friend-profile-modal.component';
import { NotificationsComponent } from '../features/notifications/notifications.component';

describe('User names in the interface', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(I18nService).setLanguage('pt-BR');
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    localStorage.removeItem('archv.language');
  });

  it('shows a friend’s display name and uses a neutral label if only a username is returned', () => {
    const fixture = TestBed.createComponent(FriendProfileModalComponent);
    const root = fixture.nativeElement as HTMLElement;
    const friend = { id: 72, name: 'Ana Maria', username: 'ana_72' };

    fixture.componentRef.setInput('friend', friend);
    fixture.detectChanges();
    expect(root.querySelector('h2')?.textContent).toBe('Ana Maria');
    expect(root.querySelector('.avatar > span')?.textContent).toBe('A');
    expect(root.textContent).not.toContain(friend.username);

    fixture.componentRef.setInput('friend', { id: friend.id, username: friend.username });
    fixture.detectChanges();
    expect(root.querySelector('h2')?.textContent).toBe('Nome indisponível');
    expect(root.textContent).not.toContain(friend.username);
  });

  it('keeps leaderboard identities keyed by username', () => {
    const leaderboard = TestBed.inject(LeaderboardService);
    const entries = [
      { user: { id: 72, name: 'Ana Maria', username: 'ana_72' } },
      { user: { id: 73, name: 'Rui Costa' } },
    ];

    for (const [endpoint, response] of [
      ['ranking', leaderboard.getRanking()],
      ['history', leaderboard.getHistory()],
    ] as const) {
      response.subscribe(result => expect(result.data.map(row => row.username)).toEqual(['ana_72', null]));
      http.expectOne(request => request.url.endsWith(`/leaderboard/${endpoint}`)).flush({ data: entries });
    }
  });

  it('renders friendship notifications without the username from legacy message text', () => {
    const fixture = TestBed.createComponent(NotificationsComponent);
    const root = fixture.nativeElement as HTMLElement;
    const createdAt = new Date().toISOString();
    fixture.detectChanges();

    http.expectOne(request => request.url.endsWith('/notifications')).flush({
      success: true,
      data: [
        { id: 1, type: 'friend_request', body: 'ana_72 quer ser seu amigo.', createdAt },
        { id: 2, type: 'friend_accepted', body: 'rui_73 aceitou seu convite.', data: { actorName: 'Rui Costa' }, createdAt },
      ],
    });
    fixture.detectChanges();

    expect(root.textContent).toContain('Alguém quer ser seu amigo.');
    expect(root.textContent).toContain('Rui Costa aceitou seu convite de amizade.');
    expect(root.textContent).not.toContain('ana_72');
    expect(root.textContent).not.toContain('rui_73');
  });

  it('only refreshes the display name for the account that sent the update', () => {
    const users = TestBed.inject(UserService);
    const auth = TestBed.inject(AuthService);
    const currentUser = { id: 72, name: 'Ana', username: 'ana_72' };
    localStorage.setItem('@archv:token', 'test-session-1');
    localStorage.setItem('@archv:user', JSON.stringify(currentUser));

    users.updateName('Ana Maria').subscribe();
    http.expectOne(request => request.url.endsWith('/user/name')).flush({ success: true, data: { name: 'Ana Maria' } });
    expect(auth.getUserName()).toBe('Ana Maria');

    users.updateName('Ana Costa').subscribe();
    localStorage.setItem('@archv:token', 'test-session-2');
    localStorage.setItem('@archv:user', JSON.stringify({ id: 73, name: 'Rui' }));
    http.expectOne(request => request.url.endsWith('/user/name')).flush({ success: true, data: { name: 'Ana Costa' } });
    expect(auth.getUserName()).toBe('Rui');
  });
});
