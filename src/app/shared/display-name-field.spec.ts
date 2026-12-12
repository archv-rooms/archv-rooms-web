import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environments';
import { AccountAvatarService } from '../core/services/account-avatar.service';
import { NotificationService } from '../core/services/notification.service';
import { AuthService } from '../core/services/auth.service';
import { UserProfile, UserService } from '../core/services/user.service';
import { RegisterComponent } from '../features/auth/register/register.component';
import { ProfileComponent } from '../features/profile/profile.component';

describe('Display name bounds', () => {
  const register = vi.fn().mockReturnValue(NEVER);
  const updateName = vi.fn().mockReturnValue(NEVER);
  const updateUsername = vi.fn();
  const account = {
    id: 7, name: 'Player', username: 'old_nick', email: 'player@example.test',
    createdAt: '2026-01-01T00:00:00Z', subscriptions: [],
  };

  beforeEach(() => {
    register.mockClear();
    updateName.mockClear();
    updateUsername.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { register } },
        { provide: UserService, useValue: { updateName, updateUsername } },
      ],
    });
  });

  it('normalizes pasted names and counts the exact value sent from registration', () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.componentInstance.registerForm.patchValue({
      username: 'player_01', email: 'player@example.test', password: 'example1',
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('#name')!;

    input.value = '  Ana   Maria  ';
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
    fixture.detectChanges();

    expect(input.value).toBe('Ana Maria ');
    expect(root.querySelector('#register-name-count')?.textContent).toMatch(/9\D+40/);
    expect(input.getAttribute('aria-describedby')).toBe('register-name-count');
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('Ana Maria');

    root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ana Maria', username: 'player_01' }));
  });

  it('enforces the existing registration minimum and the Unicode maximum', () => {
    const { registerForm } = TestBed.createComponent(RegisterComponent).componentInstance;
    const { name } = registerForm.controls;

    name.setValue(' 🎮🎮 ');
    expect(name.hasError('minlength')).toBe(true);
    name.setValue(` ${'🎮'.repeat(40)} `);
    expect(name.valid).toBe(true);
    name.setValue('🎮'.repeat(41));
    expect(name.hasError('maxlength')).toBe(true);
  });

  it('blocks invalid profile updates and sends the normalized name on save', () => {
    const profile = TestBed.createComponent(ProfileComponent).componentInstance;

    profile.displayName.setValue('   ');
    profile.saveProfile();
    expect(profile.displayName.hasError('required')).toBe(true);
    profile.displayName.setValue('A'.repeat(41));
    profile.saveProfile();
    expect(profile.displayName.hasError('maxlength')).toBe(true);
    expect(updateName).not.toHaveBeenCalled();

    profile.displayName.setValue('  Ó  ');
    expect(profile.displayNameCount).toBe(1);
    profile.saveProfile();
    expect(updateName).toHaveBeenCalledExactlyOnceWith('Ó');
  });

  it('validates and normalizes the nickname without changing the account ID or email', () => {
    const profile = TestBed.createComponent(ProfileComponent).componentInstance;
    profile.user = { ...account };
    profile.username.setValue('Inválido');
    profile.saveUsername();
    expect(updateUsername).not.toHaveBeenCalled();
    expect(profile.usernameError).toBeTruthy();

    updateUsername.mockReturnValue(of({ success: true, data: { username: 'new_nick' } }));
    profile.username.setValue('  New_NICK  ');
    profile.saveUsername();
    expect(updateUsername).toHaveBeenCalledExactlyOnceWith('new_nick');
    expect(profile.user).toMatchObject({ id: account.id, email: account.email, username: 'new_nick' });
    expect(profile.usernameSaved).toBe(true);
  });

  it('reports a conflict and keeps the previous nickname', () => {
    const profile = TestBed.createComponent(ProfileComponent).componentInstance;
    profile.user = { ...account };
    updateUsername.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Nick já em uso.' } })));
    profile.username.setValue('reserved');
    profile.saveUsername();
    expect(profile.usernameError).toBe('Nick já em uso.');
    expect(profile.user.username).toBe(account.username);
    expect(profile.savingUsername).toBe(false);
  });
});

