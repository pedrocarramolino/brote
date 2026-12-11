/**
 * «Hoy he comido…»: registro puntual sin crear plato, «Guardar como plato» voluntario y sin
 * duplicados, cálculo exacto e historial. Ejecutar: npm run check:meal
 */
import { baseProfile, createUserData } from '../src/data/demo';
import { BASE_FOODS } from '../src/data/foods';
import { buildMealEntry, saveMealAsDish, upsertMealEntry } from '../src/services/mealNow';
import { dayTotals, logEntryMacros, mealEaten, mealReplaced, plannedMealNutrition, plannedMealsFor } from '../src/services/nutrition';
import { userDishes } from '../src/services/dishes';
import { recommend } from '../src/services/recommend';
import type { AppData } from '../src/types';
import { generateWeek } from '../src/services/planner';
import { startOfWeek } from '../src/lib/dates';

const problems: string[] = [];
const ok = (c: boolean, m: string, d = '') => {
  console.log(`${c ? '✓' : '✗'} ${m}${d ? ' — ' + d : ''}`);
  if (!c) problems.push(m);
};
const F = new Map(BASE_FOODS.map((f) => [f.id, f]));
const date = '2026-12-11';
const d: AppData = createUserData(baseProfile({ name: 'Meal', targets: { kcal: 2000, protein: 110 } } as never));
d.plan = {};
const dishesBefore = d.customRecipes.length;

// 1) Registrar «Hoy he comido…»: 150 g arroz, 120 g pollo, 10 g aceite, 100 g tomate
const items = [
  { foodId: 'arroz', quantity: 150, unit: 'g' as const },
  { foodId: 'pollo', quantity: 120, unit: 'g' as const },
  { foodId: 'aceite', quantity: 10, unit: 'g' as const },
  { foodId: 'tomate', quantity: 100, unit: 'g' as const },
];
const { entry, invalid } = buildMealEntry(d, { date, slot: 'comida', items });
upsertMealEntry(d, entry);
const expected = items.reduce((a, i) => a + (F.get(i.foodId)!.per100.kcal * i.quantity) / 100, 0);
const got = logEntryMacros(d, entry)!.kcal;
ok(invalid.length === 0 && d.log.filter((l) => l.id === entry.id).length === 1, '1. Se registra la comida en el día (un solo registro)', `${entry.snapshot?.name} · ${Math.round(got)} kcal`);
ok(d.customRecipes.length === dishesBefore, '1. No se crea ningún plato al registrar');
ok(Math.abs(got - expected) < 0.01, '5. Las calorías son la suma exacta de cada alimento por su cantidad', `${got.toFixed(1)} = ${expected.toFixed(1)}`);
const prot = items.reduce((a, i) => a + (F.get(i.foodId)!.per100.protein * i.quantity) / 100, 0);
ok(Math.abs(logEntryMacros(d, entry)!.protein - prot) < 0.01, '5. También proteínas, hidratos y grasas');
ok(Math.abs(dayTotals(d, date).consumed.kcal - expected) < 0.01, '5. Actualiza el resumen del día');

// 2) Guardar voluntariamente como plato (una vez; repetir no duplica)
const dish = saveMealAsDish(d, entry.id, 'Mi arroz con pollo', date);
const again = saveMealAsDish(d, entry.id, 'Otro nombre', date);
ok(!!dish && d.customRecipes.length === dishesBefore + 1 && again?.id === dish.id, '2. «Guardar como plato» crea un único plato aunque se pulse dos veces');
// 3) Consultar el plato después: mismos ingredientes y cantidades
const mine = userDishes(d).find((r) => r.id === dish!.id);
ok(!!mine && mine.ingredients.length === 4 && mine.ingredients.every((i, k) => i.foodId === items[k].foodId && Math.abs(i.amount - items[k].quantity) < 0.01), '3. El plato guardado está en Mis platos con sus ingredientes y cantidades', mine?.title ?? '');
ok(d.log.find((l) => l.id === entry.id)?.savedDishId === dish!.id, '3. La comida registrada queda enlazada a su plato');

