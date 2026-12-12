import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environments';
import { NotificationService } from '../../core/services/notification.service';
import { HistoryComponent } from './history.component';

describe('HistoryComponent loading', () => {
  let http: HttpTestingController;
  const historyUrl = `${environment.apiUrl}/sessions/history`;

  beforeEach(() => {
    localStorage.setItem('archv.language', 'pt-BR');
    localStorage.setItem('@archv:token', 'fixture-session');
    localStorage.setItem('@archv:user', JSON.stringify({ role: 'user', avatar: null }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: NotificationService, useValue: { getUnreadCount: () => of({ success: true, data: { count: 0 } }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('archv.language');
    localStorage.removeItem('@archv:token');
    localStorage.removeItem('@archv:user');
    http.verify();
  });

  it('shows loading and renders the completed sessions after a retry', () => {
    const fixture = TestBed.createComponent(HistoryComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.skel[aria-busy="true"]')).not.toBeNull();
    const failed = http.expectOne({ method: 'GET', url: historyUrl });
    expect(failed.request.headers.get('Authorization')).toBe('Bearer fixture-session');
    failed.flush({}, { status: 503, statusText: 'Unavailable' });
    expect(root.querySelector('.skel')).toBeNull();
    expect(root.querySelector('.session')).toBeNull();

    const alert = root.querySelector('[role="alert"]')!;
    alert.querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.skel')).not.toBeNull();
    expect(root.querySelector('[role="alert"]')).toBeNull();

    http.expectOne({ method: 'GET', url: historyUrl }).flush({
      success: true,
      data: {
        sessions: [{
          id: 7, duration: 120, startedAt: '2026-01-01T12:00:00Z',
          visibility: 'private', featured: false, game: { id: 4, title: 'Jogo fictício' },
        }],
      },
    });
    expect(root.querySelector('.session')?.textContent).toContain('Jogo fictício');
    expect(root.querySelector('.skel')).toBeNull();
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('renders the empty state after a successful response without sessions', () => {
    const fixture = TestBed.createComponent(HistoryComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    http.expectOne({ method: 'GET', url: historyUrl }).flush({ success: true, data: { sessions: [] } });
    expect(root.querySelector('.state')?.textContent).toContain('Nenhuma');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector('.skel')).toBeNull();
  });
});
