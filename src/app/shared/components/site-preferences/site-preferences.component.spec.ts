import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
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
    localStorage.removeItem('archv.preferences-bar:guest:position');
  });

  it('changes the language and colour scheme from labelled native controls', () => {
    TestBed.inject(I18nService).setLanguage('pt-BR');
    const fixture = TestBed.createComponent(SitePreferencesComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.preferences-toggle')!.click();
    fixture.detectChanges();
    const language = root.querySelector<HTMLSelectElement>('#website-language')!;
    const appearance = root.querySelector<HTMLInputElement>('input[name="website-appearance"][value="light"]')!;
    expect(language.labels?.length).toBe(1);
    expect(appearance.labels?.length).toBe(1);

    language.value = 'es';
    language.dispatchEvent(new Event('change'));
    appearance.click();
    fixture.detectChanges();

    expect(document.documentElement.lang).toBe('es');
    expect(document.documentElement.getAttribute('data-color-scheme')).toBe('light');
    expect(root.querySelector('.preferences-toggle')?.textContent).toContain('Preferencias');
  });

  it('returns focus to the disclosure when Escape closes preferences', () => {
    TestBed.inject(I18nService).setLanguage('pt-BR');
    const fixture = TestBed.createComponent(SitePreferencesComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const panel = root.querySelector<HTMLElement>('#site-preferences-panel')!;
    const toggle = root.querySelector<HTMLButtonElement>('.preferences-toggle')!;
    expect(toggle.getAttribute('aria-label')).toBe('Preferências');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent?.trim()).toBe('☷');
    expect(panel.hidden).toBe(true);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    expect(root.querySelectorAll('button')).toHaveLength(1);
    expect(localStorage.getItem('archv.preferences-bar:guest')).toBe('expanded');
    panel.querySelector('select')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
    expect(localStorage.getItem('archv.preferences-bar:guest')).toBe('minimized');
  });

  it('moves by keyboard, saves the position separately and restores the starting position with Home', () => {
    TestBed.inject(I18nService).setLanguage('pt-BR');
    const fixture = TestBed.createComponent(SitePreferencesComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const floating = root.querySelector<HTMLElement>('.floating-preferences')!;
    const handle = root.querySelector<HTMLButtonElement>('.preferences-toggle')!;
    vi.spyOn(floating, 'getBoundingClientRect').mockImplementation(() => {
      const x = Number.parseFloat(floating.style.translate) || 0;
      return DOMRect.fromRect({ x: 16 + x, y: 200, width: 190, height: 44 });
    });

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(floating.style.translate).toBe('8px 0px');
    expect(JSON.parse(localStorage.getItem('archv.preferences-bar:guest:position')!)).toEqual({ x: 8, y: 0 });
    expect(handle.getAttribute('aria-expanded')).toBe('false');

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(floating.style.translate).toBe('0px 0px');
  });
});
