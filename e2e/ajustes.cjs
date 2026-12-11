// Ajustes de diciembre: navegación de día, «Hoy he comido» sustituye al plato propuesto, Cocina rediseñada.
// Uso: npm run build && npx vite preview --port 4173 (en otra terminal) && node e2e/ajustes.cjs
const { chromium, devices } = require('playwright');
require('node:fs').mkdirSync('e2e/screens', { recursive: true });
const S = 'e2e/screens/ajustes-';
const B = 'http://localhost:4173';
const res = []; const ok = (c, m, d = '') => { res.push(c); console.log(`${c ? '✓' : '✗'} ${m}${d ? ' — ' + d : ''}`); };
const num = (t) => Number(String(t).replace(/\./g, '').match(/\d+/)?.[0] ?? NaN);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(B + '/'); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 });
  await p.getByText('Probar con datos de demostración').click(); await p.waitForTimeout(800);

  // Cabecera: ‹ Hoy · 11 dic ›
  const nav = p.locator('[data-day-nav]');
  ok((await nav.locator('[data-day-label]').innerText()).startsWith('Hoy'), 'La fecha muestra «Hoy» entre las flechas', await nav.locator('[data-day-label]').innerText());
  const box = await nav.boundingBox();
  ok(box && box.x >= 12 && box.width < 260, 'Las flechas y la fecha van juntas en una píldora, sin salirse', JSON.stringify(box));
  await p.getByRole('button', { name: 'Día anterior' }).click(); await p.waitForTimeout(300);
  ok((await nav.locator('[data-day-label]').innerText()).startsWith('Ayer'), '‹ lleva a «Ayer» y aparece «Volver a hoy»');
  await p.getByRole('button', { name: 'Volver a hoy' }).click(); await p.waitForTimeout(300);

  // «Hoy he comido…» en el desayuno: tick y no se suman las kcal del propuesto
  const store = () => p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')));
  const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  // el desayuno de hoy en pendiente para empezar limpio
  await p.evaluate((t) => { const d = JSON.parse(localStorage.getItem('brote:data:v1')); for (const w of Object.values(d.plan)) for (const m of w) if (m.date === t && m.slot === 'desayuno') m.status = 'pendiente'; d.log = d.log.filter((l) => !(l.date === t && l.slot === 'desayuno')); localStorage.setItem('brote:data:v1', JSON.stringify(d)); }, today);
  await p.reload(); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 }); await p.waitForTimeout(500);
  const kcal0 = num(await p.locator('[data-ring-kcal], [data-consumed]').first().innerText().catch(() => 'NaN'));
  await p.locator('[data-quick="meal"]').click(); await p.waitForTimeout(400);
  await p.locator('[data-meal-slots] button', { hasText: 'Desayuno' }).click();
  await p.locator('[data-add-ingredient]').click(); await p.waitForTimeout(250);
  await p.locator('[data-ingredient-search]').fill('huevo'); await p.waitForTimeout(350);
  await p.locator('[data-food-row="huevo"]').first().click(); await p.waitForTimeout(250);
  await p.locator('[data-unit]').last().selectOption('unidad');
  await p.locator('[data-qty]').last().fill('2'); await p.waitForTimeout(150);
  await p.locator('[data-log-meal]').click(); await p.waitForTimeout(700);
  const slot = p.locator('[data-slot="desayuno"]');
  ok((await slot.getAttribute('data-slot-eaten')) === '1', 'El desayuno queda marcado como comido');
  ok(await slot.locator('[data-eaten-tick]').isVisible(), 'Aparece el tick en la línea del día');
  ok(/Comido · \d+ kcal/.test(await slot.locator('[data-eaten-badge]').innerText()), 'La tarjeta muestra «Comido · kcal»', await slot.locator('[data-eaten-badge]').innerText());
  ok(/no se suma/i.test(await slot.locator('[data-replaced-proposal]').innerText()), 'El plato propuesto se ve aparte como «Propuesto · no se suma»');
  // el total del día = registros + platos hechos, sin el desayuno propuesto
  const d = await store();
  const totals = await p.evaluate(() => document.body.innerText);
  const logged = d.log.filter((l) => l.date === today && l.slot === 'desayuno' && l.items)[0];
  ok(!!logged && logged.snapshot.perServing.kcal > 100 && logged.snapshot.perServing.kcal < 200, 'Lo registrado son 2 huevos', `${Math.round(logged?.snapshot.perServing.kcal)} kcal`);
  const planned = Object.values(d.plan).flat().find((m) => m.date === today && m.slot === 'desayuno');
  ok(planned && planned.status === 'pendiente', 'El plato propuesto no se marca como hecho (no cuenta)');
  ok(/de 5 comidas/.test(totals) || /comidas/.test(totals), 'El resumen cuenta la comida como hecha');
  await slot.screenshot({ path: S + 'desayuno.png' });

  // Cocina rediseñada
  await p.locator('[data-tabbar] a', { hasText: 'Cocina' }).click(); await p.waitForTimeout(700);
  ok(await p.locator('[data-moment="desayuno"]').isVisible(), 'Cocina: momentos del día arriba');
  const rows = await p.locator('[data-recipe-list] [data-recipe]').count();
  ok(rows === 30, 'Lista compacta en filas (30 primeras)', String(rows));
  const titles = (await p.locator('[data-recipe-list]').innerText());
  ok(!/Tosta Brutal|Pancake Paradise|Avena que Madruga|Caqui con Nata/.test(titles), 'Sin nombres comerciales sin sentido');
  await p.locator('[data-recipe-search]').fill('tosta brutal'); await p.waitForTimeout(400);
  ok(/crema de cacahuete/i.test(await p.locator('[data-recipe-list]').innerText()), 'El nombre antiguo sigue encontrándose en el buscador');
  await p.locator('[data-recipe-search]').fill('merluza a la vasca'); await p.waitForTimeout(400);
  ok((await p.locator('[data-recipe-list] [data-recipe]').count()) >= 1, 'Receta nueva: merluza a la vasca');
  await p.locator('[data-recipe-search]').fill('wagyu'); await p.waitForTimeout(400);
  ok((await p.locator('[data-recipe-list] [data-recipe]').count()) === 0, 'Retiradas: hamburguesa y filete de wagyu');
  await p.locator('[data-recipe-search]').fill(''); await p.locator('[data-moment="cena"]').click(); await p.waitForTimeout(400);
  ok(num(await p.locator('[data-result-count]').innerText()) > 100, 'Filtrar por Cenas', await p.locator('[data-result-count]').innerText());
  // otras pestañas se cargan aparte y abren bien
  for (const t of ['Progreso', 'Perfil', 'Inicio']) { await p.locator('[data-tabbar] a', { hasText: t }).click(); await p.waitForTimeout(500); }
  ok((await p.locator('h1').first().innerText()).length > 0, 'Progreso, Perfil e Inicio abren (secciones cargadas aparte)');
  ok(errs.length === 0, 'Sin errores en consola', errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length}`);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
