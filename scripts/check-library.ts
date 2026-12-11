/**
 * Comprobación de la biblioteca de recetas y del planificador.
 * Uso: npm run check:library
 */
import { RECIPE_LIBRARY } from '../src/data/recipeLibrary';
import { DESAYUNOS_V5 } from '../src/data/recipeLibrary/v5/desayunos';
import { MEDIA_MANANA_V5, MERIENDAS_V5, POSTRES_V5, SNACKS_V5 } from '../src/data/recipeLibrary/v5/ligeras';
import { COMIDAS_V5 } from '../src/data/recipeLibrary/v5/comidas';
import { CENAS_V5 } from '../src/data/recipeLibrary/v5/cenas';
import { GNOCCHI_CENA, GNOCCHI_COMIDA } from '../src/data/recipeLibrary/v5/gnocchi';
import { COMIDAS_V6 } from '../src/data/recipeLibrary/v6/comidas';
import { CENAS_V6 } from '../src/data/recipeLibrary/v6/cenas';
import { CENAS_VEG_V6, COMIDAS_VEG_V6 } from '../src/data/recipeLibrary/v6/vegetarianas';
import { RETIRED_IDS, SLOT_OVERRIDE } from '../src/data/recipeLibrary/retired';
import { DESAYUNOS_V6 } from '../src/data/recipeLibrary/v6/desayunos';
import { CENAS_LIGERAS_V6 } from '../src/data/recipeLibrary/v6/cenasLigeras';
import { getFood } from '../src/services/catalog';
import { PANTRY_STARTERS, cookableRecipes, pantryMatch } from '../src/services/pantry';
import { mealProfile } from '../src/data/recipeLibrary/mealKind';
import { kindOf, recommend, slotBudget } from '../src/services/recommend';
import { getRecipe } from '../src/services/catalog';
import CURATED from '../src/data/foodDb/curated.json';
import { starchGrams, vegGrams } from '../src/data/recipeLibrary/mediterranean';
import { equivalencesFor, familyOf } from '../src/services/equivalences';
import { BASE_FOODS } from '../src/data/foods';
import { baseProfile, createUserData } from '../src/data/demo';
import { acceptWeek, candidatesFor, generateWeek, regenerateDay, regenerateWeek } from '../src/services/planner';
import { buildShoppingList } from '../src/services/shopping';
import { dayTotals, mealIngredients, plannedMealNutrition } from '../src/services/nutrition';
import { foodMacros } from '../src/services/nutrition';
import { FoodIndex } from '../src/services/foodSearch';
import { OFFICIAL_FOODS } from '../src/data/foods';
const recipeTitleOf = (id: string | null) => { const r = RECIPE_LIBRARY.find((x) => x.id === id); return r?.title ?? r?.name; };
import { addDays, startOfWeek } from '../src/lib/dates';
import type { AppData, UserProfile } from '../src/types';

const foods = new Map(BASE_FOODS.map((f) => [f.id, f]));
const problems: string[] = [];
const warn: string[] = [];

const RANGE: Record<string, [number, number]> = {
  desayuno: [180, 700], mediamanana: [80, 380], comida: [300, 950], cena: [220, 800], merienda: [100, 480], snack: [40, 330], postre: [80, 420],
};
const byCat: Record<string, number> = {};
const cuisines: Record<string, number> = {};
const mains: Record<string, number> = {};

for (const r of RECIPE_LIBRARY) {
  byCat[r.category] = (byCat[r.category] ?? 0) + 1;
  cuisines[r.cuisine ?? '—'] = (cuisines[r.cuisine ?? '—'] ?? 0) + 1;
  mains[r.main] = (mains[r.main] ?? 0) + 1;
  if (!r.title || r.title.length < 4) problems.push(`${r.id}: sin nombre comercial`);
  if (r.title && r.title.length > 32) warn.push(`${r.id}: nombre comercial largo (${r.title.length}): ${r.title}`);
  if (!r.cuisine) problems.push(`${r.id}: sin cocina`);
  if (r.name.length < 12) warn.push(`${r.id}: descripción corta «${r.name}»`);
  if (!r.steps.length || r.steps.some((s) => s.length < 8)) problems.push(`${r.id}: pasos incompletos`);
  if (!r.ingredients.length) problems.push(`${r.id}: sin ingredientes`);
  if (!(r.servings >= 1)) problems.push(`${r.id}: raciones no válidas`);
  if (!(r.minutes > 0)) problems.push(`${r.id}: tiempo no válido`);
  let kcal = 0, protein = 0, carbs = 0, fat = 0;
  for (const i of r.ingredients) {
    const f = foods.get(i.foodId);
    if (!f) { problems.push(`${r.id}: alimento ${i.foodId} no existe`); continue; }
    if (i.amount > 450) warn.push(`${r.id}: ${i.foodId} ${i.amount} g por ración`);
    kcal += f.per100.kcal * i.amount / 100; protein += f.per100.protein * i.amount / 100;
    carbs += f.per100.carbs * i.amount / 100; fat += f.per100.fat * i.amount / 100;
  }
  const atw = protein * 4 + carbs * 4 + fat * 9;
  if (Math.abs(atw - kcal) / Math.max(kcal, 1) > 0.25 && kcal > 60) warn.push(`${r.id}: kcal ${kcal.toFixed(0)} vs Atwater ${atw.toFixed(0)}`);
  const [lo, hi] = RANGE[r.category];
  if (kcal < lo || kcal > hi) warn.push(`${r.id} (${r.category}): ${kcal.toFixed(0)} kcal por ración fuera de [${lo}, ${hi}]`);
}

