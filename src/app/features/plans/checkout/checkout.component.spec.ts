import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutService } from '../../../core/services/checkout.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PlanService } from '../../../core/services/plan.service';
import { CheckoutComponent } from './checkout.component';

describe('CheckoutComponent', () => {
  const plan = { id: 7, name: 'Signal', price: 19.9, description: 'Plano mensal', accessLevel: 1 };
  const createCheckout = vi.fn();

  beforeEach(() => {
    createCheckout.mockReset();
    localStorage.setItem('@archv:token', 'test-session');
    TestBed.configureTestingModule({
      imports: [CheckoutComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ planId: '7' }) } } },
        { provide: PlanService, useValue: { getPlans: () => of({ data: { plans: [plan] } }) } },
        { provide: CheckoutService, useValue: { createCheckout } },
        { provide: NotificationService, useValue: { getUnreadCount: () => of({ success: true, data: { count: 0 } }) } },
      ],
    });
  });

  afterEach(() => localStorage.removeItem('@archv:token'));

  it('keeps the order visible and lets the customer retry a failed checkout', () => {
    createCheckout.mockImplementation(() => throwError(() => ({ error: { message: 'Indisponível' } })));
    const fixture = TestBed.createComponent(CheckoutComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const pay = root.querySelector<HTMLButtonElement>('.checkout-pay')!;

    pay.click();
    expect(root.querySelector('#checkout-plan')?.textContent).toBe(plan.name);
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('Indisponível');
    expect(pay.disabled).toBe(false);
    pay.click();
    expect(createCheckout.mock.calls).toEqual([[plan.id], [plan.id]]);
  });

  it('shows a recoverable error when the provider returns a non-HTTPS URL', () => {
    createCheckout.mockReturnValue(of({ success: true, data: { initPoint: 'http://example.test' } }));
    const fixture = TestBed.createComponent(CheckoutComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    root.querySelector<HTMLButtonElement>('.checkout-pay')!.click();
    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(fixture.componentInstance.isProcessing).toBe(false);
  });
});
