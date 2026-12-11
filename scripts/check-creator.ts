/** Comprueba «Crear receta con mis alimentos»: generador propio y validación de lo que devuelve la IA. */
import { BASE_FOODS } from '../src/data/foods';
import { getFood } from '../src/services/catalog';
import { CreatorError, createRecipe, generateLocalRecipe, ideaMacros, sanitizeIdea, suggestedKcal, type CreatorSlot } from '../src/services/recipeGen';

let fails = 0;
const ok = (c: boolean, msg: string) => { if (!c) { fails++; console.error('✗', msg); } };
const data = { customFoods: [], profile: { mealSlots: ['desayuno', 'comida', 'cena', 'merienda'], targets: { kcal: 2000 } } } as never;

// 1. Muchas combinaciones al azar (semilla fija): receta válida, texto limpio y kcal cerca del objetivo
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pool = BASE_FOODS.map((f) => f.id);
const slots: CreatorSlot[] = ['desayuno', 'comida', 'cena', 'merienda'];
let n = 0, near = 0, withMain = 0, refused = 0;
for (let k = 0; k < 1500; k++) {
  const ids = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => pool[Math.floor(rnd() * pool.length)]);
  const slot = slots[k % 4];
  let r;
  try {
    r = generateLocalRecipe(data, { foodIds: ids, slot, kcal: null, basics: k % 3 !== 0, variant: k % 4 });
  } catch (e) {
    ok(e instanceof CreatorError && e.message.length > 20, `error inesperado con ${ids}: ${e}`);
    refused++;
    continue;
  }
  n++;
  ok(r.title.length >= 3 && !/undefined|null|\s{2}| con $| de $|con \.|de \./.test(r.title), `título raro «${r.title}» (${ids})`);
  ok(r.steps.length >= 1 && r.steps.every((s) => s.length > 5 && !/undefined|null|\s{2}|^\W/.test(s)), `pasos raros en «${r.title}»: ${JSON.stringify(r.steps)}`);
  ok(r.items.every((i) => !!getFood(data, i.foodId) && i.amount > 0 && i.amount <= 1000), `cantidades no válidas en «${r.title}»`);
  ok(r.items.length > 0 || r.skipped.length === new Set(ids).size, `sin ingredientes: ${ids}`);
  const extra = r.items.filter((i) => !ids.includes(i.foodId) && !['aceite', 'ajo'].includes(i.foodId));
  ok(extra.length === 0, `añade alimentos no elegidos: ${extra.map((e) => e.foodId)}`);
  const kcal = ideaMacros(data, r).kcal;
  const target = suggestedKcal(data, slot);
  const hasMain = r.items.some((i) => ['proteinas'].includes(getFood(data, i.foodId)!.category)) && (slot === 'comida' || slot === 'cena');
  if (hasMain) { withMain++; if (Math.abs(kcal - target) / target <= 0.35 || r.tip) near++; else if (process.env.SHOW) console.log(Math.round(kcal), target, r.title, r.items.map((i) => i.foodId + " " + i.amount).join(", ")); }
}
ok(near / withMain > 0.97, `kcal cerca del objetivo solo en ${near}/${withMain}`);
ok(refused < 450, `demasiadas combinaciones sin receta: ${refused}`);
console.log(`✓ ${n} recetas generadas, ${refused} combinaciones sin base avisadas · ${near}/${withMain} comidas y cenas con proteína a ±35 % de las kcal o con aviso`);

// 2. Casos concretos
const t = (ids: string[], slot: CreatorSlot, re: RegExp) => {
  const r = generateLocalRecipe(data, { foodIds: ids, slot, kcal: null, basics: true, variant: 0 });
  ok(re.test(r.title), `«${r.title}» no encaja con ${re}`);
  return r;
};
t(['huevo', 'patata', 'cebolla'], 'cena', /^Tortilla de patata/);
t(['merluza', 'patata', 'judias_verdes'], 'cena', /^Merluza a la plancha/);
t(['lentejas', 'zanahoria', 'chorizo'], 'comida', /^Guiso de lentejas/);
t(['pasta', 'atun', 'tomate_frito'], 'comida', /^Pasta con atún/);
t(['garbanzos', 'lechuga', 'tomate', 'atun'], 'comida', /^Ensalada de garbanzos/);
t(['avena', 'leche', 'platano'], 'desayuno', /^Porridge/);
const choc = t(['salmon', 'chocolate'], 'cena', /^Salmón/);
ok(choc.skipped.length === 1 && !choc.items.some((i) => i.foodId === 'chocolate'), 'el chocolate no debe ir con el salmón');
const fixed = generateLocalRecipe(data, { foodIds: ['pollo', 'arroz', 'pimiento'], slot: 'comida', kcal: 500, basics: false, variant: 0 });
const fk = ideaMacros(data, fixed).kcal;
ok(Math.abs(fk - 500) <= 90, `500 kcal pedidas → ${Math.round(fk)}`);
ok(!fixed.items.some((i) => i.foodId === 'ajo' || i.foodId === 'aceite'), 'sin básicos no añade ajo ni aceite');
console.log('✓ Casos concretos (tortilla, merluza, lentejas, pasta, ensalada, porridge, chocolate fuera, 500 kcal, sin básicos)');

