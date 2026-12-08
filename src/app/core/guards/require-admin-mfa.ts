import { RedirectCommand, Router } from '@angular/router';
import { AdminMfaApi, AdminMfaChallengeHandoff } from '../services/admin-mfa';
import { AuthService } from '../services/auth';

/** A shared, fresh check for admin entry to any protected dashboard route. */
export async function requireAdminMfa(auth: AuthService, router: Router, mfa: AdminMfaApi) {
  const challenge = router.createUrlTree(['/auth/admin-mfa']);
  const sessionVersion = auth.sessionVersion();
  try {
    const status = await mfa.status();
    if (sessionVersion !== auth.sessionVersion()) return challenge;
    if (status.enforced && !status.verified) {
      return new RedirectCommand(challenge, { info: new AdminMfaChallengeHandoff(sessionVersion, status) });
    }
    return true;
  } catch {
    return challenge;
  }
}
