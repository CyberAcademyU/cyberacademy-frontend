import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { BiometricService, deviceName } from './biometric';
import { LoginComponent } from '../../features/auth/login/login';

describe('Acceso con huella', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideRouter([])] });
  });

  it('nombra el teléfono a partir del user agent de la WebView', () => {
    expect(deviceName('Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP4A.250105.002; wv) AppleWebKit/537.36'))
      .toBe('Pixel 8 (Android 15)');
    expect(deviceName('Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36')).toBe('Android 14');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('Dispositivo Android');
  });

  it('en el navegador no está disponible', async () => {
    const service = TestBed.inject(BiometricService);
    expect(await service.availability()).toBe('unavailable');
  });

  it('en el navegador el login no muestra "Entrar con huella" aunque haya datos guardados', async () => {
    localStorage.setItem('ca.biometric', JSON.stringify({ credentialId: 'c1', userId: 'u1', firstName: 'Ana' }));
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('.biometric-login')).toBeNull();
  });
});
