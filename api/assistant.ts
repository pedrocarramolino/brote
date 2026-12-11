/**
 * Backend del asistente de Brote (Vercel Function, runtime Node.js).
 *
 * Credenciales (solo en el servidor, nunca en el navegador). Se usa la primera que responda:
 *   1. ANTHROPIC_API_KEY  → API de Anthropic.
 *   2. GEMINI_API_KEY     → Google Gemini (plan gratuito, sin tarjeta; endpoint compatible con OpenAI).
 *   3. GROQ_API_KEY       → Groq (plan gratuito, sin tarjeta; endpoint compatible con OpenAI).
 *   4. Vercel AI Gateway con el token OIDC que Vercel inyecta en cada petición (su crédito
 *      gratuito exige añadir una tarjeta en el panel de Vercel).
 * - GET  /api/assistant  → { configured: boolean } (sin exponer ningún secreto)
 * - POST /api/assistant  → { task: 'chat', messages, context }      → { reply }
 *                         { task: 'analyze-meal', text, imageDataUrl } → { items }
 *                         { task: 'recipe', foods, basics, slot, kcal, notes, avoid } → { recipe }
 * - No se registra el contenido de las peticiones (datos de salud y alimentación).
 *
 * Variables de entorno (opcionales):
 *   ANTHROPIC_API_KEY / GEMINI_API_KEY / GROQ_API_KEY   claves (la primera que exista y funcione)
 *   ASSISTANT_MODEL     modelo (si no, uno por defecto para cada servicio)
 *   ALLOWED_ORIGIN      restringe CORS, p. ej. https://brote.vercel.app
 */

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/messages';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

type Kind = 'anthropic' | 'gateway' | 'gemini' | 'groq';
interface Credentials { kind: Kind; url: string; headers: Record<string, string>; model: string; format: 'anthropic' | 'openai' }

function candidates(req: Request): Credentials[] {
  const env = process.env;
  const model = env.ASSISTANT_MODEL;
  const out: Credentials[] = [];
  if (env.ANTHROPIC_API_KEY) out.push({ kind: 'anthropic', url: ANTHROPIC_URL, headers: { 'x-api-key': env.ANTHROPIC_API_KEY }, model: model || 'claude-sonnet-5-5', format: 'anthropic' });
  if (env.GEMINI_API_KEY) out.push({ kind: 'gemini', url: GEMINI_URL, headers: { authorization: `Bearer ${env.GEMINI_API_KEY}` }, model: model || 'gemini-2.5-flash', format: 'openai' });
  if (env.GROQ_API_KEY) out.push({ kind: 'groq', url: GROQ_URL, headers: { authorization: `Bearer ${env.GROQ_API_KEY}` }, model: model || 'llama-3.3-70b-versatile', format: 'openai' });
  const oidc = req.headers.get('x-vercel-oidc-token') || env.VERCEL_OIDC_TOKEN || env.AI_GATEWAY_API_KEY;
  if (oidc) out.push({ kind: 'gateway', url: GATEWAY_URL, headers: { authorization: `Bearer ${oidc}` }, model: model || 'anthropic/claude-sonnet-5', format: 'anthropic' });
  return out;
}

type Role = 'user' | 'assistant';
interface InMessage { role: Role; content: string }

const SYSTEM_CHAT = `Eres el asistente de Brote, una aplicación española de organización de la alimentación.
Respondes en español de España, con frases claras y breves, y usas listas con guiones cuando ayudan.
Usa el contexto JSON que recibes (menú, preferencias, alergias, cumplimiento, lista de la compra) para personalizar las respuestas. Si un dato no está en el contexto, dilo en lugar de inventarlo.
Límites estrictos:
- No diagnosticas enfermedades, no interpretas síntomas ni analíticas y no recomiendas iniciar, cambiar o dejar medicación.
- No propones dietas de muy bajas calorías, ayunos prolongados ni objetivos agresivos. Ante objetivos de peso, embarazo, lactancia, enfermedades o conductas alimentarias de riesgo, recomienda acudir a un dietista-nutricionista o a un profesional sanitario.
- Respeta siempre las alergias e intolerancias indicadas y avisa de que conviene revisar el etiquetado.
- No interpretes cambios de peso como cambios de grasa corporal.
- Si te piden algo ajeno a alimentación, organización de comidas, compra o actividad física general, indícalo amablemente.`;

