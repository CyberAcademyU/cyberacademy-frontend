import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { By } from '@angular/platform-browser';
import { ProfileComponent } from './profile';
import { ProfileService } from '../../core/services/profile';
import { Profile } from '../../core/models/profile.model';
import { AuthService } from '../../core/services/auth';
import { AdminMfaApi, AdminMfaState } from '../../core/services/admin-mfa';
import { MessagesService } from '../../core/services/messages';
import { GoogleButtonComponent } from '../auth/google-button';
import { ProfileEditDialogComponent } from './profile-edit-dialog';
import { ProfilePictureComponent } from './profile-picture';
import { vi } from 'vitest';

describe('perfil del administrador dentro del panel', () => {
  const profile = signal<Profile | null>(null);
  const update = vi.fn();
  const mfaState = signal<AdminMfaState | null>(null);
  const status = vi.fn();
  const mfa = (enrolled: boolean): AdminMfaState =>
    ({ enabled: true, enforced: false, enrolled, verified: false, canEnroll: !enrolled });

  beforeEach(() => {
    update.mockReset();
    mfaState.set(null);
    status.mockReset();
    status.mockImplementation(async () => mfaState());
    update.mockImplementation(() => of({ data: profile() }));
    profile.set({
      id: 'admin', role: 'ADMIN', email: 'admin@gmail.com', googleLinked: false,
      firstName: 'Miguel', lastName: 'Talavera', publicName: 'Miguel',
      createdAt: '2026-01-01T00:00:00Z', badges: [], activity: [],
      displayName: null, bio: null, country: null, avatar: null,
      showInLeaderboard: false, xp: 0, rank: null, totalRanked: 0,
      modulesCompleted: 0, modulesTotal: 0, averageScore: null,
      currentStreak: 0, longestStreak: 0,
      league: { code: 'RECLUTA', name: 'Recluta', minXp: 0, nextCode: null, nextName: null, nextMinXp: null },
    });
    TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideRouter([]),
        { provide: ProfileService, useValue: { profile, load: () => of({ data: profile() }), update } },
        { provide: AuthService, useValue: { currentUserSignal: profile } },
        { provide: AdminMfaApi, useValue: { state: mfaState, status } },
        { provide: MessagesService, useValue: { unreadCount: signal(0) } },
      ],
    });
  });

  function render(adminMfaEnabled = false, embedded = true) {
    mfaState.set(adminMfaEnabled ? mfa(false) : null);
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.componentRef.setInput('embedded', embedded);
    fixture.detectChanges();
    return fixture;
  }

  it('muestra datos y seguridad sin navegación ni estadísticas de estudiante', () => {
    const fixture = render();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('admin@gmail.com');
    expect(root.textContent).toContain('Administrador');
    expect(root.textContent).toContain('Cambiar contraseña');
    expect(root.querySelector('ca-app-header')).toBeNull();
    expect(root.querySelector('.stats')).toBeNull();
    expect(root.querySelector('.checklist-card')).toBeNull();
    expect(root.querySelector('.identity-edit')).toBeNull();
    expect(root.querySelector('ca-google-button')).not.toBeNull();
    expect(fixture.componentInstance.checklist().length).toBe(3);
  });

  it('muestra el enlace al segundo factor en Cuenta y seguridad para administradores web', () => {
    const root: HTMLElement = render(true).nativeElement;
    const account = root.querySelector('section[aria-labelledby="account-title"]');
    const link = account?.querySelector('a[href="/auth/admin-mfa"]');
    expect(account?.textContent).toContain('Sin configurar');
    expect(link?.textContent).toContain('Configurar segundo factor');
  });

  it('confirma que el autenticador está vinculado y actualiza el enlace', () => {
    const fixture = render(true);
    mfaState.set(mfa(true));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const account = root.querySelector('section[aria-labelledby="account-title"]');
    expect(account?.textContent).toContain('Autenticador vinculado');
    expect(account?.textContent).not.toContain('Sin configurar');
    expect(account?.querySelector('a[href="/auth/admin-mfa"]')?.textContent).toContain('Ver segundo factor');
  });

  it('consulta el estado desde el perfil independiente del administrador', async () => {
    status.mockImplementationOnce(async () => {
      const result = mfa(true);
      mfaState.set(result);
      return result;
    });
    const fixture = render(false, false);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(status).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Autenticador vinculado');
  });

  it('no repite la consulta que ya hizo el guard al montar el perfil dentro del panel', () => {
    render(true);
    expect(status).not.toHaveBeenCalled();
  });

  it('no consulta el MFA administrativo desde el perfil independiente del estudiante', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    render(false, false);
    expect(status).not.toHaveBeenCalled();
  });

  it('no confunde un fallo de consulta con un autenticador sin configurar', async () => {
    status.mockRejectedValueOnce(new Error('Estado no disponible'));
    const fixture = render(false, false);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se pudo consultar el estado del autenticador');
    expect(fixture.nativeElement.textContent).not.toContain('Sin configurar');
  });

  it('oculta el segundo factor cuando no está habilitado', () => {
    const root: HTMLElement = render().nativeElement;
    expect(root.querySelector('a[href="/auth/admin-mfa"]')).toBeNull();
  });

  it('no ofrece el segundo factor administrativo a estudiantes', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    const root: HTMLElement = render(true).nativeElement;
    expect(root.querySelector('a[href="/auth/admin-mfa"]')).toBeNull();
  });

  it('no ofrece vincular Google si ya está vinculado', () => {
    profile.update(p => ({ ...p!, googleLinked: true }));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('ca-google-button')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Cuenta vinculada');
  });

  it('no ofrece vincular Google para correos que no son Gmail', () => {
    profile.update(p => ({ ...p!, email: 'admin@example.com' }));
    expect(render().nativeElement.querySelector('ca-google-button')).toBeNull();
  });

  for (const role of ['ADMIN', 'STUDENT'] as const) {
    it(`actualiza Google y su check sin recargar para ${role}`, () => {
      profile.update(p => ({ ...p!, role }));
      const fixture = render();
      const button = fixture.debugElement.query(By.directive(GoogleButtonComponent)).componentInstance as GoogleButtonComponent;
      button.linkSucceeded.emit();
      fixture.detectChanges();
      expect(profile()?.googleLinked).toBe(true);
      expect(fixture.nativeElement.querySelector('.google-linked').textContent).toContain('Cuenta vinculada');
      expect(fixture.nativeElement.querySelector('.google-linked ca-icon')).not.toBeNull();
      // No desmontar el aviso de éxito hasta que terminen sus 3 segundos.
      expect(fixture.nativeElement.querySelector('ca-google-button')).not.toBeNull();
      button.linked.emit();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('ca-google-button')).toBeNull();
      expect(fixture.nativeElement.querySelector('.google-linked')).not.toBeNull();
    });
  }

  it('conserva el porcentaje de perfil para estudiantes', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    expect(render().nativeElement.querySelector('.checklist-card')).not.toBeNull();
  });

  it('no monta el diálogo de edición para el administrador', () => {
    const fixture = render();
    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-profile-edit-dialog')).toBeNull();
  });

  it('conserva Editar perfil para estudiantes', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('.identity-edit')).not.toBeNull();
  });

  it('muestra fotos y avatares del estudiante solo dentro de Editar perfil', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    const fixture = render();
    expect(fixture.nativeElement.querySelector('#account-title')?.parentElement.querySelector('app-profile-picture')).toBeNull();
    fixture.nativeElement.querySelector('.identity-edit').click();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('app-profile-edit-dialog');
    expect(dialog.querySelectorAll('app-profile-picture').length).toBe(1);
    expect(dialog.querySelectorAll('.avatar-choice').length).toBe(8);
    expect(dialog.textContent).toContain('Subir foto');
    expect(dialog.querySelector('.avatar-option')).toBeNull();
  });

  it('conserva las opciones de foto en el perfil del administrador', () => {
    const fixture = render();
    expect(fixture.nativeElement.querySelector('app-profile-picture')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.avatar-choice')).toBeNull();
  });

  it('guardar datos no restaura el avatar anterior tras subir una foto', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT', avatar: 'op-01' }));
    const fixture = render();
    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();
    profile.update(p => ({ ...p!, avatar: null, photoUrl: '/profile/photos/12345678-1234-1234-1234-123456789abc' }));
    fixture.detectChanges();
    const dialog = fixture.debugElement.query(By.directive(ProfileEditDialogComponent)).componentInstance as ProfileEditDialogComponent;
    dialog.save();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ avatar: '' }));
  });

  it('espera a que termine de guardar la foto antes de guardar otros datos', () => {
    profile.update(p => ({ ...p!, role: 'STUDENT' }));
    const fixture = render();
    fixture.componentInstance.editing.set(true);
    fixture.detectChanges();
    const picture = fixture.debugElement.query(By.directive(ProfilePictureComponent)).componentInstance as ProfilePictureComponent;
    const dialog = fixture.debugElement.query(By.directive(ProfileEditDialogComponent)).componentInstance as ProfileEditDialogComponent;
    picture.busyChange.emit(true);
    fixture.detectChanges();
    dialog.save();
    expect(update).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-profile-edit-dialog button[type="submit"]').disabled).toBe(true);
    picture.busyChange.emit(false);
    dialog.save();
    expect(update).toHaveBeenCalledTimes(1);
  });
});