console.log(`Recetas: ${RECIPE_LIBRARY.length}`);
console.log('Por categoría:', byCat);
console.log('Por cocina:', cuisines);
console.log('Por ingrediente principal:', mains);
if (warn.length) console.log(`\nAvisos (${warn.length}):\n- ` + warn.join('\n- '));
/* ---------------- Simulación del planificador ---------------- */
function simulate(label: string, profile: Partial<UserProfile>, weeks = 8) {
  const data: AppData = createUserData(baseProfile({ name: 'Prueba', targets: { kcal: 2000 }, ...profile }));
  let monday = startOfWeek('2026-01-05');
  data.plan = {};
  let inWeek = 0, in4 = 0, consecutive = 0, total = 0, mains = 0;
  const pools = Object.fromEntries(data.profile.mealSlots.map((sl) => [sl, candidatesFor(data, sl).length]));
  // con al menos 35 recetas por franja (7 días × 5 semanas) no debería repetirse nada en 4 semanas
  const mainPool = new Set([...candidatesFor(data, 'comida'), ...candidatesFor(data, 'cena')].map((r) => r.id)).size;
  // margen: además de no repetir, el menú alterna proteínas y ajusta calorías, así que hace falta algo más que el mínimo teórico (35)
  const enough = Object.values(pools).every((n) => n >= 45) && mainPool >= 90;
  const kinds: Record<string, number> = {};
  for (let w = 0; w < weeks; w++, monday = addDays(monday, 7)) {
    const meals = generateWeek(data, monday);
    data.plan[monday] = meals;
    const ids = meals.map((m) => m.recipeId!);
    inWeek += ids.length - new Set(ids).size;
    const prev = new Set<string>();
    for (let k = 1; k <= 4; k++) for (const m of data.plan[addDays(monday, -7 * k)] ?? []) prev.add(m.recipeId!);
    in4 += ids.filter((id) => prev.has(id)).length;
    total += ids.length;
    const seq = meals.filter((m) => m.slot === 'comida' || m.slot === 'cena').map((m) => RECIPE_LIBRARY.find((r) => r.id === m.recipeId)!.main);
    mains += seq.length;
    seq.forEach((k) => (kinds[k] = (kinds[k] ?? 0) + 1));
    for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) consecutive++;
    for (const m of meals) if (!RECIPE_LIBRARY.find((r) => r.id === m.recipeId)) problems.push(`${label}: receta inexistente en el menú`);
  }
  console.log(`\nSimulación «${label}» (${weeks} semanas, ${total} platos): repetidos en la semana ${inWeek}, repetidos de las 4 semanas anteriores ${in4}, principal igual en comidas principales consecutivas ${consecutive}/${mains}`);
  console.log('  Recetas compatibles por franja:', pools);
  console.log('  Proteínas en comida y cena:', kinds);
  if (inWeek > 0 && Object.values(pools).every((n) => n >= 7)) problems.push(`${label}: hay recetas repetidas dentro de una semana`);
  if (in4 > 0 && enough) problems.push(`${label}: la rotación de 4 semanas no se respeta (${in4})`);
  return data;
}

const sim = simulate('omnívoro', {});
simulate('vegetariano sin gluten', { dietType: 'vegetariana', allergies: ['gluten'] });
simulate('sin pescado ni lactosa, 30 min', { allergies: ['pescado', 'marisco', 'lactosa'], cookingTime: 30 });