const SYSTEM_MEAL = `Estimas la composición de una comida a partir de una foto y/o una descripción.
Devuelve EXCLUSIVAMENTE JSON válido con esta forma: {"items":[{"name":"...","grams":0,"kcal":0,"protein":0,"carbs":0,"fat":0}]}
- name en español, grams es la cantidad estimada de ese alimento y los macronutrientes corresponden a esa cantidad.
- Si no puedes identificar la comida, devuelve {"items":[]}.
- No añadas texto fuera del JSON.`;

const SYSTEM_RECIPE = `Eres un cocinero español que escribe recetas caseras, sencillas y con sentido para una app de nutrición.
Devuelve EXCLUSIVAMENTE JSON válido con esta forma:
{"title":"...","description":"...","minutes":0,"ingredients":[{"id":"...","amount":0}],"steps":["..."]}
Reglas:
- Usa SOLO los ids de alimentos que te dan (copiados tal cual). Nunca inventes ids ni añadas otros alimentos; la sal y el agua no cuentan como ingredientes.
- amount es la cantidad de UNA ración en gramos (o ml si el alimento va en ml), realista para ese momento del día y ajustada a las kcal pedidas.
- El título es el nombre normal del plato en español de España (p. ej. «Merluza al horno con patatas»), sin adjetivos comerciales ni emojis, de menos de 60 caracteres.
- description: una frase corta.
- steps: de 3 a 7 pasos claros, en imperativo, sin numerar.
- Combina los alimentos como se haría en una cocina española real. Si algo no encaja (p. ej. chocolate con pescado), déjalo fuera.
- No des valores nutricionales: los calcula la app.
- Respeta las preferencias del usuario si las hay.`;

