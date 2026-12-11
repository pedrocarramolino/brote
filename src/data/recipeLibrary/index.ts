import type { Recipe, RecipeTag } from '../../types';
import { BASE_FOODS } from '../foods';
import { LEGACY_RECIPES } from '../recipes';
import { finalize } from './build';
import { mediterraneanMeal } from './mediterranean';
import { classifyMeal } from './mealKind';
import { RETIRED_IDS, SLOT_OVERRIDE } from './retired';
import { PLAIN_TITLES, RETIRED_DEC } from './plainTitles';
import { DESAYUNOS } from './desayunos';
import { COMIDAS } from './comidas';
import { CENAS } from './cenas';
import { MEDIA_MANANA, MERIENDAS, POSTRES, SNACKS } from './ligeras';
import { DESAYUNOS_V3 } from './v3/desayunos';
import { COMIDAS_V3 } from './v3/comidas';
import { CENAS_V3 } from './v3/cenas';
import { MEDIA_MANANA_V3, MERIENDAS_V3, POSTRES_V3, SNACKS_V3 } from './v3/ligeras';
import { DESAYUNOS_V4, MEDIA_MANANA_V4, MERIENDAS_V4, POSTRES_V4, SNACKS_V4 } from './v4/ligeras';
import { CENAS_V4, COMIDAS_V4 } from './v4/principales';
import { HAMBURGUESAS_CENA, HAMBURGUESAS_COMIDA } from './v4/hamburguesas';
import { GNOCCHI_CENA, GNOCCHI_COMIDA } from './v5/gnocchi';
import { DESAYUNOS_V5 } from './v5/desayunos';
import { MEDIA_MANANA_V5, MERIENDAS_V5, POSTRES_V5, SNACKS_V5 } from './v5/ligeras';
import { COMIDAS_V5 } from './v5/comidas';
import { CENAS_V5 } from './v5/cenas';
import { COMIDAS_V6 } from './v6/comidas';
import { CENAS_V6 } from './v6/cenas';
import { CENAS_VEG_V6, COMIDAS_VEG_V6 } from './v6/vegetarianas';
import { DESAYUNOS_V6 } from './v6/desayunos';
import { CENAS_LIGERAS_V6 } from './v6/cenasLigeras';
import { CENAS_V7, COMIDAS_V7, DESAYUNOS_V7, MERIENDAS_V7, POSTRES_V7 } from './v7/recetas';
import { MED_COMIDAS_V6, MED_CENAS_V6, MED_DESAYUNOS_V6, MED_MERIENDAS_V6 } from './v6/mediterraneas';

const foods = new Map(BASE_FOODS.map((f) => [f.id, f]));

/** Etiquetas que se deducen de los datos (no se escriben a mano para que no se contradigan). */
function autoTags(r: Recipe): RecipeTag[] {
  let kcal = 0;
  let protein = 0;
  for (const i of r.ingredients) {
    const f = foods.get(i.foodId);
    if (!f) continue;
    kcal += (f.per100.kcal * i.amount) / 100;
    protein += (f.per100.protein * i.amount) / 100;
  }
  const main = r.category === 'comida' || r.category === 'cena';
  const tags = new Set<RecipeTag>(r.tags);
  if (protein >= (main ? 30 : 18)) tags.add('alta_proteina');
  else tags.delete('alta_proteina');
  if (r.minutes <= 15) tags.add('rapida');
  if (main && kcal < 420) tags.add('ligera');
  if (r.cuisine && !['espanola', 'mediterranea'].includes(r.cuisine)) tags.add('internacional');
  else tags.delete('internacional');
  return [...tags];
}