// Sustituciones: aceptar la semana, cambiar un día y regenerar no tocan lo aceptado ni otros días
{
  const monday = Object.keys(sim.plan).sort().pop()!;
  const before = JSON.stringify(sim.plan[monday].filter((m) => m.date !== monday));
  regenerateDay(sim, monday, 'x1');
  const after = JSON.stringify(sim.plan[monday].filter((m) => m.date !== monday));
  if (before !== after) problems.push('Cambiar un día modifica otros días');
  acceptWeek(sim, monday);
  const snap = JSON.stringify(sim.plan[monday].map((m) => m.recipeId));
  const changed = regenerateWeek(sim, monday, monday, 'x2');
  if (changed !== 0 || snap !== JSON.stringify(sim.plan[monday].map((m) => m.recipeId))) problems.push('Regenerar cambia platos aceptados');
  sim.plan[monday].forEach((m) => (m.accepted = false));
  const changed2 = regenerateWeek(sim, monday, monday, 'x3');
  if (changed2 === 0) problems.push('Regenerar no propone nada nuevo');
  // lista de la compra: agrupa sin duplicados y conserva lo manual
  sim.shopping[monday] = { checked: {}, qty: {}, removed: {}, manual: [{ id: 'man1', name: 'Papel de cocina', qty: '1', category: 'otros', checked: false }] };
  const list = buildShoppingList(sim, monday);
  const keys = list.groups.flatMap((g) => g.items.map((i) => i.key));
  if (keys.length !== new Set(keys).size) problems.push('Lista de la compra con duplicados');
  if (!keys.includes('man1')) problems.push('La lista de la compra pierde productos manuales');
  regenerateDay(sim, addDays(monday, 2), 'x4');
  if (!buildShoppingList(sim, monday).groups.some((g) => g.items.some((i) => i.key === 'man1'))) problems.push('Al cambiar un día se pierde un producto manual');
  // Comida libre: no suma, no entra en la compra y se respeta al regenerar
  {
    const fm = sim.plan[monday].find((m) => m.slot === 'comida' && m.status === 'pendiente')!;
    const freeRecipe = fm.recipeId;
    const shopBefore = buildShoppingList(sim, monday).total;
    fm.free = true;
    const n = plannedMealNutrition(sim, fm).macros;
    const shopAfter = buildShoppingList(sim, monday);
    regenerateWeek(sim, monday, monday, 'free1');
    regenerateDay(sim, fm.date, 'free2');
    const still = sim.plan[monday].find((m) => m.id === fm.id);
    if (n !== null) problems.push('La comida libre suma calorías previstas');
    if (!still?.free || still.recipeId !== freeRecipe) problems.push('Regenerar cambia o quita una comida libre');
    const usedIn = shopAfter.groups.flatMap((g) => g.items).some((i) => i.usedIn.length && i.usedIn.every((u) => u === recipeTitleOf(freeRecipe)));
    console.log(`\nComida libre: sin calorías previstas ${n === null ? 'sí' : 'NO'}; se conserva al regenerar ${still?.free ? 'sí' : 'NO'}; lista de la compra ${shopBefore} → ${shopAfter.total} productos`);
    if (usedIn) problems.push('La comida libre sigue en la lista de la compra');
  }
  console.log(`\nSustituciones: regenerar tras aceptar cambió ${changed} platos; sin aceptar, ${changed2}. Lista de la compra: ${keys.length} productos sin duplicados.`);
}

// ---------------------------------------------------------------------------
// Postres en el plan y alimentos añadidos a una comida
{
  const months: [string, string][] = [['2026-11-09', 'noviembre'], ['2026-07-06', 'julio']];
  for (const [monday, label] of months) {
    const d = createUserData(baseProfile({ name: 'Postres' }));
    d.profile.targets = { ...d.profile.targets, kcal: 2000 };
    d.plan = {};
    const week = generateWeek(d, monday, { seed: 'postres' });
    const mains = week.filter((m) => m.slot === 'comida' || m.slot === 'cena');
    const withDessert = mains.filter((m) => m.extras?.some((e) => e.kind === 'postre'));
    const fruits = withDessert.flatMap((m) => m.extras!.map((e) => e.foodId));
    const offSeason = label === 'noviembre' ? fruits.filter((f) => ['sandia', 'melon', 'cerezas', 'melocoton', 'albaricoque'].includes(f)) : fruits.filter((f) => ['mandarina', 'caqui', 'naranja'].includes(f));
    const target = d.profile.targets.kcal;
    const dayDiff = [...new Set(week.map((m) => m.date))].map((date) => { d.plan[monday] = week; return Math.abs(dayTotals(d, date).planned.kcal - target) / target; });
    console.log(`\nPostres (${label}): ${withDessert.length} de ${mains.length} comidas y cenas · ${[...new Set(fruits)].join(', ')} · desviación media del objetivo diario ${(dayDiff.reduce((a, b) => a + b, 0) / dayDiff.length * 100).toFixed(1)} %`);
    if (withDessert.length < mains.length * 0.25 || withDessert.length > mains.length * 0.75) problems.push(`Postres: proporción fuera de rango en ${label} (${withDessert.length}/${mains.length})`);
    if (offSeason.length) problems.push(`Postres fuera de temporada en ${label}: ${offSeason.join(', ')}`);
    if (new Set(fruits).size < 4) problems.push(`Postres poco variados en ${label}`);
    if (dayDiff.some((x) => x > 0.35)) problems.push(`Con postres, algún día se aleja más de un 35 % del objetivo (${label})`);
  }
  // alergia a la lactosa: nunca yogur de postre
  const lac = createUserData(baseProfile({ name: 'Sin lactosa', allergies: ['lactosa'] } as Partial<UserProfile>));
  const lacWeek = generateWeek(lac, '2026-11-09', { seed: 'lac' });
  if (lacWeek.some((m) => m.extras?.some((e) => e.foodId.startsWith('yogur')))) problems.push('Postre con lactosa para un perfil con alergia');

  // alimento añadido: suma a la comida y al día, entra en la compra, no escala con la ración, receta intacta
  const d = createUserData(baseProfile({ name: 'Extras' }));
  const monday = '2026-11-09';
  d.plan = { [monday]: generateWeek(d, monday, { seed: 'extras' }) };
  const meal = d.plan[monday].find((m) => m.slot === 'comida' && !m.extras)!;
  const recipe = RECIPE_LIBRARY.find((r) => r.id === meal.recipeId)!;
  const recipeJson = JSON.stringify(recipe);
  const before = plannedMealNutrition(d, meal).macros!.kcal;
  const pan = foods.get('pan')!;
  meal.extras = [{ id: 'e1', foodId: 'pan', amount: 40, kind: 'extra' }];
  const after = plannedMealNutrition(d, meal).macros!.kcal;
  const expected = foodMacros(pan, 40).kcal;
  meal.portion = 1.5;
  const extraRow = mealIngredients(d, meal).find((i) => i.extra === 'e1')!;
  const shop = buildShoppingList(d, monday).groups.flatMap((g) => g.items).find((i) => i.key === 'pan');
  console.log(`Alimento añadido: ${recipeTitleOf(recipe.id)} ${before.toFixed(0)} → ${after.toFixed(0)} kcal (+${expected.toFixed(0)} de 40 g de pan); con ración ×1,5 el pan sigue siendo ${(extraRow.amount * meal.portion).toFixed(0)} g; en la compra: ${shop?.qty}`);
  if (Math.abs(after - before - expected) > 0.01) problems.push('El alimento añadido no suma bien a la comida');
  if (Math.abs(extraRow.amount * meal.portion - 40) > 0.01) problems.push('El alimento añadido cambia al ajustar la ración');
  if (!shop) problems.push('El alimento añadido no entra en la lista de la compra');
  if (JSON.stringify(RECIPE_LIBRARY.find((r) => r.id === recipe.id)) !== recipeJson) problems.push('Añadir un alimento modifica la receta original');
  // regenerar la semana no quita lo añadido a una comida aceptada
  meal.accepted = true;
  regenerateWeek(d, monday, monday, 'extras2');
  if (!d.plan[monday].find((m) => m.id === meal.id)?.extras?.length) problems.push('Regenerar quita los alimentos añadidos de una comida aceptada');
}

