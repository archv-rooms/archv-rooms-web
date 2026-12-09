import { Component, inject } from '@angular/core';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { PreferencesBarService } from '../../../core/services/preferences-bar.service';

@Component({
  selector: 'app-preferences-bar-setting',
  imports: [TranslatePipe],
  template: `
    <label for="preferences-bar-mode">{{ 'Barra de preferências' | t }}</label>
    <select id="preferences-bar-mode" [value]="preferences.mode()" (change)="changeMode($event)">
      <option value="expanded">{{ 'Aberta' | t }}</option>
      <option value="minimized">{{ 'Minimizada' | t }}</option>
      <option value="hidden">{{ 'Oculta' | t }}</option>
    </select>
  `,
  styles: `
    :host { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; }
    select { min-height: 44px; font: inherit; color: inherit; padding-inline: 0.5rem;
      background: var(--color-bg-panel, #211932); border: 1px solid var(--color-border-glow, #7567aa); }
  `,
})
export class PreferencesBarSettingComponent {
  protected readonly preferences = inject(PreferencesBarService);

  constructor() {
    inject(I18nService).registerMessages({
      'Barra de preferências': ['Preferences bar', 'Barra de preferencias'],
      'Aberta': ['Open', 'Abierta'],
      'Minimizada': ['Minimized', 'Minimizada'],
      'Oculta': ['Hidden', 'Oculta'],
    });
  }

  protected changeMode(event: Event): void {
    const mode = (event.target as HTMLSelectElement).value;
    if (mode === 'expanded' || mode === 'minimized' || mode === 'hidden') this.preferences.setMode(mode);
  }
}
