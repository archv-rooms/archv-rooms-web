import { Component, inject } from '@angular/core';
import { I18nService, type Language } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AppearanceService, type AppearancePreference } from '../../../core/services/appearance.service';

const messages = {
  'Preferências': ['Preferences', 'Preferencias'],
  'Idioma': ['Language', 'Idioma'],
  'Aparência': ['Appearance', 'Apariencia'],
  'Sistema': ['System', 'Sistema'],
  'Claro': ['Light', 'Claro'],
  'Escuro': ['Dark', 'Oscuro'],
} as const;

@Component({
  selector: 'app-site-preferences',
  imports: [TranslatePipe],
  template: `
    <details #panel (keydown.escape)="close(panel, summary, $event)">
      <summary #summary>{{ 'Preferências' | t }}</summary>
      <div class="panel">
        <label for="website-language">{{ 'Idioma' | t }}</label>
        <select id="website-language" [value]="i18n.language()" (change)="setLanguage($event)">
          <option value="pt-BR" lang="pt-BR">Português (Brasil)</option>
          <option value="en" lang="en">English</option>
          <option value="es" lang="es">Español</option>
        </select>
        <fieldset class="appearance">
          <legend>{{ 'Aparência' | t }}</legend>
          <div class="appearance-options">
            @for (option of appearanceOptions; track option.value) {
              <label class="appearance-option">
                <input type="radio" name="website-appearance" [value]="option.value"
                  [checked]="appearance.preference() === option.value" (change)="setAppearance(option.value)">
                <span><span aria-hidden="true">{{ option.icon }}</span>{{ option.label | t }}</span>
              </label>
            }
          </div>
        </fieldset>
      </div>
    </details>
  `,
  styleUrl: './site-preferences.component.css',
})
export class SitePreferencesComponent {
  protected readonly i18n = inject(I18nService);
  protected readonly appearance = inject(AppearanceService);
  protected readonly appearanceOptions = [
    { value: 'system', label: 'Sistema', icon: '▣' },
    { value: 'light', label: 'Claro', icon: '☀' },
    { value: 'dark', label: 'Escuro', icon: '☾' },
  ] as const;

  constructor() {
    this.i18n.registerMessages(messages);
  }

  protected setLanguage(event: Event): void {
    this.i18n.setLanguage((event.target as HTMLSelectElement).value as Language);
  }

  protected setAppearance(preference: AppearancePreference): void {
    this.appearance.setPreference(preference);
  }

  protected close(panel: HTMLDetailsElement, summary: HTMLElement, event: Event): void {
    if (!panel.open) return;
    event.stopPropagation();
    panel.open = false;
    summary.focus();
  }
}
