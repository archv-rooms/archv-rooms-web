import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  imports: [TranslatePipe],
  selector: 'app-payment-success',
  standalone: true,
  templateUrl: './payment-success.component.html',
  styleUrls: ['./payment-success.component.scss']
})
export class PaymentSuccessComponent {
  constructor(private router: Router) {}
  navigate(path: string) { this.router.navigate([path]); }
}