// ---------------------------------------------------------------------------
// Hamburguesas: alimentos y recetas
{
  const burgerFoods = [...foods.values()].filter((f) => /^hamburguesa_/.test(f.id));
  const kinds = ['ternera', 'pollo', 'pavo', 'cerdo', 'cordero', 'wagyu', 'vegetal', 'mixta', 'venado', 'bisonte'];
  const missing = kinds.filter((k) => !burgerFoods.some((f) => f.id.includes(k)));
  const burgerRecipes = RECIPE_LIBRARY.filter((r) => /burger|hamburguesa/i.test(r.id));
  const idx = new FoodIndex();
  idx.add([...foods.values()], 6);
  idx.add(OFFICIAL_FOODS, 4);
  const found = idx.search('burger wagyu', { limit: 5 }).map((f) => f.name);
  console.log(`\nHamburguesas: ${burgerFoods.length} alimentos (${burgerFoods.map((f) => `${f.name.replace('Hamburguesa ', '').replace(' (hecha)', '')} ${Math.round(f.per100.kcal)}`).join(', ')} kcal/100 g) · ${burgerRecipes.length} recetas · «burger wagyu» → ${found[0]}`);
  if (missing.length) problems.push(`Faltan hamburguesas de: ${missing.join(', ')}`);
  if (burgerRecipes.length < 20) problems.push(`Pocas recetas de hamburguesa (${burgerRecipes.length})`);
  if (!burgerFoods.every((f) => f.source === 'usda' || (f.source === 'estimacion' && !!f.ref))) problems.push('Hamburguesa sin fuente o sin explicar la estimación');
  if (!/wagyu/i.test(found[0] ?? '')) problems.push('Buscar «burger wagyu» no encuentra la hamburguesa de wagyu');
  const vegan = createUserData(baseProfile({ name: 'Vegana', dietType: 'vegana' } as Partial<UserProfile>));
  if (!candidatesFor(vegan, 'comida').some((r) => /burger/.test(r.id))) problems.push('No hay hamburguesas para perfiles veganos');
  if (candidatesFor(vegan, 'comida').some((r) => r.ingredients.some((i) => i.foodId === 'hamburguesa_vegetal'))) problems.push('Se propone la hamburguesa vegetal (puede llevar huevo) a un perfil vegano');
}

// ---------------------------------------------------------------------------
// Gnocchi y las 200 recetas v5 con los últimos alimentos incorporados
{
  const recent = new Set<string>([
    ...(CURATED as { added: { id: string }[] }).added.map((a) => a.id),
    'leche_entera_sin_lactosa', 'leche_semi_sin_lactosa', 'leche_desnatada_sin_lactosa', 'hamburguesa_wagyu', 'hamburguesa_mixta', 'gnocchi',
  ]);
  const v5 = [...DESAYUNOS_V5, ...MEDIA_MANANA_V5, ...COMIDAS_V5, ...MERIENDAS_V5, ...CENAS_V5, ...SNACKS_V5, ...POSTRES_V5];
  const withoutRecent = v5.filter((r) => !r.ingredients.some((i) => recent.has(i.foodId)));
  const used = new Set(v5.flatMap((r) => r.ingredients.map((i) => i.foodId)).filter((id) => recent.has(id)));
  const gnocchi = RECIPE_LIBRARY.filter((r) => r.ingredients.some((i) => i.foodId === 'gnocchi'));
  const byCat = v5.reduce<Record<string, number>>((a, r) => ((a[r.category] = (a[r.category] ?? 0) + 1), a), {});
  console.log(`\nRecetas v5: ${v5.length} (${Object.entries(byCat).map(([k, v]) => `${v} ${k}`).join(', ')}) · usan ${used.size} de los ${recent.size} últimos alimentos · gnocchi: ${gnocchi.length} recetas (${GNOCCHI_COMIDA.length + GNOCCHI_CENA.length} nuevas)`);
  if (v5.length !== 200) problems.push(`Se esperaban 200 recetas v5 y hay ${v5.length}`);
  if (withoutRecent.length) problems.push(`Recetas v5 sin ninguno de los últimos alimentos: ${withoutRecent.map((r) => r.id).join(', ')}`);
  if (gnocchi.length < 12) problems.push(`Pocas recetas con gnocchi (${gnocchi.length})`);
  if (used.size < 80) problems.push(`Las recetas v5 usan pocos alimentos nuevos distintos (${used.size})`);
}

