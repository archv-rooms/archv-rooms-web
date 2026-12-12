import { HttpContextToken, HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const EMAIL_CHANGE_PASSWORD_CHECK = new HttpContextToken(() => false);
export const INCORRECT_CURRENT_PASSWORD = 'Senha atual incorreta.';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router      = inject(Router);
  const token       = authService.getToken();

  const clonedReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(clonedReq).pipe(
    catchError((err: HttpErrorResponse) => {
      const wrongCurrentPassword = req.context.get(EMAIL_CHANGE_PASSWORD_CHECK) &&
        (err.error?.code === 'INVALID_CURRENT_PASSWORD' || err.error?.message === INCORRECT_CURRENT_PASSWORD);

      if (err.status === 403 && err.error?.message === 'ACCOUNT_BANNED') {
        authService.logout();
        router.navigate(['/banned']);
      }

      if (err.status === 401 && err.error?.message === 'SESSION_CONFLICT') {
        authService.logout();
        router.navigate(['/login'], {
          queryParams: { reason: 'session_conflict' }
        });
      } else if (err.status === 401 && token && !wrongCurrentPassword) {
        authService.logout();
        router.navigate(['/login']);
      }

      return throwError(() => err);
    })
  );
};
