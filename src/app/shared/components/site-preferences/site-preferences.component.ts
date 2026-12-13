import { Component, inject } from '@angular/core';
import { I18nService, type Language } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { AppearanceService, type AppearancePreference } from '../../../core/services/appearance.service';
import { PreferencesBarService } from '../../../core/services/preferences-bar.service';
import { FloatingDragDirective } from '../../floating-drag.directive';

const messages = {
  'Preferências': ['Preferences', 'Preferencias'],
  'Idioma': ['Language', 'Idioma'],
  'Aparência': ['Appearance', 'Apariencia'],
  'Sistema': ['System', 'Sistema'],
  'Claro': ['Light', 'Claro'],
  'Escuro': ['Dark', 'Oscuro'],
  'Mover preferências com as setas': ['Move preferences with the arrow keys', 'Mover preferencias con las flechas'],
} as const;

@Component({
  selector: 'app-site-preferences',
  imports: [TranslatePipe, FloatingDragDirective],
  template: `
    @if (visibility.mode() !== 'hidden') {
    <div class="floating-preferences" appFloatingDrag #movement="appFloatingDrag"
      [dragOffset]="visibility.offset()" (dragOffsetChange)="visibility.setOffset($event)"
      (keydown.escape)="close(toggle, $event)">
      <button #toggle type="button" class="preferences-toggle"
        [class.compact]="visibility.mode() === 'minimized'"
        [attr.aria-expanded]="visibility.mode() === 'expanded'"
        [attr.aria-label]="'Preferências' | t"
        [attr.aria-description]="'Mover preferências com as setas' | t"
        aria-controls="site-preferences-panel" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home"
        (pointerdown)="movement.start($event, true)" (keydown)="movement.moveByKey($event)"
        (pointerup)="movement.endedWithTap($event) && toggleDisclosure()"
        (click)="$event.detail === 0 && toggleDisclosure()">
        <span aria-hidden="true">☷</span>
        @if (visibility.mode() === 'expanded') {
          <span>{{ 'Preferências' | t }}</span>
        }
      </button>
      <div id="site-preferences-panel" class="panel" [hidden]="visibility.mode() !== 'expanded'">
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
    </div>
    }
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
  protected readonly visibility = inject(PreferencesBarService);

  constructor() {
    this.i18n.registerMessages(messages);
  }

  protected setLanguage(event: Event): void {
    this.i18n.setLanguage((event.target as HTMLSelectElement).value as Language);
  }

  protected setAppearance(preference: AppearancePreference): void {
    this.appearance.setPreference(preference);
  }

  protected close(toggle: HTMLButtonElement, event: Event): void {
    if (this.visibility.mode() !== 'expanded') return;
    event.stopPropagation();
    this.visibility.setMode('minimized');
    toggle.focus();
  }

  protected toggleDisclosure(): void {
    this.visibility.setMode(this.visibility.mode() === 'expanded' ? 'minimized' : 'expanded');
  }
}
