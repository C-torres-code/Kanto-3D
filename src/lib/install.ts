// Botón "Descargar la app": usa el aviso de instalación del navegador (PWA) cuando existe.
import { useEffect, useState } from 'react';

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach((l) => l()); });
}

export function isInstalled(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
}

export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const installed = isInstalled();
  const install = async (): Promise<'ok' | 'manual'> => {
    if (deferred) {
      await deferred.prompt();
      deferred = null;
      force((n) => n + 1);
      return 'ok';
    }
    return 'manual';
  };
  return { installed, canPrompt: !!deferred, install };
}

/** Instrucciones cuando el navegador no ofrece el aviso (iPhone, o ya se descartó) */
export function installHelp(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'En el iPhone: abre Kanto en Safari, toca Compartir (el cuadro con la flecha) y elige "Agregar a inicio".';
  if (/Android/i.test(ua)) return 'En Android: abre el menú de Chrome (⋮) y elige "Instalar app" o "Agregar a la pantalla principal".';
  return 'En el computador: en Chrome o Edge, toca el ícono de instalar en la barra de dirección (a la derecha) o el menú ⋮ › "Instalar Kanto 3D".';
}
