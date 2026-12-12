import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environments';
import { PricingComponent } from './pricing.component';

describe('PricingComponent plan loading', () => {
  let http: HttpTestingController;
  const plansUrl = `${environment.apiUrl}/plans`;

  beforeEach(() => {
    localStorage.setItem('archv.language', 'pt-BR');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    localStorage.removeItem('archv.language');
    http.verify();
    vi.unstubAllGlobals();
  });

  it('shows loading, displays the error and renders plans after a retry', () => {
    const fixture = TestBed.createComponent(PricingComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;

    expect(root.querySelector('.pr-body[aria-busy="true"]')).not.toBeNull();
    expect(root.querySelector('.plan-name')).toBeNull();
    http.expectOne({ method: 'GET', url: plansUrl }).flush({}, { status: 503, statusText: 'Unavailable' });
    expect(root.querySelector('.pr-body[aria-busy="true"]')).toBeNull();
    expect(root.querySelector('.state-sub')?.textContent).toContain('carregar os planos');

    root.querySelector<HTMLButtonElement>('.state button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.pr-body[aria-busy="true"]')).not.toBeNull();
    expect(root.querySelector('.state-sub')).toBeNull();

    http.expectOne({ method: 'GET', url: plansUrl }).flush({
      success: true,
      data: { plans: [{ id: 7, name: 'Signal', price: 19.9, description: 'Plano mensal', accessLevel: 1 }] },
    });
    expect(root.querySelector('.plan-name')?.textContent).toBe('Signal');
    expect(root.querySelector('.pr-body[aria-busy="true"]')).toBeNull();
    expect(root.querySelector('.state-sub')).toBeNull();
  });
});
