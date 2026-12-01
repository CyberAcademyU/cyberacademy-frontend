import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { registerPlugin } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, User } from '../models/user.model';
import { isNativeApp } from '../platform';
import { PasswordTransportService, sealPasswords } from './password-transport';
import { AuthService } from './auth';

/** Plugin nativo propio (android/.../DeviceKeyPlugin.java): llave EC en el Keystore ligada a la huella. */
interface DeviceKeyPlugin {
  isAvailable(): Promise<{ available: boolean; reason: string }>;
  createKey(options: { alias: string }): Promise<{ publicKey: string }>;
  sign(options: { alias: string; challenge: string; title?: string; subtitle?: string; cancel?: string }): Promise<{ signature: string }>;
  deleteKey(options: { alias: string }): Promise<void>;
}
const DeviceKey = registerPlugin<DeviceKeyPlugin>('DeviceKey');

/** Lo único que se guarda en el teléfono: qué credencial usar. No es secreto sin la llave del Keystore. */
export interface BiometricEnrollment {
  credentialId: string;
  userId: string;
  firstName: string;
}

export type BiometricAvailability = 'available' | 'none-enrolled' | 'unavailable';

const STORAGE_KEY = 'ca.biometric';

/**
 * Acceso con huella en la app. El backend guarda la llave pública; para entrar, el teléfono firma
 * con su huella un reto de un solo uso. La contraseña nunca se guarda en el dispositivo.
 */
@Injectable({ providedIn: 'root' })
export class BiometricService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly transport = inject(PasswordTransportService);
  private readonly api = `${environment.apiUrl}/auth/device`;

  readonly enrollment = signal<BiometricEnrollment | null>(readEnrollment());

  async availability(): Promise<BiometricAvailability> {
    if (!isNativeApp()) return 'unavailable';
    try {
      const { available, reason } = await DeviceKey.isAvailable();
      if (available) return 'available';
      return reason === 'NONE_ENROLLED' ? 'none-enrolled' : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  isEnabledFor(userId: string | undefined): boolean {
    return !!userId && this.enrollment()?.userId === userId;
  }

  /** Activa la huella para el usuario con sesión. Pide la contraseña actual (la valida el backend). */
  async enable(user: User, currentPassword: string): Promise<void> {
    const alias = aliasFor(user.id);
    const challenge = (await firstValueFrom(
      this.http.post<ApiResponse<{ challenge: string }>>(`${this.api}/register/challenge`, {})
    )).data!.challenge;
    const { publicKey } = await DeviceKey.createKey({ alias });
    try {
      const { signature } = await DeviceKey.sign({
        alias, challenge,
        title: 'Activar acceso con huella',
        subtitle: 'Confirma con tu huella para activarlo en este teléfono',
        cancel: 'Cancelar'
      });
      const body = await sealPasswords(this.transport,
        { challenge, publicKey, signature, deviceName: deviceName(), currentPassword },
        { currentPassword: 'sealedCurrentPassword' });
      const response = await firstValueFrom(
        this.http.post<ApiResponse<{ credentialId: string }>>(`${this.api}/register`, body)
      );
      this.remember({ credentialId: response.data!.credentialId, userId: user.id, firstName: user.firstName });
    } catch (error) {
      // Sin registro en el servidor, la llave local no sirve: se borra.
      await DeviceKey.deleteKey({ alias }).catch(() => undefined);
      throw error;
    }
  }

  /** Entra con la huella. Devuelve el usuario con la sesión ya iniciada. */
  async login(): Promise<User> {
    const enrollment = this.enrollment();
    if (!enrollment) throw new Error('Este teléfono no tiene la huella activada.');
    const challenge = (await firstValueFrom(
      this.http.post<ApiResponse<{ challenge: string }>>(`${this.api}/challenge`, { credentialId: enrollment.credentialId })
    )).data!.challenge;
    let signature: string;
    try {
      ({ signature } = await DeviceKey.sign({
        alias: aliasFor(enrollment.userId), challenge,
        title: 'Entrar con huella',
        subtitle: `Hola, ${enrollment.firstName}`,
        cancel: 'Usar contraseña'
      }));
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'KEY_INVALIDATED' || code === 'KEY_MISSING') this.forget();
      throw error;
    }
    try {
      const response = await firstValueFrom(this.auth.deviceLogin(enrollment.credentialId, challenge, signature));
      return response.data!.user;
    } catch (error) {
      // 401 tras una firma válida localmente: la credencial se revocó (p. ej. al restablecer la contraseña).
      if ((error as { status?: number }).status === 401) await this.forgetWithKey(enrollment.userId);
      throw error;
    }
  }

  /** Desactiva la huella en este teléfono (servidor + llave local). */
  async disable(): Promise<void> {
    const enrollment = this.enrollment();
    if (!enrollment) return;
    try {
      await firstValueFrom(this.http.delete<ApiResponse<void>>(`${this.api}/${enrollment.credentialId}`));
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error;
    }
    await this.forgetWithKey(enrollment.userId);
  }

  private remember(enrollment: BiometricEnrollment): void {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollment)); } catch { /* sin almacenamiento */ }
    this.enrollment.set(enrollment);
  }

  private forget(): void {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* sin almacenamiento */ }
    this.enrollment.set(null);
  }

  private async forgetWithKey(userId: string): Promise<void> {
    this.forget();
    await DeviceKey.deleteKey({ alias: aliasFor(userId) }).catch(() => undefined);
  }
}

function aliasFor(userId: string): string {
  return `ca-device-${userId}`;
}

function readEnrollment(): BiometricEnrollment | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return value && typeof value.credentialId === 'string' && typeof value.userId === 'string' ? value : null;
  } catch {
    return null;
  }
}

/** Nombre legible del teléfono a partir del user agent de la WebView, p. ej. "Pixel 8 (Android 15)". */
export function deviceName(userAgent = navigator.userAgent): string {
  const match = /Android ([\d.]+);\s*([^;)]+)/.exec(userAgent);
  if (!match) return 'Dispositivo Android';
  const model = match[2].replace(/\s*Build\/.*$/, '').trim();
  return model && model !== 'K' ? `${model} (Android ${match[1]})` : `Android ${match[1]}`;
}
