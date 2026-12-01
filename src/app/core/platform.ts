import { Capacitor } from '@capacitor/core';

/**
 * true solo dentro de la app Android/iOS empaquetada con Capacitor; false en cualquier navegador.
 * Con esto la app activa su diseño propio (clase `ca-native` en <html>, ver styles/native.css)
 * sin cambiar nada de la web.
 */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform();

/** Marca <html> antes de arrancar Angular para que el primer pintado ya sea el de la app. */
export function markNativePlatform(root: HTMLElement = document.documentElement): void {
  if (!isNativeApp()) return;
  root.classList.add('ca-native', `ca-native--${Capacitor.getPlatform()}`);
}
