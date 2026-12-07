import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError, from, switchMap } from 'rxjs';
import { AuthService } from '../services/auth';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router, { optional: true });
  const api = new URL(environment.apiUrl, window.location.origin);
  const target = new URL(req.url, window.location.origin);
  const apiPath = api.pathname.replace(/\/$/, '');
  const isApi =
    target.origin === api.origin &&
    (target.pathname === apiPath || target.pathname.startsWith(apiPath + '/'));
  if (!isApi) return next(req);
  const isAuthEndpoint = target.pathname.startsWith(`${apiPath}/auth/`)
    && !target.pathname.startsWith(`${apiPath}/auth/admin-mfa/`);
  const request = req.clone({
    withCredentials: true,
    setHeaders: { 'X-Requested-With': 'CyberAcademy' },
  });
  const version = authService.sessionVersion();
  return next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 403 && error.error?.code === 'ADMIN_MFA_REQUIRED'
        && version === authService.sessionVersion() && router && !router.url.startsWith('/auth/admin-mfa')) {
        void router.navigateByUrl('/auth/admin-mfa');
      }
      if (!isAuthEndpoint && error instanceof HttpErrorResponse && error.status === 401) {
        if (version !== authService.sessionVersion()) return throwError(() => error);
        return from(authService.refreshSession()).pipe(
          switchMap(() =>
            version === authService.sessionVersion() ? next(request) : throwError(() => error),
          ),
          catchError((refreshError: unknown) => {
            if (
              version === authService.sessionVersion() &&
              refreshError instanceof HttpErrorResponse &&
              refreshError.status === 401
            )
              authService.handleUnauthorized();
            return throwError(() => refreshError);
          }),
        );
      }
      return throwError(() => error);
    }),
  );
};
