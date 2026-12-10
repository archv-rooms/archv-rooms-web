import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../core/services/auth.service';
import { UserService } from '../core/services/user.service';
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
