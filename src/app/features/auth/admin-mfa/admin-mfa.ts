import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminMfaApi, AdminMfaChallengeHandoff, AdminMfaState } from '../../../core/services/admin-mfa';
import { AuthService } from '../../../core/services/auth';
import { rateLimitMessage } from '../../../core/services/rate-limit-message';
import { AuthShellComponent } from '../../../shared/ui/auth-shell';

@Component({
  selector: 'app-admin-mfa',
  imports: [FormsModule, RouterLink, AuthShellComponent],
  templateUrl: './admin-mfa.html',
  styleUrl: '../login/login.css',
})
export class AdminMfaComponent implements OnInit {
  private readonly api = inject(AdminMfaApi);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly initialNavigationInfo = this.router.currentNavigation()?.extras.info;
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly state = signal<AdminMfaState | null>(null);
  readonly key = signal('');
  readonly backup = signal<string[]>([]);
  password = '';
  code = '';
  recovery = false;

  async ngOnInit(): Promise<void> { await this.loadStatus(this.initialNavigationInfo); }

  async load(): Promise<void> { await this.loadStatus(); }

  private async loadStatus(info?: unknown): Promise<void> {
    await this.act(async () => {
      await this.auth.initialize();
      if (!this.auth.isAuthenticated()) {
        await this.router.navigateByUrl('/auth/login');
        return;
      }
      if (!this.auth.isAdmin()) {
        await this.router.navigateByUrl('/dashboard/student');
        return;
      }
      const sessionVersion = this.auth.sessionVersion();
      const status = info instanceof AdminMfaChallengeHandoff && info.sessionVersion === sessionVersion
        ? info.status
        : await this.api.status();
      if (sessionVersion === this.auth.sessionVersion()) this.state.set(status);
    });
  }

  async enroll(): Promise<void> {
    await this.act(async () => {
      const current = this.password;
      this.password = '';
      this.key.set((await this.api.enroll(current)).secret);
      this.code = '';
    });
  }

  async confirm(): Promise<void> {
    await this.act(async () => {
      this.backup.set(await this.api.confirm(this.code.trim()));
      this.key.set('');
      this.code = '';
    });
  }

  async verify(): Promise<void> {
    await this.act(async () => {
      await this.api.verify(this.code.trim());
      this.code = '';
      await this.router.navigateByUrl('/dashboard/admin');
    });
  }

  async leave(): Promise<void> {
    this.backup.set([]);
    await this.router.navigateByUrl('/dashboard/admin');
  }

  logout(): void {
    this.password = '';
    this.code = '';
    this.key.set('');
    this.backup.set([]);
    this.auth.logout();
  }

  private async act(work: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set('');
    try {
      await work();
    } catch (error) {
      const e = error as { error?: { message?: string } };
      this.failure.set(rateLimitMessage(error) ?? e?.error?.message ?? 'No se pudo completar la verificación. Intenta de nuevo.');
    } finally {
      this.busy.set(false);
    }
  }
}
