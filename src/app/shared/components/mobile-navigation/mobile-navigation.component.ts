import { Component, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-mobile-navigation',
  imports: [RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <details #menu (keydown.escape)="close(menu, summary)">
      <summary #summary [class.compact-menu]="includeMultiplayer()" [attr.aria-label]="includeMultiplayer() ? ('Menu' | t) : null">
        <span aria-hidden="true">☰</span>
        @if (includeMultiplayer()) { <span class="menu-label">{{ 'Menu' | t }}</span> }
        @else { {{ 'Menu' | t }} }
      </summary>
      <nav [attr.aria-label]="'Menu' | t">
        @for (link of links; track link.path) {
          @if ((!link.auth || authenticated) && (link.path !== '/multiplayer' || includeMultiplayer())) {
            <a [routerLink]="link.path" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="menu.open = false">
              {{ link.label | t }}
            </a>
          }
        }
        @if (admin) {
          <a routerLink="/admin" routerLinkActive="active" ariaCurrentWhenActive="page" (click)="menu.open = false">{{ 'Admin' | t }}</a>
        }
      </nav>
    </details>
  `,
  styles: `
    :host { display: none; }
    @media (max-width: 1024px) {
      :host { display: block; flex: 0 0 auto; position: relative; z-index: 45; }
      summary, a { box-sizing: border-box; min-block-size: 44px; min-inline-size: 44px; display: flex;
        align-items: center; gap: 0.375rem; color: inherit; padding-inline: 0.625rem; text-decoration: none; }
      summary { cursor: pointer; list-style: none; }
      summary::-webkit-details-marker { display: none; }
      nav { position: absolute; inset-block-start: 100%; inset-inline-start: 0; min-inline-size: 12rem;
        max-inline-size: calc(100vw - 2rem - env(safe-area-inset-left) - env(safe-area-inset-right));
        max-block-size: calc(100dvh - 5rem - env(safe-area-inset-top) - env(safe-area-inset-bottom));
        overflow: auto; overscroll-behavior: contain; padding: 0.25rem; color: var(--color-text, #e8e6f3);
        background: var(--color-bg-panel, #211932); border: 1px solid var(--color-border-glow, #7567aa); }
      a.active { background: var(--color-primary, #5d4c92); color: var(--color-on-primary, #110b20); }
      :where(a, summary):focus-visible { outline: 2px solid var(--color-primary, #b8a4fb); outline-offset: -2px; }
    }
    @media (max-width: 360px) {
      .compact-menu { justify-content: center; }
      .compact-menu .menu-label { display: none; }
    }
  `,
})
export class MobileNavigationComponent {
  readonly includeMultiplayer = input(false);
  private readonly auth = inject(AuthService);
  protected readonly links = [
    { path: '/home', label: 'Home' },
    { path: '/library', label: 'Biblioteca' },
    { path: '/multiplayer', label: 'Multiplayer', auth: true },
    { path: '/pricing', label: 'Planos' },
    { path: '/donate', label: 'Apoiar' },
    { path: '/leaderboard', label: 'Leaderboard', auth: true },
    { path: '/profile', label: 'Perfil', auth: true },
    { path: '/friends', label: 'Amigos', auth: true },
    { path: '/history', label: 'Histórico', auth: true },
    { path: '/notifications', label: 'Notificações', auth: true },
  ];

  protected get authenticated(): boolean { return !!this.auth.getToken(); }
  protected get admin(): boolean { return this.authenticated && this.auth.isAdmin(); }

  protected close(menu: HTMLDetailsElement, summary: HTMLElement): void {
    if (menu.open) {
      menu.open = false;
      summary.focus();
    }
  }
}
