import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../core/services/auth';
import { BiometricAvailability, BiometricService } from '../../core/services/biometric';
import { IconComponent } from '../../shared/ui/icon';

/**
 * Acceso con huella (solo en la app). Opcional: el usuario lo activa confirmando su contraseña
 * actual y su huella, y lo puede desactivar cuando quiera.
 */
@Component({
  selector: 'app-biometric-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, IconComponent],
  template: `
    <h3 class="subhead"><ca-icon name="fingerprint" [size]="16" /> Acceso con huella</h3>

    @switch (availability()) {
      @case (null) {
        <p class="hint">Comprobando el lector de huellas…</p>
      }
      @case ('unavailable') {
        <p class="hint">Este teléfono no tiene un lector de huellas compatible.</p>
      }
      @case ('none-enrolled') {
        <p class="hint">Registra una huella en los ajustes de seguridad del teléfono para poder activarlo.</p>
      }
      @default {
        @if (enabled()) {
          <p class="state"><span class="dot" aria-hidden="true"></span> Activado en este teléfono</p>
          <p class="hint">Puedes entrar con tu huella sin escribir la contraseña.</p>
          <button type="button" class="ca-btn ca-btn--block" (click)="disable()" [disabled]="busy()" [attr.aria-busy]="busy()">
            Desactivar acceso con huella
          </button>
        } @else if (!confirming()) {
          <p class="hint">Entra con tu huella en lugar de escribir la contraseña. Es opcional y puedes desactivarlo cuando quieras.</p>
          <button type="button" class="ca-btn ca-btn--block" (click)="confirming.set(true); error.set('')">
            <ca-icon name="fingerprint" [size]="16" /> Activar acceso con huella
          </button>
        } @else {
          <form class="form" [formGroup]="form" (ngSubmit)="enable()">
            <div class="ca-field">
              <label for="bio-password">Confirma tu contraseña actual</label>
              <input id="bio-password" class="ca-input" type="password" formControlName="password"
                     autocomplete="current-password" maxlength="128" />
            </div>
            <div class="actions">
              <button type="submit" class="ca-btn ca-btn--primary" [disabled]="busy() || form.invalid" [attr.aria-busy]="busy()">
                Continuar con la huella
              </button>
              <button type="button" class="ca-btn ca-btn--quiet" (click)="cancel()" [disabled]="busy()">Cancelar</button>
            </div>
          </form>
        }
      }
    }

    @if (error(); as message) {
      <div class="ca-alert ca-alert--threat" role="alert">{{ message }}</div>
    }
    @if (notice(); as message) {
      <div class="ca-alert ca-alert--secure" role="status">{{ message }}</div>
    }
  `,
  styles: `
    :host { display: grid; gap: var(--ca-space-3); }
    .hint { color: var(--ca-text-dim); font-size: var(--ca-text-sm); }
    .state { display: flex; align-items: center; gap: var(--ca-space-2); font-weight: 600; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ca-secure, #3ddc97); }
    .form { display: grid; gap: var(--ca-space-3); }
    .actions { display: flex; flex-wrap: wrap; gap: var(--ca-space-2); }
  `
})
export class BiometricSettingsComponent implements OnInit {
  private readonly biometric = inject(BiometricService);
  private readonly auth = inject(AuthService);
  protected readonly availability = signal<BiometricAvailability | null>(null);
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.maxLength(128)]]
  });

  protected enabled(): boolean {
    return this.biometric.isEnabledFor(this.auth.currentUserSignal()?.id);
  }

  async ngOnInit(): Promise<void> {
    this.availability.set(await this.biometric.availability());
  }

  protected cancel(): void {
    this.confirming.set(false);
    this.form.reset();
    this.error.set('');
  }

  protected async enable(): Promise<void> {
    const user = this.auth.currentUserSignal();
    if (!user || this.form.invalid) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await this.biometric.enable(user, this.form.controls.password.value);
      this.form.reset();
      this.confirming.set(false);
      this.notice.set('Listo: la próxima vez podrás entrar con tu huella.');
    } catch (error) {
      this.error.set(messageFor(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected async disable(): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await this.biometric.disable();
      this.notice.set('Acceso con huella desactivado en este teléfono.');
    } catch (error) {
      this.error.set(messageFor(error));
    } finally {
      this.busy.set(false);
    }
  }
}

function messageFor(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    return error.error?.message ?? 'No se pudo completar la operación. Inténtalo de nuevo.';
  }
  const code = (error as { code?: string })?.code;
  if (code === 'CANCELLED') return 'Cancelaste la verificación con huella.';
  return (error as { message?: string })?.message || 'No se pudo usar la huella. Inténtalo de nuevo.';
}
