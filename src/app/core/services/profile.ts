import { Injectable, inject, signal } from '@angular/core';
import { HttpBackend, HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap, from, switchMap, catchError, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/user.model';
import {
  ChangePasswordRequest,
  Leaderboard,
  LeaderboardPeriod,
  Profile,
  UpdateProfileRequest
} from '../models/profile.model';
import { AuthService } from './auth';
import { ProfilePhotoTicket, prepareProfileThumbnail, verifiedUploadUrl } from './profile-photo-upload';
import { PasswordTransportService, sealPasswords } from './password-transport';

/** Perfil, XP, liga e insignias del usuario autenticado, y la clasificación. */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly http = inject(HttpClient);
  private readonly storageHttp = new HttpClient(inject(HttpBackend));
  private readonly apiUrl = environment.apiUrl;
  private readonly transport = inject(PasswordTransportService);

  /** Último perfil recibido: lo comparten la cabecera, el panel y la página de perfil. */
  readonly profile = signal<Profile | null>(null);

  constructor() {
    // Al cerrar sesión no debe quedar el perfil de otra persona en memoria
    inject(AuthService).sessionEnding.subscribe(() => this.profile.set(null));
  }

  private refreshing = false;

  /** Recarga en segundo plano (XP, liga, insignias). Ignora llamadas mientras hay una en curso. */
  refresh(): void {
    if (this.refreshing) return;
    this.refreshing = true;
    this.load().subscribe({
      complete: () => (this.refreshing = false),
      error: () => (this.refreshing = false)
    });
  }

  load(): Observable<ApiResponse<Profile>> {
    return this.http.get<ApiResponse<Profile>>(`${this.apiUrl}/profile`).pipe(
      tap(res => this.profile.set(res.data ?? null))
    );
  }

  update(data: UpdateProfileRequest): Observable<ApiResponse<Profile>> {
    return this.http.put<ApiResponse<Profile>>(`${this.apiUrl}/profile`, data).pipe(
      tap(res => this.profile.set(res.data ?? null))
    );
  }

  uploadPhoto(file: File): Observable<ApiResponse<Profile>> {
    return this.http.post<ApiResponse<ProfilePhotoTicket>>(`${this.apiUrl}/profile/photo/uploads`, {}).pipe(
      catchError(error => error.status === 404 ? of(null) : throwError(() => error)),
      switchMap(response => {
        if (response === null) return this.uploadLegacyPhoto(file);
        const ticket = response.data;
        if (!ticket) return throwError(() => new Error('No se pudo preparar la subida.'));
        const url = verifiedUploadUrl(ticket);
        return from(prepareProfileThumbnail(file)).pipe(
          switchMap(blob => this.storageHttp.put(url, blob, {
            headers: { 'content-type': 'image/jpeg', 'x-upsert': 'false' },
            responseType: 'text', withCredentials: false
          })),
          switchMap(() => this.http.post<ApiResponse<Profile>>(
            `${this.apiUrl}/profile/photo/uploads/${ticket.version}/complete`, {})),
        );
      }),
      tap(res => this.profile.set(res.data ?? null))
    );
  }

  private uploadLegacyPhoto(file: File): Observable<ApiResponse<Profile>> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<ApiResponse<Profile>>(`${this.apiUrl}/profile/photo`, body);
  }

  removePhoto(): Observable<ApiResponse<Profile>> {
    return this.http.delete<ApiResponse<Profile>>(`${this.apiUrl}/profile/photo`).pipe(
      tap(res => this.profile.set(res.data ?? null))
    );
  }

  chooseAvatar(avatar: string): Observable<ApiResponse<Profile>> {
    return this.http.put<ApiResponse<Profile>>(`${this.apiUrl}/profile/avatar`, { avatar }).pipe(
      tap(res => this.profile.set(res.data ?? null))
    );
  }

  /** Tras el cambio el backend invalida todas las sesiones, incluida esta. */
  changePassword(data: ChangePasswordRequest): Observable<ApiResponse<void>> {
    return from(sealPasswords(this.transport, data, {
      currentPassword: 'sealedCurrentPassword',
      newPassword: 'sealedNewPassword'
    })).pipe(
      switchMap(body => this.http.put<ApiResponse<void>>(`${this.apiUrl}/profile/password`, body))
    );
  }

  getLeaderboard(period: LeaderboardPeriod): Observable<ApiResponse<Leaderboard>> {
    const params = new HttpParams().set('period', period);
    return this.http.get<ApiResponse<Leaderboard>>(`${this.apiUrl}/leaderboard`, { params });
  }
}
