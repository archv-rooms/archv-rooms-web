import { isPlatformBrowser } from '@angular/common';
import { computed, DestroyRef, DOCUMENT, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export type AppearancePreference = 'system' | 'light' | 'dark';
type ColorScheme = Exclude<AppearancePreference, 'system'>;
const STORAGE_KEY = 'archv-rooms.appearance';

@Injectable({ providedIn: 'root' })
export class AppearanceService {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly selected = signal<AppearancePreference>('system');
  private readonly system = signal<ColorScheme>('dark');

  readonly preference = this.selected.asReadonly();
  readonly resolved = computed(() => {
    const preference = this.selected();
    return preference === 'system' ? this.system() : preference;
  });

  constructor() {
    const window = this.browser ? this.document.defaultView : undefined;
    if (!window) return;

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') this.selected.set(saved);
    } catch {
      // Preferences still work for this visit if storage is unavailable.
    }

    const media = window.matchMedia?.('(prefers-color-scheme: light)');
    if (media) {
      this.system.set(media.matches ? 'light' : 'dark');
      const onChange = (event: MediaQueryListEvent): void => {
        this.system.set(event.matches ? 'light' : 'dark');
        this.apply();
      };
      media.addEventListener('change', onChange);
      this.destroyRef.onDestroy(() => media.removeEventListener('change', onChange));
    }
    this.apply();
  }

  setPreference(preference: AppearancePreference): void {
    if (preference !== 'system' && preference !== 'light' && preference !== 'dark') return;
    this.selected.set(preference);
    if (!this.browser) return;
    try {
      this.document.defaultView?.localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Continue to apply the selected color scheme.
    }
    this.apply();
  }

  private apply(): void {
    this.document.documentElement.setAttribute('data-color-scheme', this.resolved());
  }
}
