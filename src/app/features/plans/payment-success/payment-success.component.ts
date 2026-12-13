import { HeaderActionsComponent } from '../../../shared/components/header-actions/header-actions.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { UserService } from '../../../core/services/user.service';
import { AuthService } from '../../../core/services/auth.service';

type PaymentState = 'checking' | 'pending' | 'active' | 'review' | 'closed' | 'error';
interface Payment {
  mpPaymentId: string;
  status: string;
  subscription?: { status: string } | null;
}

@Component({
  imports: [TranslatePipe, HeaderActionsComponent],
  selector: 'app-payment-success',
  standalone: true,
  templateUrl: './payment-success.component.html',
  styleUrls: ['./payment-success.component.scss']
})
export class PaymentSuccessComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly users = inject(UserService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly state = signal<PaymentState>('checking');
  protected readonly content: Record<PaymentState, readonly [string, string]> = {
    checking: ['Verificando pagamento…', 'Consultando o estado do pagamento.'],
    pending: ['Pagamento pendente', 'A liberação depende da confirmação do pagamento pelo servidor.'],
    active: ['Pagamento recebido!', 'Seu acesso foi liberado automaticamente.'],
    review: ['Pagamento em análise', 'O pagamento consta no histórico. Confira a assinatura no perfil.'],
    closed: ['Pagamento encerrado', 'Consulte o histórico para ver o estado do pagamento.'],
    error: ['Não foi possível verificar o pagamento.', 'Tente consultar novamente em alguns instantes.'],
  };

  ngOnInit() { this.refresh(); }

  protected refresh() {
    const params = this.route.snapshot.queryParamMap;
    const id = params.get('payment_id') ?? params.get('collection_id');
    if (!id || !/^\d{1,32}$/.test(id) || !this.auth.getToken()) {
      this.state.set('pending');
      return;
    }
    this.state.set('checking');
    this.users.getPaymentHistory().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        if (!response.success || !Array.isArray(response.data?.payments)) {
          this.state.set('error');
          return;
        }
        const payment = (response.data.payments as Payment[]).find(item => item.mpPaymentId === id);
        this.state.set(this.paymentState(payment));
      },
      error: () => this.state.set('error'),
    });
  }

  private paymentState(payment?: Payment): PaymentState {
    if (!payment) return 'pending';
    if (payment.status === 'approved') return payment.subscription?.status === 'ACTIVE' ? 'active' : 'review';
    if (['rejected', 'cancelled', 'refunded', 'charged_back'].includes(payment.status)) return 'closed';
    return payment.status === 'in_mediation' ? 'review' : 'pending';
  }

  protected navigate(path: string) { this.router.navigate([path]); }
}
