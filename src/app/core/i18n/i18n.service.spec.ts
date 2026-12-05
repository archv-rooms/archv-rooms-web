import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from './i18n.service';
import { TranslatePipe } from './translate.pipe';

@Component({
  template: '<h1>{{ "Biblioteca" | t }}</h1>',
  imports: [TranslatePipe],
})
class TranslationExample {
  readonly i18n = inject(I18nService);
}

describe('runtime translations', () => {
  const key = 'archv.language';
  let previousLanguage: string;

  beforeEach(() => {
    previousLanguage = document.documentElement.lang;
    localStorage.removeItem(key);
  });

  afterEach(() => {
    localStorage.removeItem(key);
    document.documentElement.lang = previousLanguage;
  });

  it('updates translated text and the document language and saves the choice', () => {
    const fixture = TestBed.createComponent(TranslationExample);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const service = fixture.componentInstance.i18n;
    service.setLanguage('en');
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Library');
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem(key)).toBe('en');
    service.setLanguage('es');
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toBe('Biblioteca');
    expect(document.documentElement.lang).toBe('es');
    expect(service.translate('Ver planos')).toBe('Ver planes');
    service.setLanguage('pt-BR');
    expect(service.translate('Ver planos')).toBe('Ver planos');
  });

  it('restores the saved choice after the first render', () => {
    localStorage.setItem(key, 'es');
    const fixture = TestBed.createComponent(TranslationExample);
    fixture.detectChanges();
    expect(fixture.componentInstance.i18n.language()).toBe('es');
  });

  it('replaces message parameters and keeps unknown text unchanged', () => {
    const service = TestBed.inject(I18nService);
    service.setLanguage('en');
    expect(service.translate('Abrir {platform} na biblioteca, {count} títulos', {
      platform: 'SNES', count: 2,
    })).toBe('Open SNES in the library, 2 titles');
    expect(service.translate('Super Mario World')).toBe('Super Mario World');
  });
});
