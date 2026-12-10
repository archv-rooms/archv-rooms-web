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
  'Minimizar barra de preferências': ['Minimize preferences bar', 'Minimizar la barra de preferencias'],
  'Mover preferências com as setas': ['Move preferences with the arrow keys', 'Mover preferencias con las flechas'],
} as const;

@Component({
  selector: 'app-site-preferences',
  imports: [TranslatePipe, FloatingDragDirective],
  template: `
    @if (visibility.mode() !== 'hidden') {
    <div class="floating-preferences" appFloatingDrag #movement="appFloatingDrag"
      [dragOffset]="visibility.offset()" (dragOffsetChange)="visibility.setOffset($event)">
      <button type="button" class="drag-handle" (pointerdown)="movement.start($event)"
        (keydown)="movement.moveByKey($event)" [attr.aria-label]="'Mover preferências com as setas' | t"
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home">
        <span aria-hidden="true">✥</span>
      </button>
    <details #panel [open]="visibility.mode() === 'expanded'" (toggle)="syncDisclosure(panel)"
      (keydown.escape)="close(panel, summary, $event)">
      <summary #summary>{{ 'Preferências' | t }}</summary>
      <div class="panel">
        <button type="button" class="minimize" (click)="close(panel, summary, $event)">
          {{ 'Minimizar barra de preferências' | t }}
        </button>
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

  protected close(panel: HTMLDetailsElement, summary: HTMLElement, event: Event): void {
    if (!panel.open) return;
    event.stopPropagation();
    panel.open = false;
    this.visibility.setMode('minimized');
    summary.focus();
  }

  protected syncDisclosure(panel: HTMLDetailsElement): void {
    const next = panel.open ? 'expanded' : 'minimized';
    if (this.visibility.mode() !== 'hidden' && this.visibility.mode() !== next) this.visibility.setMode(next);
  }
}
