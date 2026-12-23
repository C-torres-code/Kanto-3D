import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// Al salir del editor, las etiquetas de medidas del 3D (que se pintan como HTML encima del lienzo) intentan quitarse
// de un contenedor que React ya quitó, y el navegador lanza un error. Si el nodo ya no está ahí, no hay nada que quitar.
const removeChild = Node.prototype.removeChild;
Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
  if (child.parentNode !== this) return child;
  return removeChild.call(this, child) as T;
};

// Si se publicó una versión nueva mientras la app estaba abierta, los archivos viejos ya no existen:
// en ese caso se recarga la página una vez para tomar la versión nueva.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('kanto-reload') ?? 0);
  if (Date.now() - last > 10_000) {
    event.preventDefault();
    sessionStorage.setItem('kanto-reload', String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Modo app instalable y sin internet (solo en la versión publicada)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
