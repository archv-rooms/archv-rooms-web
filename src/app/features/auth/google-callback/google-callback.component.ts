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
      const fragment = new URLSearchParams(this.route.snapshot.fragment || '');
      const token         = fragment.get('token') ?? params['token'];
      const name          = fragment.get('name') ?? params['name'];
      const role          = fragment.get('role') ?? params['role'];
      const needsUsername = (fragment.get('needsUsername') ?? params['needsUsername']) === 'true';

      if (token) {
        this.authService.handleGoogleCallback(token, name, role);

        if (needsUsername) {
          this.router.navigate(['/auth/set-username'], { replaceUrl: true });
        } else if (fragment.get('onboardingDone') === 'true') {
          this.router.navigate([role === 'admin' ? '/admin' : '/home'], { replaceUrl: true });
        } else {
          this.router.navigate(['/onboarding'], { replaceUrl: true });
        }
      } else {
        this.router.navigate(['/login'], { queryParams: { error: 'google' } });
      }
    });
  }
}
