import { DOCUMENT } from '@angular/common';
import { afterNextRender, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { DragOffset } from '../../shared/floating-drag.directive';

export type PreferencesBarMode = 'expanded' | 'minimized' | 'hidden';

@Injectable({ providedIn: 'root' })
export class PreferencesBarService {
  private readonly browser = inject(DOCUMENT).defaultView;
  private readonly router = inject(Router);
  private readonly selected = signal<PreferencesBarMode>('minimized');
  private readonly savedOffset = signal<DragOffset | null>(null);
  private storageKey: string | null = null;
  readonly mode = this.selected.asReadonly();
  readonly offset = this.savedOffset.asReadonly();

  constructor() {
    afterNextRender(() => this.restore());
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd && this.keyForAccount() !== this.storageKey) this.restore();
    });
  }

  setMode(mode: PreferencesBarMode): void {
    this.storageKey = this.keyForAccount();
    this.selected.set(mode);
    try {
      if (this.storageKey) this.browser?.localStorage.setItem(this.storageKey, mode);
    } catch { /* Storage may be disabled. */ }
  }

  setOffset(offset: DragOffset): void {
    const key = this.keyForAccount();
    this.savedOffset.set(offset);
    try {
      if (key) this.browser?.localStorage.setItem(`${key}:position`, JSON.stringify(offset));
    } catch { /* Storage may be disabled. */ }
  }

  private restore(): void {
    this.storageKey = this.keyForAccount();
    let mode: PreferencesBarMode = 'minimized';
    let offset: DragOffset | null = null;
    try {
      const saved = this.storageKey && this.browser?.localStorage.getItem(this.storageKey);
      if (saved === 'expanded' || saved === 'hidden') mode = saved;
      const raw = this.storageKey && this.browser?.localStorage.getItem(`${this.storageKey}:position`);
      const position = raw ? JSON.parse(raw) as DragOffset | null : null;
      if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) offset = position;
    } catch { /* Storage or the saved position may be unavailable. */ }
    this.selected.set(mode);
    this.savedOffset.set(offset);
  }

  private keyForAccount(): string | null {
    if (!this.browser) return null;
    try {
      const token = this.browser.localStorage.getItem('@archv:token');
      if (!token) return 'archv.preferences-bar:guest';
      const user = JSON.parse(this.browser.localStorage.getItem('@archv:user') ?? '{}');
      const id = user?.id ?? this.sessionId(token);
      const validId = typeof id === 'number' || (typeof id === 'string' && id.trim());
      return validId ? `archv.preferences-bar:user:${id}` : null;
    } catch {
      return null;
    }
  }

  private sessionId(token: string): unknown {
    const segment = token.split('.')[1];
    if (!segment || !this.browser) return null;
    const payload = JSON.parse(this.browser.atob(segment.replace(/-/g, '+').replace(/_/g, '/')));
    return payload.id ?? payload.sub;
  }
}