// ---------------------------------------------------------------------------
// Patrón de dieta mediterránea en las comidas de mediodía y en el menú
{
  const lunches = RECIPE_LIBRARY.filter((r) => r.slots.includes('comida'));
  const noVeg = lunches.filter((r) => vegGrams(r) < 60).map((r) => r.id);
  const noStarch = lunches.filter((r) => starchGrams(r) < 25).map((r) => r.id);
  const d = createUserData(baseProfile({ name: 'Mediterránea', targets: { kcal: 2000 } } as Partial<UserProfile>));
  d.plan = {};
  let monday = startOfWeek('2026-03-02');
  const weeks: { fish: number; legumes: number; red: number; processed: number }[] = [];
  const PROC = /^(chorizo|salchichon|fuet|panceta|bacon|salchichas_pollo|hamburguesa_(ternera|vacuno_85|vacuno_75|vacuno_70|mixta|wagyu|cerdo|pollo_empanada))$/;
  for (let w = 0; w < 6; w++, monday = addDays(monday, 7)) {
    const week = generateWeek(d, monday);
    d.plan[monday] = week;
    const mains = week.filter((m) => m.slot === 'comida' || m.slot === 'cena').map((m) => RECIPE_LIBRARY.find((r) => r.id === m.recipeId)!);
    weeks.push({
      fish: mains.filter((r) => ['pescado_blanco', 'pescado_azul', 'atun', 'marisco'].includes(r.main)).length,
      legumes: mains.filter((r) => r.main === 'legumbre').length,
      red: mains.filter((r) => ['ternera', 'cerdo'].includes(r.main)).length,
      processed: mains.filter((r) => r.ingredients.some((i) => PROC.test(i.foodId) && i.amount >= 30)).length,
    });
  }
  console.log(`\nDieta mediterránea: ${lunches.length} recetas de mediodía, sin verdura ${noVeg.length}, sin hidratos ${noStarch.length} · por semana (pescado/legumbre/carne roja/procesado): ${weeks.map((w) => `${w.fish}/${w.legumes}/${w.red}/${w.processed}`).join('  ')}`);
  if (noVeg.length) problems.push(`Comidas de mediodía sin verdura: ${noVeg.slice(0, 8).join(', ')}`);
  if (noStarch.length) problems.push(`Comidas de mediodía sin pan, cereal, patata ni legumbre: ${noStarch.slice(0, 8).join(', ')}`);
  if (weeks.some((w) => w.processed > 1)) problems.push('Más de una comida con carne procesada en una semana');
  if (weeks.some((w) => w.fish < 2 || w.legumes < 2)) problems.push('Alguna semana con menos de 2 pescados o 2 legumbres');
  if (weeks.some((w) => w.red > 3)) problems.push('Alguna semana con más de 3 comidas de carne roja');
}

// ---------------------------------------------------------------------------
// Equivalencias con sentido: primero la misma familia y nada fuera de lugar en esa comida
{
  const d = createUserData(baseProfile({ name: 'Equivalencias' }));
  const top = (id: string, amt: number, slot: 'desayuno' | 'comida' | 'cena') => equivalencesFor(d, id, amt, { slot })?.items.slice(0, 6) ?? [];
  const pan = top('pan', 60, 'desayuno');
  const grainsAtBreakfast = equivalencesFor(d, 'pan', 60, { slot: 'desayuno' })!.items.filter((e) => ['granos', 'tuberculos'].includes(familyOf(e.food.id)?.id ?? ''));
  console.log(`\nEquivalencias: pan (desayuno) → ${pan.map((e) => e.food.name).join(', ')} · merluza → ${top('merluza', 150, 'cena').slice(0, 3).map((e) => e.food.name).join(', ')} · leche → ${top('leche', 200, 'desayuno').slice(0, 3).map((e) => e.food.name).join(', ')}`);
  if (pan[0]?.food.id !== 'pan_integral' || !pan.every((e) => familyOf(e.food.id)?.id === 'panes')) problems.push('Las equivalencias del pan no empiezan por otros panes');
  if (grainsAtBreakfast.length) problems.push(`En el desayuno se propone cambiar el pan por ${grainsAtBreakfast.map((e) => e.food.name).join(', ')}`);
  if (!top('merluza', 150, 'cena').slice(0, 3).every((e) => familyOf(e.food.id)?.id === 'pescado_blanco')) problems.push('La merluza no se cambia primero por otro pescado blanco');
  const covered = new Set(RECIPE_LIBRARY.flatMap((r) => r.ingredients.map((i) => i.foodId)).filter((id) => familyOf(id)));
  const used = new Set(RECIPE_LIBRARY.flatMap((r) => r.ingredients.filter((i) => i.amount >= 40).map((i) => i.foodId)));
  const without = [...used].filter((id) => !covered.has(id));
  console.log(`  Ingredientes principales con equivalencias: ${used.size - without.length} de ${used.size}${without.length ? ` (sin familia: ${without.slice(0, 12).join(', ')}…)` : ''}`);
}

