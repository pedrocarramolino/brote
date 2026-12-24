import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Food } from '../../types';

/* Los dibujos van en su propio archivo y se descargan después de arrancar: no retrasan la apertura de la app. */
const load = () => import('./foodDrawing');
const Drawing = lazy(() => load().then((m) => ({ default: m.FoodDrawing })));
const Defs = lazy(() => load().then((m) => ({ default: m.FoodDefs })));

/** Degradados compartidos por todos los dibujos. Se monta una sola vez, en AppShell. */
export function FoodDefs() {
  return <Suspense fallback={null}><Defs /></Suspense>;
}

export function FoodArt({ food, className }: { food: Food; className?: string }) {
  return <Suspense fallback={null}><Drawing food={food} className={className} /></Suspense>;
}

/** Miniatura para listas: solo se dibuja al acercarse a la pantalla (hay listas de 60 alimentos). */
export function FoodThumb({ food }: { food: Food }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setNear(true), { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return (
    <span ref={ref} className="food-thumb" aria-hidden="true" data-food-thumb>
      {near && <FoodArt food={food} className="h-full w-full" />}
    </span>
  );
}
