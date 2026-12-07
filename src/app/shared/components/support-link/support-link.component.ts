import { Component } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-support-link',
  imports: [TranslatePipe],
  template: `
    <a class="support-btn" href="https://mail.google.com/mail/?view=cm&amp;to=contatoarchvrooms@gmail.com&amp;su=Suporte%20-%20Archv.Rooms"
      target="_blank" rel="noopener noreferrer" [attr.aria-label]="'Falar com suporte (abre em nova aba)' | t">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
      <span>{{ 'suporte' | t }}</span>
    </a>
  `,
  styles: `
    :host { display: inline-flex; flex: 0 0 auto; }
    a { min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center;
      gap: 0.4rem; padding-inline: 0.5rem; color: inherit; text-decoration: none; }
    a:hover, a:focus-visible { color: var(--color-primary, #b8a4fb); }
    svg { width: 18px; height: 18px; }
    @media (max-width: 860px) { a > span { display: none; } }
  `,
})
export class SupportLinkComponent {}