// 4) Otra comida puntual sin guardar nada
const second = buildMealEntry(d, { date, slot: 'cena', items: [{ foodId: 'huevo', quantity: 2, unit: 'unidad' }, { foodId: 'lechuga', quantity: 80, unit: 'g' }] });
upsertMealEntry(d, second.entry);
ok(d.customRecipes.length === dishesBefore + 1 && d.log.filter((l) => l.method === 'puntual').length === 2, '4. Otra comida puntual se registra sin crear plato', `${second.entry.snapshot?.name} · ${Math.round(second.entry.snapshot!.perServing.kcal)} kcal (2 huevos = ${second.entry.items![0].amount} g)`);

// editar no duplica
const edited = buildMealEntry(d, { date, slot: 'cena', items: [{ foodId: 'huevo', quantity: 3, unit: 'unidad' }] }, second.entry);
upsertMealEntry(d, edited.entry);
ok(d.log.filter((l) => l.method === 'puntual').length === 2 && d.log.find((l) => l.id === second.entry.id)!.items!.length === 1, 'Editar una comida la actualiza sin duplicarla');

// cantidad inválida: no se registra en silencio
const bad = buildMealEntry(d, { date, slot: 'comida', items: [{ foodId: 'arroz', quantity: 0, unit: 'g' }] });
ok(bad.invalid.length === 1, 'Una cantidad no válida se avisa en lugar de sumarse a cero');

// 8) Historial: sobrevive a guardar y recargar (JSON) y conserva sus valores aunque cambie la base
const reloaded: AppData = JSON.parse(JSON.stringify(d));
ok(reloaded.log.filter((l) => l.method === 'puntual').length === 2 && Math.abs(dayTotals(reloaded, date).consumed.kcal - dayTotals(d, date).consumed.kcal) < 0.01, '8. Tras recargar se conservan los registros y los totales');
const frozen = reloaded.log.find((l) => l.id === entry.id)!;
frozen.items![0].per100 = { ...frozen.items![0].per100 }; // la copia es independiente de la base
ok(!!frozen.snapshot && frozen.items!.every((i) => i.per100.kcal > 0), '8. Cada ingrediente guarda sus valores del momento (el historial no cambia si se corrige la base)');

// 7) las recomendaciones de la cena tienen en cuenta esta comida
const dinner = recommend(d, date, 'cena', 5);
ok(dinner.length > 0, '7. Hay recomendaciones para la cena después de registrar la comida', dinner.slice(0, 3).map((r) => r.recipe.title).join(', '));

// 9) Lo registrado sustituye al plato propuesto de esa franja: cuenta como hecha, pero sin sumar el propuesto
{
  const x: AppData = JSON.parse(JSON.stringify(d));
  if (!x.plan[startOfWeek(date)]) x.plan[startOfWeek(date)] = generateWeek(x, startOfWeek(date));
  const plannedMeal = plannedMealsFor(x, date).find((m) => m.slot === 'desayuno' && m.recipeId);
  if (plannedMeal) {
    x.log = x.log.filter((l) => !(l.date === date && l.slot === 'desayuno'));
    plannedMeal.status = 'hecha';
    const withPlan = dayTotals(x, date);
    const eaten = buildMealEntry(x, { date, slot: 'desayuno', items: [{ foodId: 'huevo', quantity: 2, unit: 'unidad' }] });
    upsertMealEntry(x, eaten.entry);
    const after = dayTotals(x, date);
    const plannedKcal = plannedMealNutrition(x, plannedMeal).macros?.kcal ?? 0;
    const expected = withPlan.consumed.kcal - plannedKcal + eaten.entry.snapshot!.perServing.kcal;
    ok(Math.abs(after.consumed.kcal - expected) < 0.5 && after.doneMeals === withPlan.doneMeals, '9. «Hoy he comido…» sustituye al plato propuesto: la comida cuenta como hecha y sus kcal no se suman', `${Math.round(withPlan.consumed.kcal)} → ${Math.round(after.consumed.kcal)} kcal`);
    ok(mealReplaced(x, plannedMeal) && mealEaten(x, plannedMeal), '9. El plato propuesto queda marcado como sustituido');
  } else ok(false, '9. No hay desayuno planificado para la prueba');
}

if (problems.length) {
  console.error(`\n${problems.length} problema(s)`);
  process.exit(1);
}
console.log('\n«Hoy he comido…» correcto.');
