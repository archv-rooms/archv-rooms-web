import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, ElementRef, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { environment } from '../../../../environments/environments';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [TranslatePipe, CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  private readonly host = inject(ElementRef<HTMLElement>);
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);

  loginForm: FormGroup = this.fb.group({
    identifier: ['', [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  errorMessage: string = '';
  unverifiedEmail: boolean = false;
  sessionConflict: boolean = false;
  isLoading: boolean = false;
  showPassword: boolean = false;

  ngOnInit(): void {
    const oauthError = this.route.snapshot.queryParamMap.get('error');
    if (oauthError === 'OAUTH_RECOVERY_REQUIRED') {
      this.errorMessage = 'Entre em contato com o suporte para recuperar uma conta social legada.';
    } else if (oauthError?.startsWith('OAUTH_')) {
      this.errorMessage = 'Não foi possível concluir o acesso com o provedor.';
    }
    const reason = this.route.snapshot.queryParamMap.get('reason');
    if (reason === 'session_conflict') {
      this.sessionConflict = true;
    }
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      (this.host.nativeElement.querySelector('input.ng-invalid') as HTMLElement | null)?.focus();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.unverifiedEmail = false;
    this.sessionConflict = false;

    const identifier = this.loginForm.value.identifier.trim();
    const password = this.loginForm.value.password;
    const credentials = identifier.includes('@')
      ? { email: identifier, password }
      : { username: identifier, password };

    this.authService.login(credentials).subscribe({
      next: () => {
        this.isLoading = false;
        const role = this.authService.getUserRole();

        if (role === 'admin') {
          this.router.navigate(['/admin']);
          return;
        }

        const token = this.authService.getToken();
        if (!token) {
          sessionStorage.setItem('show-welcome', '1');
          this.router.navigate(['/home']);
          return;
        }

        const headers = { Authorization: `Bearer ${token}` };
        this.http.get<any>(`${environment.apiUrl}/user/profile`, { headers }).subscribe({
          next: (res) => {
            if (res.success && !res.data.user.onboardingDone) {
              this.router.navigate(['/onboarding']);
            } else {
              sessionStorage.setItem('show-welcome', '1');
              this.router.navigate(['/home']);
            }
          },
          error: () => {
            sessionStorage.setItem('show-welcome', '1');
            this.router.navigate(['/home']);
          }
        });
      },
      error: (err) => {
        this.isLoading = false;
        if (err.status === 429) {
          this.errorMessage = err.error?.message || 'Conta bloqueada temporariamente.';
        } else if (err.status === 403) {
          this.unverifiedEmail = true;
          this.errorMessage = err.error?.message || 'E-mail não verificado. Verifique sua caixa de entrada.';
        } else {
          this.errorMessage = err.error?.message || 'Erro ao conectar ao servidor.';
        }
      }
    });
  }

  loginWithGoogle(): void {
    this.authService.loginWithGoogle();
  }
}
