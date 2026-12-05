import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-google-callback',
  standalone: true,
  imports: [TranslatePipe, CommonModule],
  templateUrl: './google-callback.component.html',
  styleUrls: ['./google-callback.component.scss']
})
export class GoogleCallbackComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly blocks = Array.from({ length: 12 });

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      const token         = params['token'];
      const name          = params['name'];
      const role          = params['role'];
      const needsUsername = params['needsUsername'] === 'true';

      if (token) {
        this.authService.handleGoogleCallback(token, name, role);

        if (needsUsername) {
          this.router.navigate(['/auth/set-username']);
        } else {
          this.router.navigate(['/onboarding']);
        }
      } else {
        this.router.navigate(['/login'], { queryParams: { error: 'google' } });
      }
    });
  }
}