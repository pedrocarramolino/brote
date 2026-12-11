import { useCallback, useEffect, useState } from 'react';

export type Route = 'hoy' | 'plan' | 'progreso' | 'compra' | 'perfil' | 'actividad' | 'recetas' | 'entreno';
const ROUTES: Route[] = ['hoy', 'plan', 'progreso', 'compra', 'perfil', 'actividad', 'recetas', 'entreno'];

export interface Location {
  route: Route;
  params: URLSearchParams;
}

function parse(): Location {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  // «entreno/…» lleva sus propias subrutas (las gestiona la sección Entreno)
  const head = path.split('/')[0];
  const route = (ROUTES.includes(head as Route) ? head : 'hoy') as Route;
  return { route, params: new URLSearchParams(query) };
}

/** Router mínimo basado en hash: funciona en cualquier alojamiento estático y conserva la sección al recargar. */
export function useHashRouter() {
  const [loc, setLoc] = useState<Location>(parse);
  useEffect(() => {
    const on = () => setLoc(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return loc;
}

/**
 * Navegación interna. Por defecto REEMPLAZA la entrada del historial en lugar de añadir una:
 * las pestañas de una app no forman una pila de «atrás». Así el gesto atrás del navegador
 * (borde izquierdo en Safari, gesto del trackpad) no recorre las secciones visitadas.
 */
export function navigate(route: Route, params?: Record<string, string>, opts: { push?: boolean } = {}) {
  const q = params ? `?${new URLSearchParams(params).toString()}` : '';
  const next = `#/${route}${q}`;
  if (window.location.hash === next) return;
  if (opts.push) {
    window.location.hash = next;
    return;
  }
  try {
    history.replaceState(history.state, '', next);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch {
    window.location.hash = next;
  }
}

/** Orden de las categorías principales para la navegación por gestos. */
export const TAB_ORDER: Route[] = ['hoy', 'recetas', 'entreno', 'progreso', 'perfil'];
/** Pestaña resaltada: el menú semanal y la compra cuelgan de Cocina; la actividad, de Entreno. */
export const tabOf = (r: Route): Route => (r === 'actividad' ? 'entreno' : r === 'compra' || r === 'plan' ? 'recetas' : r);

export function useNavigate() {
  return useCallback(navigate, []);
}