// 3. Lo que devuelve la IA se valida: ids desconocidos fuera, cantidades absurdas fuera
const allowed = new Set(['pollo', 'arroz']);
const s = sanitizeIdea(data, { title: 'Arroz con pollo', minutes: 30, ingredients: [{ id: 'pollo', amount: 150 }, { id: 'arroz', amount: 80 }, { id: 'jamon_iberico', amount: 50 }, { id: 'inventado', amount: 10 }, { id: 'arroz', amount: 5000 }], steps: ['1. Cuece el arroz.', 'Dora el pollo.'] }, allowed);
ok(!!s && s.items.length === 2 && s.items.every((i) => allowed.has(i.foodId)) && s.steps[0] === 'Cuece el arroz.', 'sanitizeIdea filtra ids y cantidades');
ok(sanitizeIdea(data, { title: 'x', ingredients: [], steps: [] }, allowed) === null, 'receta vacía → null');
ok(sanitizeIdea(data, 'texto', allowed) === null, 'texto → null');
console.log('✓ La receta de la IA se valida (ids permitidos, cantidades, pasos)');

// 4. Sin IA, con IA que falla y con IA que responde
(async () => {
  const input = { foodIds: ['pollo', 'arroz'], slot: 'comida' as const, kcal: null, basics: true, variant: 0, notes: '', avoid: [] };
  const local = await createRecipe(data, input, null);
  ok(local.source === 'local' && !local.fallback, 'sin IA → generador propio');
  let refusedOk = false;
  try { await createRecipe(data, { ...input, foodIds: ['maicena', 'canela'] }, null); } catch (e) { refusedOk = e instanceof CreatorError; }
  ok(refusedOk, 'sin nada principal → aviso, no receta');
  const broken = await createRecipe(data, input, { mode: 'ia', recipe: async () => { throw new Error('503'); } });
  ok(broken.source === 'local' && !!broken.fallback, 'IA caída → generador propio con aviso');
  const bad = await createRecipe(data, input, { mode: 'ia', recipe: async () => ({ title: 'Nada', ingredients: [{ id: 'chorizo', amount: 100 }], steps: ['x'] }) });
  ok(bad.source === 'local' && !!bad.fallback, 'IA con alimentos no elegidos → generador propio');
  let sent: unknown = null;
  const good = await createRecipe(data, input, { mode: 'ia', recipe: async (req) => { sent = req; return { title: 'Arroz con pollo al ajillo', description: 'Rápido.', minutes: 30, ingredients: [{ id: 'pollo', amount: 160 }, { id: 'arroz', amount: 80 }, { id: 'ajo', amount: 5 }, { id: 'aceite', amount: 10 }], steps: ['Cuece el arroz.', 'Dora el pollo con el ajo.', 'Mezcla y sirve.'] }; } });
  ok(good.source === 'ia' && good.title === 'Arroz con pollo al ajillo' && good.items.length === 4, 'IA válida → se usa tal cual');
  const req = sent as { foods: { id: string }[]; basics: { id: string }[]; kcal: number };
  ok(req.foods.length === 2 && req.basics.some((b) => b.id === 'aceite') && req.kcal === suggestedKcal(data, 'comida'), 'la petición lleva alimentos, básicos y kcal');
  console.log('✓ IA: sin servicio, caída, respuesta inválida y respuesta válida');
  if (fails) { console.error(`\n${fails} fallos`); process.exit(1); }
  console.log('\nCrear receta: todo correcto');
})();