// ---------------------------------------------------------------------------
// Cocina española de diario (v6) y recetas retiradas por no tener sentido
{
  const v6 = [...COMIDAS_V6, ...CENAS_V6, ...COMIDAS_VEG_V6, ...CENAS_VEG_V6, ...CENAS_LIGERAS_V6];
  const cucharaCena = [...CENAS_V6, ...CENAS_VEG_V6, ...CENAS_LIGERAS_V6].filter((r) => /^(veg-|cl-)?(caldo|sopa|crema|gazpacho|salmorejo|vichyssoise)/.test(r.id.slice(3)));
  const notSpanish = v6.filter((r) => r.cuisine !== 'espanola').map((r) => r.id);
  const leaked = RECIPE_LIBRARY.filter((r) => RETIRED_IDS.has(r.id)).map((r) => r.id);
  const unresolved = [...RETIRED_IDS].filter((id) => !getRecipe({ customRecipes: [] }, id));
  // un año de menús: nunca se propone una receta retirada; peso de la cocina española y mediterránea
  const d = createUserData(baseProfile({ name: 'España' }));
  d.plan = {};
  let monday = startOfWeek('2026-01-05');
  let proposedRetired = 0;
  let mains = 0;
  let local = 0;
  const v6Used = new Set<string>();
  for (let w = 0; w < 52; w++, monday = addDays(monday, 7)) {
    const week = generateWeek(d, monday);
    d.plan[monday] = week;
    for (const m of week) {
      if (RETIRED_IDS.has(m.recipeId ?? '')) proposedRetired++;
      if (m.slot !== 'comida' && m.slot !== 'cena') continue;
      const r = getRecipe(d, m.recipeId)!;
      mains++;
      if (r.cuisine === 'espanola' || r.cuisine === 'mediterranea') local++;
      if (r.id.startsWith('es-')) v6Used.add(r.id);
    }
  }
  console.log(`\nCocina española de diario: ${v6.length} recetas nuevas (${COMIDAS_V6.length + COMIDAS_VEG_V6.length} comidas, ${CENAS_V6.length + CENAS_VEG_V6.length + CENAS_LIGERAS_V6.length} cenas (${CENAS_LIGERAS_V6.length} ligeras), ${COMIDAS_VEG_V6.length + CENAS_VEG_V6.length} vegetarianas sin gluten, ${cucharaCena.length} caldos, sopas y cremas) · retiradas ${RETIRED_IDS.size} · en un año de menús: ${Math.round((local / mains) * 100)} % de comidas y cenas españolas o mediterráneas, ${v6Used.size} recetas nuevas usadas, ${proposedRetired} retiradas propuestas`);
  if (v6.length < 120) problems.push(`Se esperaban al menos 120 recetas españolas nuevas y hay ${v6.length}`);
  if (cucharaCena.length < 12) problems.push(`Pocas cenas de caldo, sopa o crema (${cucharaCena.length})`);
  if (notSpanish.length) problems.push(`Recetas v6 que no son de cocina española: ${notSpanish.join(', ')}`);
  if (leaked.length) problems.push(`Recetas retiradas en la biblioteca activa: ${leaked.join(', ')}`);
  if (unresolved.length) problems.push(`Recetas retiradas que ya no se pueden abrir: ${unresolved.join(', ')}`);
  if (proposedRetired) problems.push(`El planificador propuso ${proposedRetired} recetas retiradas`);
  if (local / mains < 0.75) problems.push(`Solo el ${Math.round((local / mains) * 100)} % de comidas y cenas son españolas o mediterráneas`);
  if (v6Used.size < v6.length * 0.5) problems.push(`Se usan pocas recetas españolas nuevas en un año (${v6Used.size})`);
}

// Segunda revisión: nada exótico en desayunos, almuerzos y meriendas; bocadillos y tostas de pescado al almuerzo
{
  const light = RECIPE_LIBRARY.filter((r) => r.slots.some((s) => s === 'desayuno' || s === 'mediamanana' || s === 'merienda'));
  const exotic = light.filter((r) => r.cuisine === 'asiatica' || r.cuisine === 'mexicana').map((r) => r.id);
  const movedAtBreakfast = Object.keys(SLOT_OVERRIDE).filter((id) => RECIPE_LIBRARY.find((r) => r.id === id)?.slots.includes('desayuno'));
  const glutenFreeBreakfasts = DESAYUNOS_V6.filter((r) => /sin gluten/.test(r.name)).length;
  const byCuisine = RECIPE_LIBRARY.reduce<Record<string, number>>((a, r) => ((a[r.cuisine ?? '?'] = (a[r.cuisine ?? '?'] ?? 0) + 1), a), {});
  console.log(`\nRevisión de franjas: ${RECIPE_LIBRARY.length} recetas activas por cocina ${JSON.stringify(byCuisine)} · ${Object.keys(SLOT_OVERRIDE).length} pasan del desayuno al almuerzo · ${DESAYUNOS_V6.length} desayunos sencillos (${glutenFreeBreakfasts} sin gluten)`);
  if (exotic.length) problems.push(`Desayunos, almuerzos o meriendas de cocina asiática o mexicana: ${exotic.join(', ')}`);
  if (movedAtBreakfast.length) problems.push(`Siguen en el desayuno: ${movedAtBreakfast.join(', ')}`);
}

