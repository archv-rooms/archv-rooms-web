import { HeaderActionsComponent } from '../../shared/components/header-actions/header-actions.component';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TimeoutError, timeout } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';

type State = 'loading' | 'success' | 'invalid' | 'occupied' | 'unavailable' | 'error';

const headings: Record<State, string> = {
  loading: 'Confirmando novo e-mail…',
  success: 'E-mail alterado com sucesso',
  invalid: 'Link inválido ou expirado',
  occupied: 'Esse e-mail já está em uso',
  unavailable: 'A confirmação não pôde ser verificada',
  error: 'Não foi possível confirmar o e-mail',
};

@Component({
  selector: 'app-confirm-email-change',
  imports: [RouterLink, TranslatePipe, HeaderActionsComponent],
  templateUrl: './confirm-email-change.component.html',
  styleUrl: './confirm-email-change.component.scss',
})
export class ConfirmEmailChangeComponent implements OnInit {
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  private readonly users = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly state = signal<State>('loading');
  protected readonly headings = headings;

  constructor() {
    inject(I18nService).registerMessages({
      'Confirmação de e-mail': ['Email confirmation', 'Confirmación de correo electrónico'],
      'Confirmando novo e-mail…': ['Confirming your new email…', 'Confirmando tu nuevo correo…'],
      'E-mail alterado com sucesso': ['Email address updated', 'Correo electrónico actualizado'],
      'Link inválido ou expirado': ['Invalid or expired link', 'Enlace no válido o caducado'],
      'Esse e-mail já está em uso': ['This email address is already in use', 'Este correo electrónico ya está en uso'],
      'A confirmação não pôde ser verificada': ['Confirmation could not be verified', 'No se pudo verificar la confirmación'],
      'Não foi possível confirmar o e-mail': ['Could not confirm your email address', 'No se pudo confirmar el correo electrónico'],
      'Seu perfil já usa o novo endereço.': ['Your profile now uses your new address.', 'Tu perfil ya usa la nueva dirección.'],
      'Solicite um novo link no perfil.': ['Request a new link in your profile.', 'Solicita un nuevo enlace en tu perfil.'],
      'Escolha outro endereço no perfil.': ['Choose another address in your profile.', 'Elige otra dirección en tu perfil.'],
      'Verifique a conexão e confira o endereço atual no perfil.': [
        'Check your connection and verify the current address in your profile.',
        'Comprueba la conexión y verifica la dirección actual en tu perfil.',
      ],
      'Confira o endereço atual no perfil e solicite um novo link se necessário.': [
        'Check the current address in your profile and request a new link if needed.',
        'Comprueba la dirección actual en tu perfil y solicita un nuevo enlace si es necesario.',
      ],
      'Ir para o perfil': ['Go to profile', 'Ir al perfil'],
      'Ir para o login': ['Go to sign in', 'Ir a iniciar sesión'],
    });
  }

  protected get signedIn(): boolean {
    return this.auth.isAuthenticated();
  }

  ngOnInit(): void {
    if (!this.token) {
      this.state.set('invalid');
      return;
    }

    this.users.confirmEmailChange(this.token).pipe(
      timeout({ first: 15000 }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: response => this.state.set(response?.success === true ? 'success' : 'error'),
      error: error => this.state.set(this.stateForError(error)),
    });
  }

  private stateForError(error: unknown): State {
    if (error instanceof TimeoutError) return 'unavailable';
    if (!(error instanceof HttpErrorResponse)) return 'error';
    if (error.status === 0) return 'unavailable';
    if (error.error?.code === 'EMAIL_ALREADY_IN_USE' || error.error?.message === 'Esse e-mail já está em uso.') {
      return 'occupied';
    }
    return error.status === 400 ? 'invalid' : 'error';
  }
}
