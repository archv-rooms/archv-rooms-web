import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { UserService } from '../../core/services/user.service';

@Component({
  selector: 'app-confirm-email-change',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section style="max-width:420px;margin:15vh auto;text-align:center;padding:24px">
      <h2 *ngIf="state === 'loading'">Confirmando novo e-mail…</h2>
      <h2 *ngIf="state === 'ok'">✓ E-mail alterado com sucesso</h2>
      <h2 *ngIf="state === 'error'">! {{ message }}</h2>
      <button *ngIf="state !== 'loading'" (click)="goProfile()">Ir para o perfil</button>
    </section>
  `
})
export class ConfirmEmailChangeComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private userService = inject(UserService);

  state: 'loading' | 'ok' | 'error' = 'loading';
  message = '';

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token');
    if (!token) {
      this.state = 'error';
      this.message = 'Link inválido.';
      return;
    }
    this.userService.confirmEmailChange(token).subscribe({
      next: () => (this.state = 'ok'),
      error: (err) => {
        this.state = 'error';
        this.message = err?.error?.message || 'Link inválido ou expirado.';
      }
    });
  }

  goProfile(): void {
    this.router.navigate(['/profile']);
  }
}