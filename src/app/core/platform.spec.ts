import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { isNativeApp, markNativePlatform } from './platform';
import { nativeEntryGuard } from './guards/native-entry-guard';

describe('Plataforma de la app', () => {
  it('en el navegador no es la app nativa ni marca <html>', () => {
    const root = document.createElement('html');
    expect(isNativeApp()).toBe(false);
    markNativePlatform(root);
    expect(root.classList.contains('ca-native')).toBe(false);
  });

  it('en el navegador la portada se sigue mostrando', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    const result = await TestBed.runInInjectionContext(() => nativeEntryGuard({} as never, {} as never));
    expect(result).toBe(true);
  });
});
