import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppearanceService } from './appearance.service';

describe('AppearanceService', () => {
  const key = 'archv-rooms.appearance';
  const attribute = 'data-color-scheme';
  const media = new EventTarget() as MediaQueryList;

  beforeEach(() => {
    Object.defineProperty(media, 'matches', { configurable: true, value: false });
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    localStorage.removeItem(key);
    document.documentElement.removeAttribute(attribute);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    localStorage.removeItem(key);
    document.documentElement.removeAttribute(attribute);
  });

  it('follows system changes until the visitor picks a theme', () => {
    const appearance = TestBed.inject(AppearanceService);
    expect(appearance.preference()).toBe('system');
    expect(document.documentElement.getAttribute(attribute)).toBe('dark');

    const change = Object.assign(new Event('change'), { matches: true });
    media.dispatchEvent(change);
    expect(appearance.resolved()).toBe('light');

    appearance.setPreference('dark');
    media.dispatchEvent(change);
    expect(localStorage.getItem(key)).toBe('dark');
    expect(document.documentElement.getAttribute(attribute)).toBe('dark');

    appearance.setPreference('system');
    expect(document.documentElement.getAttribute(attribute)).toBe('light');
  });

  it('uses a saved appearance on a new visit', () => {
    localStorage.setItem(key, 'light');
    const appearance = TestBed.inject(AppearanceService);
    expect(appearance.preference()).toBe('light');
    expect(document.documentElement.getAttribute(attribute)).toBe('light');
  });

  it('does not change the server document', () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const appearance = TestBed.inject(AppearanceService);
    expect(appearance.preference()).toBe('system');
    expect(document.documentElement.hasAttribute(attribute)).toBe(false);
  });
});
