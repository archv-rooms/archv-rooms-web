import { booleanAttribute, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { environment } from '../../../../environments/environments';
import { AccountAvatarService } from '../../../core/services/account-avatar.service';

@Component({
  selector: '[appUserAvatar]',
  host: { 'aria-hidden': 'true' },
  template: `
    @if (photo(); as url) {
      <img [src]="url" alt="" (error)="failed.set(url)">
    } @else {
      {{ fallback() || '?' }}
    }
  `,
  styles: `img { display: block; width: 100%; height: 100%; min-width: 0; object-fit: cover; }`,
})
export class UserAvatarComponent implements OnInit {
  readonly account = input(false, { transform: booleanAttribute });
  readonly source = input<string | null | undefined>();
  readonly fallback = input('');
  protected readonly failed = signal('');
  private readonly accountAvatar = inject(AccountAvatarService);

  protected readonly photo = computed(() => {
    const source = this.source()?.trim() || (this.account() ? this.accountAvatar.avatar()?.trim() : '');
    if (!source) return '';
    try {
      const url = new URL(
        source.startsWith('/') && !source.startsWith('//') ? source.slice(1) : source,
        `${environment.apiUrl}/`,
      );
      return ['http:', 'https:'].includes(url.protocol) && url.href !== this.failed() ? url.href : '';
    } catch {
      return '';
    }
  });

  ngOnInit(): void {
    if (this.account()) this.accountAvatar.load();
  }
}
