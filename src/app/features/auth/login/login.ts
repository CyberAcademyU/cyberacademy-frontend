import { Component, inject, signal } from '@angular/core';
import { GoogleButtonComponent } from '../google-button';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth';
import { BiometricService } from '../../../core/services/biometric';
import { isNativeApp } from '../../../core/platform';
import { HttpErrorResponse } from '@angular/common/http';
import { rateLimitMessage } from '../../../core/services/rate-limit-message';
import { AuthShellComponent } from '../../../shared/ui/auth-shell';
import { IconComponent } from '../../../shared/ui/icon';
import { RevealPasswordDirective } from '../../../shared/ui/reveal-password';
import { transientMessage } from '../../../shared/ui/transient-message';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule, AuthShellComponent, IconComponent, RevealPasswordDirective, RouterLink, GoogleButtonComponent],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private biometric = inject(BiometricService);
  isLoading = signal(false);
  biometricBusy = signal(false);
  /** Credencial de huella de este teléfono (solo existe en la app). */
  readonly biometricEnrollment = () => (isNativeApp() ? this.biometric.enrollment() : null);
  loginError = transientMessage<string | null>(null);
  verifiedSuccess = transientMessage(false);
  passwordChanged = transientMessage(false);
  loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required]
  });

  constructor(private authService: AuthService,
              private router: Router, private route: ActivatedRoute) {
    this.passwordChanged.set(this.router.getCurrentNavigation()?.extras.state?.['passwordChanged'] === true);
    this.verifiedSuccess.set(this.route.snapshot.queryParamMap.get('verified') === 'true');
    this.loginForm.patchValue({ email: this.route.snapshot.queryParamMap.get('email') ?? '' });
  }

  onLoginSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.isLoading.set(true);
    this.loginError.set(null);
    const { email, password } = this.loginForm.getRawValue();
    this.authService.login({ email: email!, password: password! }).subscribe({
      next: response => {
        this.isLoading.set(false);
        void this.router.navigate([response.data?.user.role === 'ADMIN' ? '/dashboard/admin' : '/dashboard/student']);
      },
      error: err => {
        this.isLoading.set(false);
        this.loginError.set(rateLimitMessage(err) ?? (err.status === 0
          ? 'No se pudo conectar con el servidor. Verifica que el backend esté en ejecución.'
          : err.error?.message || 'Correo o contraseña incorrectos.'));
      }
    });
  }

  async loginWithBiometric(): Promise<void> {
    this.biometricBusy.set(true);
    this.loginError.set(null);
    try {
      const user = await this.biometric.login();
      void this.router.navigate([user.role === 'ADMIN' ? '/dashboard/admin' : '/dashboard/student']);
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== 'CANCELLED') {
        this.loginError.set(error instanceof HttpErrorResponse
          ? rateLimitMessage(error) ?? error.error?.message ?? 'No se pudo entrar con la huella.'
          : (error as { message?: string }).message || 'No se pudo entrar con la huella.');
      }
    } finally {
      this.biometricBusy.set(false);
    }
  }
}
