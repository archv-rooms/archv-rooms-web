import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environments';
import { I18nService, Language } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';
import { AccountAvatarService } from '../../core/services/account-avatar.service';
import { NotificationService } from '../../core/services/notification.service';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { ConfirmEmailChangeComponent } from './confirm-email-change.component';

describe('ConfirmEmailChangeComponent', () => {
  const endpoint = `${environment.apiUrl}/user/email/confirm`;
  let http: HttpTestingController;

  function open(token: string | null, language: Language = 'pt-BR', signedIn = false) {
    localStorage.setItem('archv.language', language);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(token ? { token } : {}) } } },
        { provide: AuthService, useValue: { isAuthenticated: () => signedIn, getUserName: () => 'Fixture' } },
        { provide: AccountAvatarService, useValue: { avatar: signal(null), load: vi.fn() } },
        { provide: NotificationService, useValue: { getUnreadCount: () => of({ success: true, data: { count: 0 } }) } },
      ],
    });
    TestBed.inject(I18nService).setLanguage(language);
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ConfirmEmailChangeComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    return { fixture, root };
  }

  afterEach(() => {
    http.verify();
    localStorage.removeItem('archv.language');
    vi.useRealTimers();
  });

  it.each([
    ['pt-BR', 'Confirmando novo e-mail…', 'E-mail alterado com sucesso'],
    ['en', 'Confirming your new email…', 'Email address updated'],
    ['es', 'Confirmando tu nuevo correo…', 'Correo electrónico actualizado'],
  ] as const)('renders loading and success in %s without manual change detection', async (language, loading, success) => {
    const { fixture, root } = open('fixture-token', language);
    expect(root.querySelector('[role="status"]')?.textContent).toContain(loading);
    expect(root.querySelector('.confirmation-action')).toBeNull();
    const request = http.expectOne({ method: 'POST', url: endpoint });
    expect(request.request.body).toEqual({ token: 'fixture-token' });
    request.flush({ success: true, data: { email: 'new@example.test' } });
    await fixture.whenStable();
    expect(root.querySelector('[role="status"]')?.textContent).toContain(success);
    expect(root.querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
    expect(root.querySelector('.confirmation-action')?.getAttribute('href')).toBe('/login');
  });

  it('shows an invalid-link error without contacting the API if the token is missing', () => {
    const { root } = open(null, 'pt-BR', true);
    http.expectNone(endpoint);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Link inválido ou expirado');
    expect(root.querySelector('.confirmation-action')?.getAttribute('href')).toBe('/profile');
  });

  it('renders an expired link error after the HTTP response', async () => {
    const { fixture, root } = open('fixture-expired', 'es');
    http.expectOne(endpoint).flush({}, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Enlace no válido o caducado');
    expect(root.querySelector('.confirmation-spinner')).toBeNull();
  });

  it('shows a connection failure separately from an invalid link', async () => {
    const { fixture, root } = open('fixture-link', 'en');
    http.expectOne(endpoint).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Confirmation could not be verified');
    expect(root.querySelector('.confirmation-spinner')).toBeNull();
  });

  it('times out an unanswered confirmation request', () => {
    vi.useFakeTimers();
    const { fixture, root } = open('fixture-link');
    const request = http.expectOne(endpoint);
    vi.advanceTimersByTime(15000);
    fixture.changeDetectorRef.detectChanges();
    expect(request.cancelled).toBe(true);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('A confirmação não pôde ser verificada');
  });

  it('shows an error if confirmation returns an empty response', async () => {
    const { fixture, root } = open('fixture-token');
    http.expectOne(endpoint).flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Não foi possível confirmar o e-mail');
    expect(root.querySelector('.confirmation-spinner')).toBeNull();
  });
});
