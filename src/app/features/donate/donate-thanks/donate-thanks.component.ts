import { HeaderActionsComponent } from '../../../shared/components/header-actions/header-actions.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  imports: [TranslatePipe, HeaderActionsComponent],
  selector: 'app-donate-thanks',
  standalone: true,
  templateUrl: './donate-thanks.component.html',
  styleUrls: ['./donate-thanks.component.scss']
})
export class DonateThanksComponent {
  constructor(private router: Router) {}
  navigate(path: string) { this.router.navigate([path]); }
}