// Cenas ligeras españolas: energía moderada, con verdura y proteína
{
  const kc = (id: string) => plannedMealNutrition(createUserData(baseProfile({ name: 'L' })), { id: 'x', date: '2026-01-05', slot: 'cena', recipeId: id, portion: 1, status: 'pendiente' }).macros!;
  const vals = CENAS_LIGERAS_V6.map((r) => ({ id: r.id, ...kc(r.id), veg: vegGrams(RECIPE_LIBRARY.find((x) => x.id === r.id)!) }));
  const heavy = vals.filter((v) => v.kcal > 480).map((v) => `${v.id} ${Math.round(v.kcal)}`);
  const weak = vals.filter((v) => v.protein < 15 || v.veg < 60).map((v) => v.id);
  const avg = vals.reduce((a, v) => a + v.kcal, 0) / vals.length;
  console.log(`\nCenas ligeras: ${vals.length} recetas, ${Math.round(Math.min(...vals.map((v) => v.kcal)))}–${Math.round(Math.max(...vals.map((v) => v.kcal)))} kcal (media ${Math.round(avg)}), todas con verdura y proteína`);
  if (vals.length < 40) problems.push(`Se esperaban al menos 40 cenas ligeras y hay ${vals.length}`);
  if (heavy.length) problems.push(`Cenas «ligeras» con más de 480 kcal: ${heavy.join(', ')}`);
  if (weak.length) problems.push(`Cenas ligeras sin verdura o con poca proteína: ${weak.join(', ')}`);
}

// Despensa: «¿qué puedo cocinar?» con lo que el usuario tiene en casa
{
  const d = createUserData(baseProfile({ name: 'Despensa' }));
  const starters = PANTRY_STARTERS.filter((id) => !getFood(d, id));
  const gambas = RECIPE_LIBRARY.find((r) => r.id === 'es-cl-gambas-plancha-ensalada')!;
  const need = (pantry: string[]) => pantryMatch(d, gambas, pantry).missing.map((m) => m.foodId);
  const full = need(['gambas', 'lechuga', 'tomate', 'pan']);
  const partial = need(['gambas', 'lechuga']);
  const withSub = need(['gambas', 'lechuga', 'tomate', 'pan_integral']);
  d.pantry = ['gambas', 'lechuga'];
  const within0 = cookableRecipes(d, RECIPE_LIBRARY, 0).some((m) => m.recipe.id === gambas.id);
  d.pantry = ['gambas', 'lechuga', 'tomate', 'pan'];
  const within0b = cookableRecipes(d, RECIPE_LIBRARY, 0).some((m) => m.recipe.id === gambas.id);
  const within2 = cookableRecipes(d, RECIPE_LIBRARY, 2).some((m) => m.recipe.id === gambas.id);
  const pavoNoPollo = pantryMatch(d, RECIPE_LIBRARY.find((r) => r.id === 'es-cl-pollo-plancha-pimientos')!, ['pavo', 'pimiento_verde', 'tomate']).missing.map((m) => m.foodId);
  if (starters.length) problems.push(`Básicos de la despensa que no existen: ${starters.join(', ')}`);
  if (!(full.length === 0 && partial.join() === 'tomate,pan' && withSub.length === 0)) problems.push('Despensa: lo que tienes en casa no cuenta bien (el aceite, o pan integral por pan)');
  if (!(!within0 && within0b && within2)) problems.push('Despensa: «puedes hacerla ya» o «te falta poco» no cuadra con los ingredientes');
  if (!(pavoNoPollo.includes('pollo'))) problems.push('Despensa: el pavo no debe sustituir al pollo');
}

