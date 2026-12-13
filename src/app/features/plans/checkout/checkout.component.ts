import { HeaderActionsComponent } from '../../../shared/components/header-actions/header-actions.component';
import { MobileNavigationComponent } from '../../../shared/components/mobile-navigation/mobile-navigation.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { PlanService, Plan } from '../../../core/services/plan.service';
import { CheckoutService } from '../../../core/services/checkout.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [HeaderActionsComponent, TranslatePipe, CommonModule, RouterModule, MobileNavigationComponent],
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.scss']
})
export class CheckoutComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private planService = inject(PlanService);
  private checkoutService = inject(CheckoutService);
  private readonly auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  planId: number | null = null;
  selectedPlan: Plan | null = null;

  isLoadingPlan = true;
  isProcessing = false;
  errorMessage = '';
  paymentError = '';

  isLoggedIn = false;
  isAdmin = false;

  ngOnInit(): void {
    this.checkAuth();
    this.planId = Number(this.route.snapshot.paramMap.get('planId'));
    if (Number.isSafeInteger(this.planId) && this.planId > 0) {
      this.loadPlanDetails();
    } else {
      this.errorMessage = 'ID do plano inválido.';
      this.isLoadingPlan = false;
      this.cdr.detectChanges();
    }
  }

  checkAuth(): void {
    this.isLoggedIn = this.auth.isAuthenticated();
    this.isAdmin = this.isLoggedIn && this.auth.isAdmin();
  }

  logout(): void {
    this.isLoggedIn = false;
    this.isAdmin = false;
    this.auth.logout('/');
  }

  loadPlanDetails(): void {
    this.planService.getPlans().subscribe({
      next: (response) => {
        this.selectedPlan = response.data?.plans?.find(plan => plan.id === this.planId) ?? null;
        if (!this.selectedPlan) this.errorMessage = 'Plano não encontrado no sistema.';
        this.isLoadingPlan = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMessage = 'Erro ao carregar os detalhes do plano.';
        this.isLoadingPlan = false;
        this.cdr.detectChanges();
      }
    });
  }

  startCheckout(): void {
    if (!this.selectedPlan || this.isProcessing) return;

    if (!this.isLoggedIn) {
      this.router.navigate(['/login']);
      return;
    }

    this.isProcessing = true;
    this.paymentError = '';
    this.cdr.detectChanges();

    this.checkoutService.createCheckout(this.selectedPlan.id).subscribe({
      next: (response) => {
        if (response.success) {
          try {
            const paymentUrl = new URL(response.data?.initPoint ?? '');
            if (paymentUrl.protocol === 'https:' && !paymentUrl.username && !paymentUrl.password) {
              window.location.assign(paymentUrl.href);
              return;
            }
          } catch {
            // Let the user retry if the provider did not return a usable URL.
          }
        }
        this.showPaymentError();
      },
      error: (err) => this.showPaymentError(err?.error?.message)
    });
  }

  private showPaymentError(message?: string): void {
    this.paymentError = message || 'Erro ao iniciar pagamento. Tente novamente.';
    this.isProcessing = false;
    this.cdr.detectChanges();
  }

  navigate(path: string): void {
    this.router.navigate([path]);
  }

  isActive(path: string): boolean {
    return this.router.url === path;
  }
}
