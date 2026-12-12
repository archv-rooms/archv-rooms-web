import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { environment } from '../../../environments/environments';

type Provider = 'google' | 'github';
type Identities = {
  identities: { provider: Provider; createdAt: string }[];
  pending: { provider: Provider } | null;
  canManage: boolean;
};
type Reply<T> = { success: boolean; data: T };

@Component({
  selector: 'app-linked-identities',
  imports: [TranslatePipe, FormsModule],
  templateUrl: './linked-identities.component.html',
  styles: [':host { display: block; } .identity-actions { display: flex; flex-wrap: wrap; gap: .5rem; } input { max-width: 100%; }'],
})
export class LinkedIdentitiesComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  private readonly api = environment.apiUrl + '/auth/identities';
  private state = '';
  protected readonly data = signal<Identities | null>(null);
  protected readonly error = signal('');
  protected readonly status = signal('');
  protected readonly busy = signal(false);
  protected readonly names = { google: 'Google', github: 'GitHub' };
  protected readonly providers: readonly Provider[] = ['google', 'github'];
  protected selected: Provider = 'google';
  protected password = '';

  ngOnInit() {
    this.state = new URLSearchParams(window.location.hash.slice(1)).get('oauthLink') || '';
    if (this.state) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    this.load();
  }

  protected connected(provider: Provider): boolean {
    return this.data()?.identities.some(identity => identity.provider === provider) ?? false;
  }

  protected start() {
    if (!this.password || this.busy()) return;
    const body = { provider: this.selected, password: this.takePassword() };
    this.send(this.http.post<Reply<{ authorizationUrl: string }>>(this.api + '/start', body), reply => {
      window.location.assign(reply.data.authorizationUrl);
    });
  }

  protected confirm() {
    this.send(this.http.post<Reply<unknown>>(this.api + '/confirm', { state: this.state }), () => {
      this.state = '';
      this.status.set('Identidade vinculada.');
      this.load();
    });
  }

  protected cancel() {
    this.state = '';
    this.load();
  }

  protected unlink(provider: Provider) {
    if (!this.password || this.busy()) return;
    this.send(this.http.delete<Reply<unknown>>(this.api + '/' + provider, {
      body: { password: this.takePassword() },
    }), () => {
      this.status.set('Identidade desvinculada.');
      this.load();
    });
  }

  private load() {
    this.http.get<Reply<Identities>>(this.api, { params: this.state ? { state: this.state } : {} })
      .pipe(takeUntilDestroyed(this.destroy)).subscribe({
        next: reply => {
          this.data.set(reply.data);
          if (this.state && !reply.data.pending) this.error.set('A confirmação expirou. Inicie uma nova vinculação.');
          const available = this.providers.find(provider => !this.connected(provider));
          if (available) this.selected = available;
        },
        error: (error: HttpErrorResponse) => {
          if (error.status !== 404) this.error.set('Não foi possível carregar as identidades.');
        },
      });
  }

  private takePassword() {
    const value = this.password;
    this.password = '';
    return value;
  }

  private send<T>(request: import('rxjs').Observable<Reply<T>>, success: (reply: Reply<T>) => void) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.status.set('');
    request.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: reply => {
        this.busy.set(false);
        success(reply);
      },
      error: (response: HttpErrorResponse) => {
        this.busy.set(false);
        const code = response.error?.code;
        if (code === 'INVALID_CURRENT_PASSWORD') this.error.set('Senha atual incorreta.');
        else if (code === 'OAUTH_INTENT_INVALID') this.error.set('A confirmação expirou. Inicie uma nova vinculação.');
        else if (code === 'OAUTH_IDENTITY_CONFLICT') this.error.set('Esta identidade já está vinculada ou foi alterada. Atualize a página.');
        else this.error.set('Não foi possível atualizar as identidades.');
      },
    });
  }
}