// Comida o cena por composición: nada contundente para cenar, nada demasiado ligero como comida principal
{
  const mains = RECIPE_LIBRARY.filter((r) => r.category === 'comida' || r.category === 'cena');
  const byKind = mains.reduce<Record<string, number>>((a, r) => ((a[r.mealKind ?? '?'] = (a[r.mealKind ?? '?'] ?? 0) + 1), a), {});
  const noKind = mains.filter((r) => !r.mealKind).map((r) => r.id);
  const heavyDinner = mains.filter((r) => r.slots.includes('cena')).filter((r) => { const p = mealProfile(r); return p.kcal >= 650 || p.dryCereal >= 60 || p.dryLegume >= 55; }).map((r) => r.id);
  const lightLunch = mains.filter((r) => r.slots.includes('comida') && r.mealKind === 'cena').map((r) => r.id);
  const kindOf = (id: string) => RECIPE_LIBRARY.find((r) => r.id === id)?.mealKind;
  const samples: [string, string][] = [['es-paella-valenciana', 'comida'], ['es-lentejas-estofadas-verduras', 'comida'], ['es-cl-lubina-vapor-verduras', 'cena'], ['es-crema-de-calabacin-con-huevo', 'cena'], ['tortilla-calabacin', 'cena']];
  const wrong = samples.filter(([id, k]) => kindOf(id) !== k).map(([id, k]) => `${id}: ${kindOf(id)} (esperado ${k})`);
  console.log(`\nComida o cena: ${JSON.stringify(byKind)} · ejemplos: ${samples.map(([id]) => `${id.replace(/^es-(cl-)?/, '')} → ${kindOf(id)}`).join(', ')}`);
  if (noKind.length) problems.push(`Recetas de comida o cena sin clasificar: ${noKind.slice(0, 5).join(', ')}`);
  if (heavyDinner.length) problems.push(`Platos contundentes propuestos para cenar: ${heavyDinner.slice(0, 8).join(', ')}`);
  if (lightLunch.length) problems.push(`Cenas ligeras propuestas como comida: ${lightLunch.slice(0, 8).join(', ')}`);
  if (wrong.length) problems.push(`Clasificación inesperada: ${wrong.join('; ')}`);
}

// Recomendaciones: momento del día, lo ya comido, raciones razonables y restricciones
{
  const date = '2026-12-11';
  const mk = (over: Partial<UserProfile> = {}) => { const d = createUserData(baseProfile({ name: 'Rec', targets: { kcal: 2000, protein: 110 }, ...over } as Partial<UserProfile>)); d.plan = {}; return d; };
  const empty = mk();
  const dinner0 = recommend(empty, date, 'cena', 10);
  const lunch0 = recommend(empty, date, 'comida', 10);
  const full = mk();
  full.log.push({ id: 'f1', date, slot: 'desayuno', foodId: 'pan', amount: 200, createdAt: '', method: 'manual' }, { id: 'f2', date, slot: 'comida', foodId: 'arroz', amount: 220, createdAt: '', method: 'manual' }, { id: 'f3', date, slot: 'comida', foodId: 'pollo', amount: 200, createdAt: '', method: 'manual' }, { id: 'f4', date, slot: 'comida', foodId: 'aceite', amount: 30, createdAt: '', method: 'manual' });
  const dinnerFull = recommend(full, date, 'cena', 10);
  const avg = (rs: { macros: { kcal: number } }[]) => rs.reduce((a, r) => a + r.macros.kcal, 0) / rs.length;
  const eaten = mk();
  eaten.log.push({ id: 'e1', date, slot: 'comida', foodId: '', amount: 1, recipeId: lunch0[0].recipe.id, snapshot: { name: 'x', perServing: { kcal: 600, protein: 30, carbs: 60, fat: 20 }, complete: true, at: '' }, createdAt: '', method: 'plato' });
  const allergic = mk({ allergies: ['pescado', 'marisco'] });
  const fishDinner = recommend(allergic, date, 'cena', 20).filter((r) => ['pescado_blanco', 'pescado_azul', 'atun', 'marisco'].includes(r.recipe.main));
  const heavyDinner = [...dinner0, ...dinnerFull].filter((r) => kindOf(r.recipe) === 'comida');
  const lightLunch = lunch0.filter((r) => kindOf(r.recipe) === 'cena');
  const badPortion = [...dinner0, ...lunch0, ...dinnerFull].filter((r) => r.portion < 0.75 || r.portion > 1.25);
  console.log(`\nRecomendaciones: comida ≈ ${Math.round(avg(lunch0))} kcal (objetivo ${slotBudget(empty, date, 'comida').kcal}), cena ≈ ${Math.round(avg(dinner0))} kcal; tras un día copioso la cena baja a ≈ ${Math.round(avg(dinnerFull))} kcal (objetivo ${slotBudget(full, date, 'cena').kcal})`);
  if (heavyDinner.length) problems.push(`Se recomiendan platos de comida para cenar: ${heavyDinner.map((r) => r.recipe.id).join(', ')}`);
  if (lightLunch.length) problems.push(`Se recomiendan cenas ligeras como comida: ${lightLunch.map((r) => r.recipe.id).join(', ')}`);
  if (badPortion.length) problems.push('Raciones fuera de 0,75–1,25');
  if (!(avg(dinnerFull) < avg(dinner0) - 80)) problems.push('La cena recomendada no tiene en cuenta lo ya comido');
  if (recommend(eaten, date, 'comida', 10).some((r) => r.recipe.id === lunch0[0].recipe.id)) problems.push('Se recomienda una receta ya comida hoy');
  if (fishDinner.length) problems.push('Se recomienda pescado o marisco con alergia');
}

if (RECIPE_LIBRARY.length < 500) problems.push(`Solo hay ${RECIPE_LIBRARY.length} recetas (mínimo 500)`);
if (problems.length) {
  console.error(`\nErrores (${problems.length}):\n- ` + problems.join('\n- '));
  process.exit(1);
}
console.log('\nBiblioteca correcta.');
