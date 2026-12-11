// «Crear receta con mis alimentos» (sin servidor de IA: lo prepara el generador propio de Brote).
// Uso: npm run build && npx vite preview --port 4173 (en otra terminal) && node e2e/crear-receta.cjs
const { chromium, devices } = require('playwright');
require('node:fs').mkdirSync('e2e/screens', { recursive: true });
const S = 'e2e/screens/crear-';
const B = 'http://localhost:4173';
const res = []; const ok = (c, m, d = '') => { res.push(c); console.log(`${c ? '✓' : '✗'} ${m}${d ? ' — ' + d : ''}`); };
const num = (t) => Number(String(t).replace(/\./g, '').match(/\d+/)?.[0] ?? NaN);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/api\/assistant|404/.test(m.text())) errs.push(m.text()); });
  await p.goto(B + '/'); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 });
  await p.getByText('Probar con datos de demostración').click(); await p.waitForTimeout(800);
  await p.locator('[data-tabbar] a', { hasText: 'Cocina' }).click(); await p.waitForTimeout(700);

  ok(await p.locator('[data-open-creator]').isVisible(), 'Cocina muestra «Crear receta con mis alimentos»');
  await p.screenshot({ path: S + 'cocina.png' });
  await p.locator('[data-open-creator]').click(); await p.waitForTimeout(400);
  ok(await p.locator('[data-creator-go]').isDisabled(), 'Sin alimentos no se puede crear');
  await p.locator('[data-creator-slot="cena"]').click();
  for (const [q, id] of [['merluza', 'merluza'], ['patata', 'patata'], ['judias verdes', 'judias_verdes']]) {
    await p.locator('[data-creator-search]').fill(q); await p.waitForTimeout(300);
    await p.locator(`[data-creator-food="${id}"]`).click(); await p.waitForTimeout(150);
  }
  ok((await p.locator('[data-creator-chosen] > span').count()) === 3, 'Se eligen 3 alimentos con el buscador');
  await p.screenshot({ path: S + 'formulario.png' });
  await p.locator('[data-creator-go]').click(); await p.waitForSelector('[data-creator-result]');
  const title = await p.locator('[data-creator-title]').innerText();
  ok(/^Merluza/.test(title), 'Propone un plato con esos alimentos', title);
  ok((await p.locator('[data-creator-result]').getAttribute('data-source')) === 'local', 'Sin IA en el servidor la prepara Brote (gratis, sin conexión)');
  const kcal = num(await p.locator('[data-creator-kcal]').innerText());
  ok(kcal > 250 && kcal < 900, 'Calorías calculadas por la app', `${kcal} kcal`);
  ok((await p.locator('[data-creator-ingredients] li').count()) >= 3, 'Lista de ingredientes con cantidades');
  ok((await p.locator('[data-creator-steps] li').count()) >= 3, 'Pasos de preparación');
  await p.screenshot({ path: S + 'receta.png' });
  await p.locator('[data-creator-again]').click(); await p.waitForTimeout(400);
  const title2 = await p.locator('[data-creator-title]').innerText();
  ok(title2 !== title, '«Otra versión» cambia la forma de cocinarlo', title2);

  // Guardar en Mis platos
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')).customRecipes.length);
  await p.locator('[data-creator-save]').click(); await p.waitForTimeout(600);
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')));
  const saved = d.customRecipes[d.customRecipes.length - 1];
  ok(d.customRecipes.length === before + 1 && saved.title === title2 && saved.custom, 'Se guarda en Mis platos', saved?.title);
  ok(saved.ingredients.some((i) => i.foodId === 'merluza') && saved.steps.length >= 3, 'Con sus ingredientes y pasos');
  ok(await p.getByText(title2).first().isVisible(), 'Se abre la ficha del plato guardado (para añadirlo al menú o registrarlo)');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // Algo que no es un plato: aviso claro
  await p.locator('[data-open-creator]').click(); await p.waitForTimeout(400);
  await p.locator('[data-creator-slot="comida"]').click();
  for (const q of ['canela', 'maicena']) {
    await p.locator('[data-creator-search]').fill(q); await p.waitForTimeout(300);
    await p.locator('[data-creator-results] button').first().click(); await p.waitForTimeout(150);
  }
  await p.locator('[data-creator-go]').click(); await p.waitForTimeout(400);
  ok(/Añade algo principal/.test(await p.locator('[data-creator-error]').innerText().catch(() => '')), 'Con solo canela y maicena avisa de qué falta');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  // Desde la despensa
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('brote:data:v1')); d.pantry = ['huevo', 'patata', 'cebolla']; localStorage.setItem('brote:data:v1', JSON.stringify(d)); });
  await p.reload(); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 }); await p.waitForTimeout(800);
  if (!(await p.locator('[data-open-creator]').isVisible())) { await p.locator('[data-tabbar] a', { hasText: 'Cocina' }).click(); await p.waitForTimeout(700); }
  await p.locator('[data-quick-filters] button', { hasText: '¿Qué puedo cocinar?' }).click(); await p.waitForTimeout(400);
  await p.locator('[data-create-from-pantry]').click(); await p.waitForTimeout(400);
  ok((await p.locator('[data-creator-chosen] > span').count()) === 3, '«¿Qué puedo cocinar?» → «Crear receta» parte de la despensa');
  await p.locator('[data-creator-slot="cena"]').click();
  await p.locator('[data-creator-go]').click(); await p.waitForSelector('[data-creator-result]');
  ok(/Tortilla|Revuelto/.test(await p.locator('[data-creator-title]').innerText()), 'Con huevo, patata y cebolla propone tortilla o revuelto', await p.locator('[data-creator-title]').innerText());

  ok(errs.length === 0, 'Sin errores en consola', errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} comprobaciones`);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