/** Todas las recetas, incluidas las retiradas (para menús e historial antiguos). */
const ALL_RECIPES: Recipe[] = [
  ...LEGACY_RECIPES, ...DESAYUNOS, ...MEDIA_MANANA, ...COMIDAS, ...MERIENDAS, ...CENAS, ...SNACKS, ...POSTRES,
  ...DESAYUNOS_V3, ...MEDIA_MANANA_V3, ...COMIDAS_V3, ...MERIENDAS_V3, ...CENAS_V3, ...SNACKS_V3, ...POSTRES_V3,
  ...DESAYUNOS_V4, ...MEDIA_MANANA_V4, ...COMIDAS_V4, ...HAMBURGUESAS_COMIDA, ...MERIENDAS_V4, ...CENAS_V4, ...HAMBURGUESAS_CENA,
  ...MED_COMIDAS_V6, ...MED_CENAS_V6, ...MED_DESAYUNOS_V6, ...MED_MERIENDAS_V6, ...DESAYUNOS_V6, ...COMIDAS_V6, ...CENAS_V6, ...COMIDAS_VEG_V6, ...CENAS_VEG_V6, ...CENAS_LIGERAS_V6, ...GNOCCHI_COMIDA, ...GNOCCHI_CENA, ...DESAYUNOS_V5, ...MEDIA_MANANA_V5, ...COMIDAS_V5, ...MERIENDAS_V5, ...CENAS_V5, ...SNACKS_V5, ...POSTRES_V5, ...SNACKS_V4, ...POSTRES_V4,
  ...COMIDAS_V7, ...CENAS_V7, ...DESAYUNOS_V7, ...MERIENDAS_V7, ...POSTRES_V7,
]
  .map(finalize)
  .map(classifyMeal)
  .map(mediterraneanMeal)
  .map((r) => ({ ...r, tags: autoTags(r) }))
  .map((r) => (SLOT_OVERRIDE[r.id] ? { ...r, slots: SLOT_OVERRIDE[r.id] } : r))
  // nombre claro en vez del título comercial que no decía qué era el plato (el anterior queda como alias)
  .map((r) => (PLAIN_TITLES[r.id] ? { ...r, title: PLAIN_TITLES[r.id], aka: r.title } : r));

const RETIRED = new Set<string>([...RETIRED_IDS, ...RETIRED_DEC]);

/** Biblioteca activa: lo que se propone, se busca y se muestra. */
export const RECIPE_LIBRARY: Recipe[] = ALL_RECIPES.filter((r) => !RETIRED.has(r.id));
/** Recetas retiradas: solo para resolver menús y registros antiguos que las usan. */
export const RETIRED_RECIPES: Recipe[] = ALL_RECIPES.filter((r) => RETIRED.has(r.id));

// Comprobaciones de integridad al cargar (fallan en desarrollo si hay datos incoherentes)
{
  const ids = new Set<string>();
  const names = new Set<string>();
  const titles = new Set<string>();
  const errors: string[] = [];
  for (const r of ALL_RECIPES) {
    if (ids.has(r.id)) errors.push(`Receta duplicada: ${r.id}`);
    const n = r.name.toLowerCase();
    if (names.has(n)) errors.push(`Nombre de receta duplicado: ${r.name} (${r.id})`);
    const t = (r.title ?? '').toLowerCase();
    if (titles.has(t)) errors.push(`Nombre comercial duplicado: ${r.title} (${r.id})`);
    ids.add(r.id);
    names.add(n);
    titles.add(t);
  }
  for (const id of Object.keys(PLAIN_TITLES)) if (!ids.has(id)) errors.push(`Nombre claro de una receta que no existe: ${id}`);
  if (errors.length) throw new Error(errors.join('\n'));
}

{
  const missing = [...RETIRED].filter((id) => !ALL_RECIPES.some((r) => r.id === id));
  if (missing.length) throw new Error(`Recetas retiradas que no existen: ${missing.join(', ')}`);
  const badSlots = Object.keys(SLOT_OVERRIDE).filter((id) => !ALL_RECIPES.some((r) => r.id === id));
  if (badSlots.length) throw new Error(`Franjas corregidas de recetas que no existen: ${badSlots.join(', ')}`);
}