describe('ProfileComponent account settings', () => {
  let http: HttpTestingController;
  const userUrl = `${environment.apiUrl}/user`;
  const profile: UserProfile = {
    id: 7, name: 'Pessoa Exemplo', username: 'pessoa_exemplo', email: 'pessoa@example.test',
    createdAt: '2026-01-01T12:00:00Z', subscriptions: [], bio: 'Bio anterior', bioPublic: false,
    avatar: 'https://example.test/original.png',
  };

  beforeEach(() => {
    localStorage.setItem('archv.language', 'pt-BR');
    localStorage.setItem('@archv:token', 'fixture-session');
    localStorage.setItem('@archv:user', JSON.stringify({ role: 'user', avatar: null }));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    http.verify();
  });

  async function openProfile() {
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    const root: HTMLElement = fixture.nativeElement;
    return { fixture, root, component: fixture.componentInstance };
  }

  async function openSettings() {
    const page = await openProfile();
    http.expectOne({ method: 'GET', url: `${userUrl}/profile` }).flush({ success: true, data: { user: { ...profile } } });
    page.root.querySelector<HTMLButtonElement>('#profile-tab-settings')!.click();
    page.fixture.detectChanges();
    http.expectOne({ method: 'GET', url: `${environment.apiUrl}/auth/identities` })
      .flush({}, { status: 404, statusText: 'Not Found' });
    return page;
  }

  it('keeps the loading state until the response and renders the profile after a retry', async () => {
    const { fixture, root, component } = await openProfile();
    expect(root.querySelector('.pf-state[aria-busy="true"]')).not.toBeNull();
    expect(root.querySelector('.pf-name')).toBeNull();
    const failed = http.expectOne({ method: 'GET', url: `${userUrl}/profile` });
    expect(failed.request.headers.get('Authorization')).toBe('Bearer fixture-session');
    failed.flush({ message: 'Perfil indisponível' }, { status: 503, statusText: 'Unavailable' });

    expect(root.querySelector('.pf-state')).toBeNull();
    expect(root.querySelector('.state-sub')?.textContent).toContain('Perfil indisponível');
    root.querySelector<HTMLButtonElement>('.state button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.pf-state')).not.toBeNull();

    http.expectOne({ method: 'GET', url: `${userUrl}/profile` }).flush({ success: true, data: { user: { ...profile } } });
    expect(root.querySelector('.pf-name')?.textContent).toBe(profile.name);
    expect(component.editForm).toEqual({ email: profile.email, bio: profile.bio, bioPublic: false });
    expect(root.querySelector('.state-sub')).toBeNull();
  });

  it('preserves the avatar after an upload error and updates it only on successful retry', async () => {
    const { root, component } = await openSettings();
    const update = vi.spyOn(TestBed.inject(AccountAvatarService), 'update');
    const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    const crop = () => {
      component.croppedBlob = new Blob(['fixture'], { type: 'image/jpeg' });
      component.applyCrop();
      expect(component.uploadingAvatar).toBe(true);
    };

    crop();
    const failed = http.expectOne({ method: 'PATCH', url: `${userUrl}/avatar-file` });
    expect(failed.request.body.get('avatar')).toMatchObject({ name: 'avatar.jpg', type: 'image/jpeg' });
    failed.flush({}, { status: 413, statusText: 'Payload Too Large' });
    expect(input.disabled).toBe(false);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('10 MB');
    expect(component.user?.avatar).toBe(profile.avatar);
    expect(update).not.toHaveBeenCalled();

    crop();
    const avatar = 'https://example.test/updated.jpg';
    http.expectOne({ method: 'PATCH', url: `${userUrl}/avatar-file` }).flush({ success: true, data: { avatar } });
    expect(input.disabled).toBe(false);
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Avatar atualizado');
    expect(component.user?.avatar).toBe(avatar);
    expect(update).toHaveBeenCalledWith(avatar, 'fixture-session');
  });

  it('shows bio saving and error states, preserves the draft and applies the saved response', async () => {
    const { fixture, root, component } = await openSettings();
    const textarea = root.querySelector<HTMLTextAreaElement>('textarea[maxlength="160"]')!;
    const save = [...root.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.includes('Salvar bio'))!;
    textarea.value = '  Minha nova bio  ';
    textarea.dispatchEvent(new Event('input'));
    root.querySelector<HTMLButtonElement>('button[aria-label="Bio pública"]')!.click();
    save.click();
    fixture.detectChanges();
    expect(save.disabled).toBe(true);

    const failed = http.expectOne({ method: 'PATCH', url: `${userUrl}/bio` });
    expect(failed.request.body).toEqual({ bio: '  Minha nova bio  ', bioPublic: true });
    failed.flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(save.disabled).toBe(false);
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Erro ao salvar a bio');
    expect(textarea.value).toBe('  Minha nova bio  ');
    expect(component.user?.bio).toBe(profile.bio);

    save.click();
    fixture.detectChanges();
    expect(save.disabled).toBe(true);
    http.expectOne({ method: 'PATCH', url: `${userUrl}/bio` }).flush({ success: true, data: { bio: 'Minha nova bio', bioPublic: true } });
    fixture.detectChanges();
    expect(save.disabled).toBe(false);
    expect(root.querySelector('[role="status"]')?.textContent).toContain('Bio atualizada');
    expect(component.user).toMatchObject({ bio: 'Minha nova bio', bioPublic: true });
  });
});
