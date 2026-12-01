import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';
import { isNativeApp } from '../platform';

/**
 * En la app la portada de marketing no tiene sentido: se entra directamente al login o, si ya
 * hay sesión, al panel. En el navegador no hace nada y la portada se muestra como siempre.
 */
export const nativeEntryGuard: CanActivateFn = async () => {
  if (!isNativeApp()) return true;
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.initialize();
  if (!auth.isAuthenticated()) return router.createUrlTree(['/auth/login']);
  return router.createUrlTree([auth.isAdmin() ? '/dashboard/admin' : '/dashboard/student']);
};
