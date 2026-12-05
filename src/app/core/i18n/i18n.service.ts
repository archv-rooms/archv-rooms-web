import { DOCUMENT } from '@angular/common';
import { afterNextRender, inject, Injectable, signal } from '@angular/core';
import { messages } from './messages';

export const LANGUAGES = ['pt-BR', 'en', 'es'] as const;
export type Language = (typeof LANGUAGES)[number];
export type MessageParams = Record<string, string | number>;
export type Messages = Record<string, readonly [string, string]>;
const STORAGE_KEY = 'archv.language';

function resolveLanguage(value?: string | null): Language | undefined {
  switch (value?.toLowerCase().split('-')[0]) {
    case 'pt': return 'pt-BR';
    case 'en': return 'en';
    case 'es': return 'es';
    default: return undefined;
  }
}

@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Language>('pt-BR');
  readonly language = this.current.asReadonly();
  private readonly catalog = signal<ReadonlyMap<string, readonly [string, string]>>(
    new Map(Object.entries(messages)),
  );

  constructor() {
    // Keep SSR and the first browser render in sync before restoring the browser preference.
    afterNextRender(() => {
      const win = this.document.defaultView;
      if (!win) return;
      let saved: string | null = null;
      try { saved = win.localStorage.getItem(STORAGE_KEY); } catch { /* storage unavailable */ }
      const language = resolveLanguage(saved) ??
        (win.navigator.languages ?? []).map(resolveLanguage).find((item) => item !== undefined) ??
        resolveLanguage(win.navigator.language) ?? 'pt-BR';
      this.applyLanguage(language);
    });
  }

  setLanguage(language: Language): void {
    if (!LANGUAGES.includes(language)) return;
    this.applyLanguage(language);
    try { this.document.defaultView?.localStorage.setItem(STORAGE_KEY, language); } catch { /* unavailable */ }
  }

  registerMessages(messages: Messages): void {
    this.catalog.update((previous) => new Map([...previous, ...Object.entries(messages)]));
  }

  translate(key: string, params?: MessageParams): string {
    const language = this.language();
    const pair = this.catalog().get(key);
    const value = (language === 'en' ? pair?.[0] : language === 'es' ? pair?.[1] : undefined) ?? key;
    return params ? value.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
      Object.hasOwn(params, name) ? String(params[name]) : match,
    ) : value;
  }

  private applyLanguage(language: Language): void {
    this.current.set(language);
    this.document.documentElement.lang = language;
  }
}
