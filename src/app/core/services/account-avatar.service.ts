import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { UserService } from './user.service';

@Injectable({ providedIn: 'root' })
export class AccountAvatarService {
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly photo = signal<string | null>(null);
  private session: string | null = null;
  private revision = 0;
  readonly avatar = this.photo.asReadonly();

  load(): void {
    const token = this.auth.getToken();
    if (!token || this.session === token) return;
    this.session = token;
    const cached = this.auth.getCachedAvatar();
    this.photo.set(cached ?? null);
    if (cached !== undefined) return;

    const revision = ++this.revision;
    this.users.getProfile().subscribe({
      next: (response) => {
        if (revision === this.revision) this.update(response.data.user.avatar ?? null, token);
      },
      error: () => {
        if (revision === this.revision && this.session === token) this.session = null;
      },
    });
  }

  update(avatar: string | null, token: string | null): void {
    if (!token || token !== this.auth.getToken()) return;
    this.revision++;
    this.session = token;
    this.photo.set(avatar);
  }
}
