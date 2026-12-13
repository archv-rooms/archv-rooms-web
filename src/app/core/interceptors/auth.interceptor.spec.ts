import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environments';
import { AuthService } from '../services/auth.service';
import { UserService } from '../services/user.service';
import { authInterceptor } from './auth.interceptor';

describe('Email change authentication', () => {
  const endpoint = `${environment.apiUrl}/user/email/request`;
  const logout = vi.fn();
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logout.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: AuthService, useValue: { getToken: () => 'fixture-session', logout } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  it.each([
    { code: 'INVALID_CURRENT_PASSWORD', message: 'Incorrect current password' },
    { message: 'Senha atual incorreta.' },
  ])('returns the password error to the form and allows a retry (%j)', body => {
    const users = TestBed.inject(UserService);
    const onError = vi.fn();
    users.requestEmailChange('novo@example.test', 'wrong-fixture').subscribe({ error: onError });
    const failure = http.expectOne({ method: 'POST', url: endpoint });
    expect(failure.request.headers.get('Authorization')).toBe('Bearer fixture-session');
    failure.flush(body, { status: 401, statusText: 'Unauthorized' });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ error: body }));
    expect(logout).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    const onSuccess = vi.fn();
    users.requestEmailChange('novo@example.test', 'correct-fixture').subscribe(onSuccess);
    http.expectOne({ method: 'POST', url: endpoint }).flush({
      success: true, data: { pendingEmail: 'novo@example.test' },
    });
    expect(onSuccess).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
  });

  it.each(['Token inválido.', 'Unauthorized'])('still logs out an invalid session (%s)', message => {
    TestBed.inject(UserService).requestEmailChange('novo@example.test', 'fixture').subscribe({ error: () => {} });
    http.expectOne(endpoint).flush({ message }, { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('preserves the session conflict redirect', () => {
    TestBed.inject(UserService).requestEmailChange('novo@example.test', 'fixture').subscribe({ error: () => {} });
    http.expectOne(endpoint).flush({ message: 'SESSION_CONFLICT' }, { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'session_conflict' } });
  });

  it('does not exempt a password error on a request outside the email change form', () => {
    const profile = `${environment.apiUrl}/user/profile`;
    TestBed.inject(HttpClient).get(profile).subscribe({ error: () => {} });
    http.expectOne(profile).flush({ message: 'Senha atual incorreta.' }, { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