function cors(origin: string | null): Record<string, string> {
  const allowed = process.env.ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allowed ? (origin === allowed ? allowed : 'null') : origin ?? '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

function validMessages(v: unknown): v is InMessage[] {
  return Array.isArray(v) && v.length > 0 && v.length <= 20 && v.every((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.length <= 4000);
}

type Part = { type: 'text'; text: string } | { type: 'image'; mediaType: string; data: string };
interface Msg { role: Role; content: string | Part[] }

function requestBody(cred: Credentials, system: string, messages: Msg[], maxTokens: number, json = false): unknown {
  if (cred.format === 'anthropic') {
    return {
      model: cred.model, max_tokens: maxTokens, system,
      messages: messages.map((m) => ({
        role: m.role,
        content: typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p : { type: 'image', source: { type: 'base64', media_type: p.mediaType, data: p.data } })),
      })),
    };
  }
  return {
    model: cred.model, max_tokens: maxTokens,
    ...(json ? { response_format: { type: 'json_object' } } : {}),
    messages: [
      { role: 'system', content: system },
      ...messages.map((m) => ({
        role: m.role,
        content: typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p : { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.data}` } })),
      })),
    ],
  };
}

function headersFor(cred: Credentials): Record<string, string> {
  return { 'content-type': 'application/json', ...(cred.format === 'anthropic' ? { 'anthropic-version': '2023-06-01' } : {}), ...cred.headers };
}

async function callModel(cred: Credentials, system: string, messages: Msg[], maxTokens: number, json = false): Promise<string> {
  const res = await fetch(cred.url, { method: 'POST', headers: headersFor(cred), body: JSON.stringify(requestBody(cred, system, messages, maxTokens, json)) });
  if (res.status === 429) throw Object.assign(new Error('rate'), { status: 429 });
  if (!res.ok) {
    // Solo se registra el código de estado: nunca el contenido de la conversación.
    console.error('assistant_upstream_error', cred.kind, res.status);
    throw Object.assign(new Error('upstream'), { status: res.status === 402 || res.status === 403 ? 503 : 502 });
  }
  if (cred.format === 'anthropic') {
    const data = (await res.json()) as { content?: { type: string; text?: string }[] };
    return (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return (data.choices?.[0]?.message?.content ?? '').trim();
}

export function OPTIONS(req: Request): Response {
  return new Response(null, { status: 204, headers: cors(req.headers.get('origin')) });
}

const probes = new Map<Kind, { ok: boolean; at: number; status?: number }>();

/** Comprueba (como mucho cada 10 min por servicio, cada minuto si falló) que el modelo responde de verdad, con una petición mínima. */
async function reachable(cred: Credentials): Promise<boolean> {
  const p = probes.get(cred.kind);
  // lo que funciona se recuerda 10 min; un fallo solo 1 min (p. ej. justo tras activar el crédito)
  if (p && Date.now() - p.at < (p.ok ? 600_000 : 60_000)) return p.ok;
  try {
    const res = await fetch(cred.url, { method: 'POST', headers: headersFor(cred), body: JSON.stringify(requestBody(cred, 'Responde "ok".', [{ role: 'user', content: 'ok' }], 5)) });
    if (!res.ok) console.error('assistant_probe_error', cred.kind, res.status, (await res.text()).slice(0, 300));
    probes.set(cred.kind, { ok: res.ok, at: Date.now(), status: res.status });
  } catch {
    probes.set(cred.kind, { ok: false, at: Date.now() });
  }
  return probes.get(cred.kind)!.ok;
}

/** El primer servicio configurado que responde. */
async function pick(req: Request): Promise<Credentials | null> {
  for (const c of candidates(req)) if (await reachable(c)) return c;
  return null;
}

export async function GET(req: Request): Promise<Response> {
  const cred = await pick(req);
  const tried = candidates(req).map((c) => ({ provider: c.kind, status: probes.get(c.kind)?.status ?? null }));
  return json({ configured: !!cred, provider: cred?.kind ?? null, tried }, 200, cors(req.headers.get('origin')));
}

export async function POST(req: Request): Promise<Response> {
  const headers = cors(req.headers.get('origin'));
  const cred = await pick(req);
  if (!cred) return json({ error: 'El asistente no está configurado en el servidor.' }, 503, headers);

  const raw = await req.text();
  if (raw.length > 2_000_000) return json({ error: 'La petición es demasiado grande.' }, 413, headers);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'Petición no válida.' }, 400, headers);
  }

  try {
    if (body.task === 'chat') {
      if (!validMessages(body.messages)) return json({ error: 'Mensajes no válidos.' }, 400, headers);
      const ctx = JSON.stringify(body.context ?? {}).slice(0, 20_000);
      const msgs = body.messages as InMessage[];
      // El contexto se antepone al primer mensaje del usuario para que el modelo lo tenga presente.
      const first = msgs.findIndex((m) => m.role === 'user');
      const withCtx = msgs.map((m, i) => (i === first ? { role: m.role, content: `Contexto del usuario (JSON):\n${ctx}\n\nPregunta:\n${m.content}` } : m));
      // La API exige empezar por un mensaje del usuario.
      const trimmed = withCtx.slice(Math.max(0, first));
      const reply = await callModel(cred, SYSTEM_CHAT, trimmed, 900);
      return json({ reply: reply || 'No he podido generar una respuesta. Inténtalo de nuevo.' }, 200, headers);
    }

    if (body.task === 'analyze-meal') {
      const text = typeof body.text === 'string' ? body.text.slice(0, 400) : '';
      const img = typeof body.imageDataUrl === 'string' ? body.imageDataUrl : '';
      const m = img.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!text && !m) return json({ error: 'Añade una foto o una descripción.' }, 400, headers);
      const content: Part[] = [];
      if (m) content.push({ type: 'image', mediaType: m[1], data: m[2] });
      content.push({ type: 'text', text: text ? `Descripción: ${text}` : 'Estima la comida de la foto.' });
      const out = await callModel(cred, SYSTEM_MEAL, [{ role: 'user', content }], 700, true);
      const jsonText = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
      const parsed = JSON.parse(jsonText) as { items?: Record<string, unknown>[] };
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
      const items = (parsed.items ?? [])
        .filter((i) => typeof i.name === 'string' && num(i.grams) > 0)
        .slice(0, 12)
        .map((i) => ({ name: String(i.name).slice(0, 60), grams: num(i.grams), kcal: num(i.kcal), protein: num(i.protein), carbs: num(i.carbs), fat: num(i.fat) }));
      return json({ items }, 200, headers);
    }

    if (body.task === 'recipe') {
      const parseFoods = (v: unknown) =>
        (Array.isArray(v) ? v : [])
          .filter((f): f is { id: string; name: string; unit?: string } => !!f && typeof f.id === 'string' && typeof f.name === 'string' && f.id.length <= 60 && f.name.length <= 80)
          .slice(0, 30)
          .map((f) => ({ id: f.id, name: f.name, unit: f.unit === 'ml' ? 'ml' : 'g' }));
      const foods = parseFoods(body.foods);
      const basics = parseFoods(body.basics).slice(0, 15);
      if (!foods.length) return json({ error: 'Elige al menos un alimento.' }, 400, headers);
      const slots: Record<string, string> = { desayuno: 'desayuno', comida: 'comida (mediodía)', cena: 'cena', merienda: 'merienda o media mañana' };
      const slot = typeof body.slot === 'string' && slots[body.slot] ? slots[body.slot] : 'comida (mediodía)';
      const kcal = typeof body.kcal === 'number' && body.kcal >= 100 && body.kcal <= 2000 ? Math.round(body.kcal) : null;
      const notes = typeof body.notes === 'string' ? body.notes.slice(0, 200) : '';
      const avoid = (Array.isArray(body.avoid) ? body.avoid : []).filter((t): t is string => typeof t === 'string').slice(0, 6).map((t) => t.slice(0, 80));
      const fmt = (l: typeof foods) => l.map((f) => `- ${f.id}: ${f.name} (${f.unit})`).join('\n');
      const prompt = [
        `Momento: ${slot}. Una ración${kcal ? ` de unas ${kcal} kcal` : ''}.`,
        `Alimentos elegidos (úsalos todos si encajan; si alguno no encaja en este plato, déjalo fuera):\n${fmt(foods)}`,
        basics.length ? `Básicos que también puedes usar si hacen falta:\n${fmt(basics)}` : 'No añadas ningún alimento que no esté en la lista.',
        notes ? `Preferencias del usuario: ${notes}` : '',
        avoid.length ? `Propón algo distinto de: ${avoid.join('; ')}.` : '',
      ].filter(Boolean).join('\n\n');
      const out = await callModel(cred, SYSTEM_RECIPE, [{ role: 'user', content: prompt }], 1200, true);
      const parsed = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)) as Record<string, unknown>;
      const allowed = new Set([...foods, ...basics].map((f) => f.id));
      const ingredients = (Array.isArray(parsed.ingredients) ? parsed.ingredients : [])
        .filter((i): i is { id: string; amount: number } => !!i && allowed.has(i.id) && typeof i.amount === 'number' && i.amount > 0 && i.amount <= 1000)
        .map((i) => ({ id: i.id, amount: Math.round(i.amount) }));
      const steps = (Array.isArray(parsed.steps) ? parsed.steps : []).filter((x): x is string => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 400));
      return json({ recipe: { title: String(parsed.title ?? '').slice(0, 80), description: String(parsed.description ?? '').slice(0, 200), minutes: Number(parsed.minutes) || 25, ingredients, steps } }, 200, headers);
    }

    return json({ error: 'Tarea desconocida.' }, 400, headers);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 429) return json({ error: 'El servicio de IA está saturado. Inténtalo en unos segundos.' }, 429, headers);
    if (status === 503) return json({ error: 'El servicio de IA no está disponible para esta cuenta (créditos o permisos).' }, 503, headers);
    return json({ error: 'El servicio de IA no ha respondido correctamente.' }, 502, headers);
  }
}

declare const process: { env: Record<string, string | undefined> };
