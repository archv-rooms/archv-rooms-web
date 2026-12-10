import { Component, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

@Component({
  selector: 'app-cookie-banner',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './cookie-banner.component.html',
  styleUrls: ['./cookie-banner.component.scss']
})
export class CookieBannerComponent {
  visible = signal(!localStorage.getItem('cookies-accepted'));
  readonly accepted = output<void>();

  accept(): void {
    localStorage.setItem('cookies-accepted', 'true');
    this.visible.set(false);
    this.accepted.emit();
  }
}
