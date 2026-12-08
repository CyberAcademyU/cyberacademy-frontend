import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/user.model';
import { PasswordTransportService, sealPasswords } from './password-transport';

export interface AdminMfaState {
  enabled: boolean;
  enforced: boolean;
  enrolled: boolean;
  verified: boolean;
  canEnroll: boolean;
}
/** Transient router metadata; never stored in browser history or reused to authorize access. */
export class AdminMfaChallengeHandoff {
  constructor(readonly sessionVersion: number, readonly status: AdminMfaState) {}
}

interface Setup { secret: string; periodSeconds: number; digits: number }
interface Enrollment { recoveryCodes: string[] }

@Injectable({ providedIn: 'root' })
export class AdminMfaApi {
  private readonly http = inject(HttpClient);
  private readonly transport = inject(PasswordTransportService);
  private readonly url = `${environment.apiUrl}/auth/admin-mfa`;
  readonly state = signal<AdminMfaState | null>(null);

  async status(): Promise<AdminMfaState> {
    this.state.set(null);
    try {
      const result = await firstValueFrom(this.http.get<ApiResponse<AdminMfaState>>(`${this.url}/status`));
      if (!result.data) throw new Error('Respuesta de verificación incompleta.');
      this.state.set(result.data);
      return result.data;
    } catch (error) {
      // Compatibilidad con backend anterior al cambio, no con errores de red o permisos.
      if (!(error instanceof HttpErrorResponse && error.status === 404)) throw error;
      const disabled = { enabled: false, enforced: false, enrolled: false, verified: false, canEnroll: false };
      this.state.set(disabled);
      return disabled;
    }
  }

  async enroll(currentPassword: string): Promise<Setup> {
    const body = await sealPasswords(this.transport, { currentPassword },
      { currentPassword: 'sealedCurrentPassword' });
    const response = await firstValueFrom(this.http.post<ApiResponse<Setup>>(`${this.url}/enroll`, body));
    if (!response.data) throw new Error('Respuesta de configuración incompleta.');
    return response.data;
  }

  async confirm(code: string): Promise<string[]> {
    const response = await firstValueFrom(
      this.http.post<ApiResponse<Enrollment>>(`${this.url}/confirm`, { code }),
    );
    if (!response.data?.recoveryCodes.length) throw new Error('No se pudieron mostrar los códigos.');
    return response.data.recoveryCodes;
  }

  async verify(code: string): Promise<void> {
    await firstValueFrom(this.http.post<ApiResponse<void>>(`${this.url}/verify`, { code }));
  }
}
