// Unión Brote + Entreno (antes DRAXIVO): navegación, entrenamiento → actividad, peso compartido.
// Uso: npm run build && npx vite preview --port 4173 (en otra terminal) && node e2e/union.cjs
const { chromium, devices } = require('playwright');
const S = 'e2e/screens/union-';
require('node:fs').mkdirSync('e2e/screens', { recursive: true });
const B = 'http://localhost:4173/';
const res = []; const ok = (c, m, d = '') => { res.push(c); console.log(`${c ? '✓' : '✗'} ${m}${d ? ' — ' + d : ''}`); };
const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('brote:data:v1')));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(B); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 });
  await p.getByText('Probar con datos de demostración').click(); await p.waitForTimeout(700);

  // Navegación
  const tabs = await p.locator('[data-tabbar] a').allInnerTexts();
  ok(tabs.join('|') === 'Inicio|Cocina|Entreno|Progreso|Perfil', 'Barra inferior: Inicio, Cocina, Entreno, Progreso, Perfil', tabs.join(' · '));
  await p.locator('[data-tabbar] a', { hasText: 'Cocina' }).click(); await p.waitForTimeout(400);
  await p.locator('[data-kitchen-tab="plan"]').click(); await p.waitForTimeout(500);
  ok((await p.evaluate(() => location.hash)) === '#/plan' && (await p.locator('[data-tabbar] a[aria-current="page"]').innerText()).includes('Cocina'), 'Cocina → Menú semanal (la pestaña Cocina sigue marcada)');
  await p.locator('[data-kitchen-tab="compra"]').click(); await p.waitForTimeout(500);
  ok((await p.evaluate(() => location.hash)).startsWith('#/compra'), 'Cocina → Lista de la compra');

  // Peso: el de Brote aparece en Entreno
  const d0 = await store(p);
  const lastKg = [...d0.weights].sort((a, c) => c.date.localeCompare(a.date))[0].kg;
  await p.locator('[data-tabbar] a', { hasText: 'Entreno' }).click();
  await p.getByRole('heading', { name: 'Resumen' }).waitFor();
  const html = (await p.locator('.dx-root').innerText()).replace(/\s+/g, ' ');
  ok(html.includes(String(lastKg).replace('.', ',')), 'Entreno muestra el último peso registrado en Brote', `${lastKg} kg`);
  ok((await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())) === '52 92 190', 'Entreno tiene su color de sección');
  await p.screenshot({ path: S + 'resumen.png' });

  // Peso registrado en Entreno → Brote
  await p.getByRole('button', { name: 'Registrar peso' }).first().click();
  await p.getByRole('button', { name: /^Peso .*Pulsa para escribirlo/ }).click();
  await p.getByRole('textbox', { name: 'Peso corporal' }).fill('77,7');
  await p.getByRole('button', { name: 'Guardar' }).click();
  await p.getByText('Peso registrado').waitFor(); await p.waitForTimeout(300);
  const d1 = await store(p);
  ok(d1.weights.some((w) => w.kg === 77.7), 'Un peso guardado en Entreno queda en el registro de Brote', `${d0.weights.length} → ${d1.weights.length} registros`);

  // Entrenamiento libre
  await p.locator('[data-train-tab="train"]').click();
  await p.getByRole('button', { name: 'Entrenamiento libre' }).click();
  await p.getByRole('button', { name: 'Añadir ejercicios' }).first().click();
  await p.getByRole('searchbox', { name: 'Buscar ejercicio' }).fill('press de banca');
  await p.getByRole('button', { name: /^Press de banca con barra/ }).click();
  await p.getByRole('button', { name: 'Añadir 1' }).click();
  const press = p.locator('section[aria-label="Press de banca con barra"]');
  await press.getByLabel('Peso serie 1', { exact: true }).fill('60');
  await press.getByLabel('Repeticiones serie 1', { exact: true }).fill('8');
  await press.getByLabel('Completar serie 1', { exact: true }).click();
  ok(!(await p.locator('[data-tabbar]').isVisible()), 'Entrenando: la barra de pestañas se oculta (pantalla completa)');
  await p.screenshot({ path: S + 'workout.png' });

  // Salir a Cocina con el entrenamiento en curso
  await p.evaluate(() => { location.hash = '#/recetas'; }); await p.waitForTimeout(1200);
  ok(await p.locator('[data-mini-workout]').isVisible(), 'Desde Cocina se ve el entrenamiento en curso');
  ok(await p.locator('[data-tabbar]').isVisible(), 'Fuera del entrenamiento vuelve la barra de pestañas');
  await p.screenshot({ path: S + 'mini.png' });
  await p.locator('[data-mini-workout]').click(); await p.waitForTimeout(800);
  ok((await p.evaluate(() => location.hash)) === '#/entreno/workout', 'Tocar la barra vuelve al entrenamiento');

  await p.getByRole('button', { name: 'Terminar entrenamiento' }).click();
  await p.getByRole('button', { name: 'Terminar y guardar' }).click();
  await p.getByRole('heading', { name: '¡Entrenamiento guardado!' }).waitFor();
  await p.waitForTimeout(500);
  const d2 = await store(p);
  const ses = d2.sessions.filter((s) => s.source === 'entreno');
  const burn = d2.burned.filter((s) => s.source === 'entreno');
  ok(ses.length === 1 && ses[0].type === 'gimnasio', 'El entrenamiento terminado cuenta como sesión de actividad en Brote', JSON.stringify(ses[0]));
  ok(burn.length === 1 && burn[0].kcal >= 0 && /estimado/.test(burn[0].note), 'Y suma una estimación de calorías quemadas (marcada como estimada)', JSON.stringify(burn[0]));
  await p.getByRole('button', { name: 'Hecho' }).click();

  await p.locator('[data-tabbar] a', { hasText: 'Inicio' }).click(); await p.waitForTimeout(800);
  const card = await p.locator('[data-today-train]').innerText();
  ok(card.includes(ses[0].title) && /Completada/.test(card), 'Inicio muestra el entrenamiento de hoy', card.replace(/\n/g, ' · '));
  const wcard = (await p.locator('body').innerText());
  ok(/77,7 kg/.test(wcard), 'Inicio muestra el peso registrado en Entreno');
  await p.locator('[data-today-train]').click(); await p.waitForTimeout(800);
  ok((await p.evaluate(() => location.hash)).startsWith('#/entreno'), 'La tarjeta de actividad de Inicio abre Entreno');

  // Actividad: la sesión enlaza al detalle de Entreno
  await p.locator('[data-train-tab="actividad"]').click(); await p.waitForTimeout(800);
  ok((await p.locator('[data-tabbar] a[aria-current="page"]').innerText()).includes('Entreno'), 'Actividad física cuelga de Entreno');
  await p.getByRole('button', { name: 'Editar sesión' }).last().click(); await p.waitForTimeout(900);
  ok((await p.evaluate(() => location.hash)).startsWith('#/entreno/history/'), 'Editar la sesión abre el entrenamiento en Entreno', await p.evaluate(() => location.hash));

  // Progreso enlaza con las estadísticas de fuerza
  await p.locator('[data-tabbar] a', { hasText: 'Progreso' }).click(); await p.waitForTimeout(700);
  ok(/1 entrenamientos?/.test(await p.locator('[data-progress-train]').innerText()), 'Progreso cuenta el entrenamiento y enlaza con Entreno');

  // Persistencia
  await p.reload(); await p.waitForSelector('#splash', { state: 'detached', timeout: 15000 });
  await p.locator('[data-tabbar] a', { hasText: 'Entreno' }).click(); await p.getByRole('heading', { name: 'Resumen' }).waitFor();
  await p.locator('[data-train-tab="progress"]').click(); await p.waitForTimeout(800);
  await p.screenshot({ path: S + 'progress.png' });
  ok(/Entrenamientos\s*1/.test((await p.locator('.dx-root').innerText())), 'Tras recargar, el entrenamiento sigue en Entreno');

  ok(errs.length === 0, 'Sin errores en consola', errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} comprobaciones`);
  await b.close();
})().catch((e) => { console.error('FALLO', e.message.split('\n').slice(0, 4).join('\n')); process.exit(1); });
