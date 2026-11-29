import { lazy, type ComponentType } from "react";

/** Importa un módulo y devuelve uno de sus componentes exportados por nombre. */
type Cargador<P> = () => Promise<ComponentType<P>>;

/**
 * Componente que se descarga recién cuando se muestra por primera vez (código en su propio
 * archivo). `precargar()` lo baja antes, sin mostrarlo: la segunda llamada usa el mismo módulo.
 *
 * Si el archivo ya no existe tras publicar una versión nueva, `main.tsx` recarga la página
 * (evento `vite:preloadError`).
 */
export function diferido<P extends object>(cargar: Cargador<P>) {
  const Componente = lazy(() => cargar().then((c) => ({ default: c })));
  return Object.assign(Componente, { precargar: () => void cargar().catch(() => {}) });
}

/** Ejecuta `fn` cuando el navegador está libre (o a los 2 s si no hay `requestIdleCallback`). */
export function cuandoEsteLibre(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(fn, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 2000);
  return () => window.clearTimeout(id);
}
