import { memo } from 'react';
import type { Food } from '../../types';
import { ART, FoodDefs } from './foodArtKit';
import { drawingFor, fallback } from './foodArtMore';

export { FoodDefs };

/** Ilustración del alimento: por id si es de los frecuentes y, si no, por su nombre (ver foodArtMore). */
export const FoodDrawing = memo(function FoodDrawing({ food, className }: { food: Food; className?: string }) {
  const Draw = ART[food.id] ?? drawingFor(food.name) ?? (food.unit === 'ml' ? fallback.ml : fallback[food.category] ?? fallback.otros);
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {Draw()}
    </svg>
  );
});
