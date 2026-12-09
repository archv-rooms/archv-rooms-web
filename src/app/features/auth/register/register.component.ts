import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { Component, ElementRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PixelTransitionService } from '../../../core/services/pixel-transition.service';
import {
  DISPLAY_NAME_MAX_LENGTH,
  DisplayNameFieldDirective,
  displayNameLength,
  displayNameValidator,
  normalizeDisplayName,
} from '../../../shared/display-name-field.directive';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [TranslatePipe, CommonModule, ReactiveFormsModule, RouterModule, DisplayNameFieldDirective],
  templateUrl: './register.component.html',
  styleUrls: ['../login/login.component.scss']
})
export class RegisterComponent {
  private readonly host = inject(ElementRef<HTMLElement>);
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  readonly pixel = inject(PixelTransitionService);

  readonly displayNameMaxLength = DISPLAY_NAME_MAX_LENGTH;
  readonly registerForm = this.fb.nonNullable.group({
    name: ['', displayNameValidator(3)],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20), Validators.pattern(/^[a-zA-Z0-9_]+$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  get displayNameCount(): number {
    return displayNameLength(this.registerForm.controls.name.value);
  }

  errorMessage: string = '';
  successMessage: string = '';
  isLoading: boolean = false;
  showPassword: boolean = false;

  onSubmit(): void {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      (this.host.nativeElement.querySelector('input.ng-invalid') as HTMLElement | null)?.focus();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    const form = this.registerForm.getRawValue();
    this.authService.register({ ...form, name: normalizeDisplayName(form.name) }).subscribe({
      next: () => {
        this.isLoading = false;
        this.successMessage = 'Usuário registrado. Verifique seu e-mail para ativar a conta.';
        this.registerForm.reset();
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = err.error?.message || 'Erro ao registrar usuário.';
      }
    });
  }

  loginWithGoogle(): void {
    this.authService.loginWithGoogle();
  }
}