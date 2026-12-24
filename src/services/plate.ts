import type { AppData, Food, ISODate, MealSlot, QtyUnit } from '../types';
import { getFood } from './catalog';
import { toBaseAmount } from './dishes';
import { conflictingFoods, foodMacros, logEntryMacros } from './nutrition';
import { slotBudget } from './recommend';

/** «Monta tu plato»: qué alimentos se ofrecen, cuánto cabe y cómo se reparte el borde del plato. */

export interface PlateItem {
  foodId: string;
  quantity: number;
  unit: QtyUnit;
  /** posición del centro respecto al centro del plato, en fracciones de su radio (−1…1) */
  x: number;
  y: number;
  z: number;
}

const MORNING = ['pan_integral', 'huevo', 'aguacate', 'yogur', 'platano', 'fresas', 'kiwi', 'frutos_rojos', 'nueces', 'manzana', 'tofu', 'tomate_cherry'];
const TABLE: Record<MealSlot, string[]> = {
  desayuno: MORNING,
  mediamanana: ['yogur', 'platano', 'nueces', 'manzana', 'pan_integral', 'queso_fresco', 'kiwi', 'frutos_rojos', 'fresas', 'zanahoria', 'aguacate'],
  comida: ['salmon', 'arroz', 'aguacate', 'brocoli', 'huevo', 'tomate_cherry', 'pollo', 'garbanzos', 'patata', 'tofu', 'zanahoria', 'lechuga', 'pasta'],
  merienda: ['yogur', 'fresas', 'nueces', 'platano', 'pan_integral', 'queso_fresco', 'manzana', 'kiwi', 'frutos_rojos', 'zanahoria', 'aguacate'],
  cena: ['pollo', 'patata', 'lechuga', 'huevo', 'tomate_cherry', 'zanahoria', 'salmon', 'brocoli', 'tofu', 'lentejas', 'aguacate', 'arroz'],
};
export const TRAY_SIZE = 6;

/** Los seis alimentos de la bandeja: propios de esa comida y compatibles con el perfil (alergias, dieta, gustos). */
export function trayFoods(data: AppData, slot: MealSlot): Food[] {
  const bad = new Set(conflictingFoods(data, TABLE[slot].map((foodId) => ({ foodId })), data.profile).map((c) => c.foodId));
  return TABLE[slot].map((id) => getFood(data, id)).filter((f): f is Food => !!f && !bad.has(f.id)).slice(0, TRAY_SIZE);
}

/** kcal orientativas de la comida y lo que ya hay registrado en ella. */
export function plateBudget(data: AppData, date: ISODate, slot: MealSlot): { kcal: number; logged: number } {
  const logged = data.log
    .filter((l) => l.date === date && l.slot === slot && !l.snack)
    .reduce((a, l) => a + (logEntryMacros(data, l)?.kcal ?? 0), 0);
  return { kcal: Math.max(1, slotBudget(data, date, slot).kcal), logged: Math.round(logged) };
}

export function itemMacros(data: Pick<AppData, 'customFoods'>, it: Pick<PlateItem, 'foodId' | 'quantity' | 'unit'>) {
  const f = getFood(data, it.foodId);
  const base = f ? toBaseAmount(f, it.quantity, it.unit) : null;
  return f && base !== null ? foodMacros(f, base) : null;
}

export interface RimSegment {
  id: string;
  /** grados desde las 12 en punto, en sentido horario */
  start: number;
  sweep: number;
  /** tramo que pasa del objetivo: se dibuja encima, desde las 12 */
  over: boolean;
}

/**
 * Reparte el borde del plato: cada alimento ocupa su parte del objetivo. Si un alimento cruza el
 * objetivo se parte en dos: lo que cabe y lo que se pasa (que da como mucho una segunda vuelta).
 */
export function rimSegments(parts: { id: string; kcal: number }[], budget: number): RimSegment[] {
  const out: RimSegment[] = [];
  let at = 0;
  for (const p of parts) {
    const from = at;
    const to = Math.min(720, from + (Math.max(0, p.kcal) / budget) * 360);
    at = to;
    if (to <= from) continue;
    if (from < 360) out.push({ id: p.id, start: from, sweep: Math.min(to, 360) - from, over: false });
    // menos de un grado (≈ 2 kcal) no es pasarse: es redondeo
    if (to > 361) out.push({ id: p.id, start: Math.max(from, 360) - 360, sweep: to - Math.max(from, 360), over: true });
  }
  return out;
}

const SPOTS: [number, number][] = [[-0.3, -0.24], [0.3, -0.26], [0.02, 0.3], [-0.38, 0.22], [0.4, 0.2], [0, -0.02], [0, -0.44], [0.02, 0.46]];
/** Hueco libre del plato para un alimento que se añade con un toque (el más alejado de los demás). */
export function freeSpot(items: { x: number; y: number }[]): { x: number; y: number } {
  if (!items.length) return { x: 0, y: -0.02 };
  let best = SPOTS[0];
  let far = -1;
  for (const s of SPOTS) {
    const d = Math.min(...items.map((i) => Math.hypot(i.x - s[0], i.y - s[1])));
    if (d > far + 1e-6) [far, best] = [d, s];
  }
  return { x: best[0], y: best[1] };
}
