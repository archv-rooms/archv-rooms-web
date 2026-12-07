import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SitePreferencesComponent } from './site-preferences.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppearanceService } from '../../../core/services/appearance.service';

describe('Site preferences', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [SitePreferencesComponent],
    providers: [provideRouter([])],
  }));

  afterEach(() => {
    TestBed.inject(I18nService).setLanguage('pt-BR');
    TestBed.inject(AppearanceService).setPreference('system');
    localStorage.removeItem('archv.preferences-bar:guest');
  });

  it('changes the language and colour scheme from labelled native controls', () => {
    const fixture = TestBed.createComponent(SitePreferencesComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const language = root.querySelector<HTMLSelectElement>('#website-language')!;
    const appearance = root.querySelector<HTMLSelectElement>('#website-appearance')!;
    expect(language.labels?.length).toBe(1);
    expect(appearance.labels?.length).toBe(1);

    language.value = 'es';
    language.dispatchEvent(new Event('change'));
    appearance.value = 'light';
    appearance.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(document.documentElement.lang).toBe('es');
    expect(document.documentElement.getAttribute('data-color-scheme')).toBe('light');
    expect(root.querySelector('summary')?.textContent).toContain('Preferencias');
  });

  it('returns focus to the disclosure when Escape closes preferences', () => {
    const fixture = TestBed.createComponent(SitePreferencesComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const details = root.querySelector<HTMLDetailsElement>('details')!;
    const summary = root.querySelector<HTMLElement>('summary')!;
    details.open = true;
    details.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
  });
});
