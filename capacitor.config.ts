import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cyberacademy.app',
  appName: 'Cyber Academy',
  webDir: 'dist/frontend/browser',
  // Assets locales, pero origen HTTPS del mismo sitio que la API para cookies Strict.
  // Requiere cap sync y recompilar el APK; no carga una web remota.
  server: {
    hostname: 'migueltalavera.site',
    androidScheme: 'https'
  },
  android: {
    backgroundColor: '#070709',
    allowMixedContent: false
  },
  plugins: {
    // Edge-to-edge: Capacitor inyecta --safe-area-inset-* y styles/native.css los usa para que
    // nada quede bajo la barra de estado ni bajo la de navegación de Android.
    SystemBars: {
      insetsHandling: 'css',
      // Iconos claros (hora, batería): la app tiene fondo oscuro.
      style: 'DARK',
      initialViewportFitValueHint: 'cover'
    }
  }
};

export default config;
