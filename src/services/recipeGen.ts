import type { AppData, Food, Macros, MealSlot } from '../types';
import { getFood } from './catalog';
import { addMacros, foodMacros, ZERO } from './nutrition';
import { SLOT_SHARE } from './planner';

/**
 * «Crear receta con mis alimentos».
 *
 * Una receta creada es SIEMPRE: alimentos de la base de Brote + cantidad por ración (g/ml)
 * + pasos. Las calorías y macros los calcula la app con sus valores (BEDCA/USDA), nunca
 * quien la escribe. La puede escribir la IA (api/assistant.ts, tarea 'recipe') o, si no
 * hay IA disponible, este generador propio, que no necesita conexión.
 */

export type CreatorSlot = 'desayuno' | 'comida' | 'cena' | 'merienda';

export interface RecipeIdea {
  title: string;
  description: string;
  minutes: number;
  /** alimentos de la base con su cantidad por ración (g o ml) */
  items: { foodId: string; amount: number }[];
  steps: string[];
  /** 'ia' = la escribió la IA; 'local' = generador propio de Brote */
  source: 'ia' | 'local';
  /** alimentos elegidos que no encajaban en el plato */
  skipped: string[];
  /** aviso si las kcal quedan lejos de lo pedido sin forzar cantidades absurdas */
  tip?: string;
}

/** No hay con qué hacer un plato (p. ej. solo especias o solo harina). */
export class CreatorError extends Error {}

export interface CreatorInput {
  foodIds: string[];
  slot: CreatorSlot;
  /** kcal por ración que se buscan (null = las habituales para ese momento) */
  kcal: number | null;
  /** aceite, ajo, especias, limón… aunque no estén en la lista */
  basics: boolean;
  /** 0, 1, 2… cambia el modo de cocinarlo («Otra versión») */
  variant: number;
}

/** Básicos que se pueden añadir aunque no se hayan elegido (si el usuario lo permite). */
export const BASIC_IDS = ['aceite', 'ajo', 'cebolla', 'perejil', 'pimenton', 'comino', 'oregano', 'tomillo', 'laurel', 'limon', 'vinagre', 'canela'] as const;

/** kcal por ración de referencia para cada momento (si no hay objetivo en el perfil). */
const DEFAULT_KCAL: Record<CreatorSlot, number> = { desayuno: 400, comida: 650, cena: 500, merienda: 220 };

export function suggestedKcal(data: Pick<AppData, 'profile'>, slot: CreatorSlot): number {
  const t = data.profile.targets?.kcal;
  if (!t) return DEFAULT_KCAL[slot];
  const slots = data.profile.mealSlots.length ? data.profile.mealSlots : (['desayuno', 'comida', 'cena'] as MealSlot[]);
  const total = slots.reduce((a, s) => a + SLOT_SHARE[s], 0) || 1;
  const s: MealSlot = slot === 'merienda' && !slots.includes('merienda') && slots.includes('mediamanana') ? 'mediamanana' : slot;
  return Math.round(((t * SLOT_SHARE[s]) / total) / 10) * 10;
}

// ---------------------------------------------------------------- clasificación

type Role = 'protein' | 'legume' | 'egg' | 'cured' | 'carb' | 'bread' | 'wrap' | 'veg' | 'saladLeaf' | 'aromatic' | 'herb' | 'fruit' | 'dairy' | 'cheese' | 'milk' | 'fat' | 'nuts' | 'sauce' | 'spice' | 'sweet' | 'other';

const SALAD = new Set(['lechuga', 'rucula', 'canonigos', 'kale', 'pepino', 'tomate', 'tomate_cherry', 'rabanos', 'cebolla_morada', 'brotes_soja', 'maiz', 'aceitunas', 'palmito']);
const AROMATIC = new Set(['ajo', 'cebolla', 'cebolla_morada', 'puerro', 'jengibre']);
const HERB = new Set(['perejil']);
const STARCHY_VEG = new Set(['patata', 'boniato']);
const DRY_CARB = new Set(['arroz', 'arroz_integral', 'arroz_basmati', 'pasta', 'pasta_integral', 'pasta_huevo', 'quinoa', 'cuscus', 'bulgur', 'fideos_arroz', 'mijo', 'semola']);
const COOKED_CARB = new Set(['pasta_cocida', 'arroz_integral_cocido']);
const DRY_LEGUME = new Set(['garbanzos_secos', 'lentejas_secas', 'alubias_secas']);
const BREAKFAST_CEREAL = new Set(['avena', 'muesli', 'granola', 'copos_maiz', 'harina_avena']);
const LIQUID_MILK = /^(leche|bebida_|kefir)/;
const NOT_A_DISH = new Set(['harina', 'harina_integral', 'harina_maiz', 'harina_garbanzo', 'maicena', 'levadura_quimica', 'pan_rallado', 'caldo', 'caldo_pollo', 'caldo_pescado', 'proteina_whey', 'proteina_soja']);

function roleOf(f: Food): Role {
  const id = f.id;
  const g = f.group ?? '';
  if (id === 'aceite' || id === 'mantequilla' || id === 'aguacate') return 'fat';
  if (id === 'tomate_triturado' || /^nata/.test(id)) return 'sauce';
  if (id === 'alcaparras' || id === 'pepinillos') return 'other';
  if (AROMATIC.has(id)) return 'aromatic';
  if (HERB.has(id)) return 'herb';
  if (SALAD.has(id)) return 'saladLeaf';
  if (STARCHY_VEG.has(id) || DRY_CARB.has(id) || COOKED_CARB.has(id) || id === 'gnocchi' || id === 'masa_pizza' || BREAKFAST_CEREAL.has(id)) return 'carb';
  if (id === 'tortilla_trigo' || id === 'tortilla_maiz' || id === 'pan_pita') return 'wrap';
  if (/^pan/.test(id) || id === 'tortitas_arroz') return 'bread';
  if (id === 'huevo' || id === 'claras' || id === 'huevo_codorniz' || id === 'yema') return 'egg';
  if (g === 'Legumbres' || DRY_LEGUME.has(id) || id === 'edamame') return 'legume';
  if (g === 'Embutidos y fiambres') return 'cured';
  if (g === 'Quesos' || id === 'queso_batido') return 'cheese';
  if (LIQUID_MILK.test(id)) return 'milk';
  if (f.category === 'lacteos' || id === 'skyr' || id === 'yogur_soja') return 'dairy';
  if (f.category === 'proteinas' || g === 'Pescados' || g === 'Mariscos' || g === 'Proteína vegetal' || id === 'soja_texturizada') return 'protein';
  if (g === 'Frutas' && f.category !== 'otros') return 'fruit';
  if (g === 'Frutas') return 'nuts'; // pasas, dátiles, orejones: en poca cantidad
  if (g === 'Frutos secos y semillas') return 'nuts';
  if (g === 'Azúcares y dulces') return 'sweet';
  if (id === 'canela' || id === 'comino' || id === 'oregano' || id === 'laurel' || id === 'tomillo' || id === 'pimenton' || id === 'azafran') return 'spice';
  if (g === 'Salsas y condimentos' || id === 'miso') return 'sauce';
  if (g === 'Verduras y hortalizas' || f.category === 'verduras') return 'veg';
  return 'other';
}

const isFish = (f: Food) => f.group === 'Pescados' || f.group === 'Mariscos' || f.tags?.includes('pescado');

/** Cantidad base por ración (g/ml) para una comida principal de unas 600 kcal. */
function basePortion(f: Food, role: Role, slot: CreatorSlot): number {
  const light = slot === 'cena' ? 0.85 : 1;
  const id = f.id;
  switch (role) {
    case 'protein':
      if (f.category === 'conservas') return 80;
      if (id === 'tofu' || id === 'tempeh' || id === 'seitan') return 150;
      if (id === 'soja_texturizada') return 50;
      return Math.round(150 * light);
    case 'legume': return DRY_LEGUME.has(id) ? 70 : 200;
    case 'egg': return id === 'claras' ? 150 : id === 'yema' ? 20 : 110;
    case 'cured': return 40;
    case 'carb':
      if (STARCHY_VEG.has(id)) return Math.round(200 * light);
      if (COOKED_CARB.has(id)) return Math.round(180 * light);
      if (id === 'gnocchi') return Math.round(170 * light);
      if (id === 'masa_pizza') return 110;
      if (BREAKFAST_CEREAL.has(id)) return 45;
      return Math.round(75 * light);
    case 'bread': return id === 'tortitas_arroz' ? 30 : 60;
    case 'wrap': return 65;
    case 'veg': return 150;
    case 'saladLeaf': return id === 'aceitunas' || id === 'maiz' ? 30 : id === 'lechuga' || id === 'rucula' || id === 'canonigos' || id === 'kale' ? 60 : 100;
    case 'aromatic': return id === 'ajo' ? 5 : id === 'jengibre' ? 5 : 60;
    case 'herb': return 3;
    case 'fruit': return id === 'limon' || id === 'lima' ? 15 : 150;
    case 'dairy': return id === 'nata_ligera' ? 40 : 125;
    case 'cheese': return /parmesano|rallado|curado|manchego|semicurado|gruyere|roquefort|cabrales|cheddar|emmental|gouda|edam|provolone/.test(id) ? 25 : 60;
    case 'milk': return 200;
    case 'fat': return id === 'aguacate' ? 60 : 10;
    case 'nuts': return 20;
    case 'sauce': return id === 'tomate_frito' || id === 'tomate_triturado' || id === 'bechamel' ? 80 : id === 'hummus' ? 50 : 15;
    case 'spice': return 1;
    case 'sweet': return id === 'cacao' || id === 'cacao_soluble' ? 8 : 12;
    default: return 30;
  }
}

// ---------------------------------------------------------------- utilidades de texto

/** «Pechuga de pollo» → «pechuga de pollo»; quita aclaraciones entre paréntesis o tras coma. */
export function shortName(f: Food): string {
  const base = f.name.split(/[(,]/)[0].trim().replace(/ (cocidas|cocidos|en conserva)$/i, '');
  return base.charAt(0).toLowerCase() + base.slice(1);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}

// ---------------------------------------------------------------- generador propio

interface Chosen { food: Food; role: Role }

type Method = {
  key: string;
  minutes: number;
  title: (c: Ctx) => string;
  steps: (c: Ctx) => string[];
};

interface Ctx {
  main?: Food;
  mains: Food[];
  carb?: Food;
  vegs: Food[];
  leaves: Food[];
  aromatics: Food[];
  /** embutidos (chorizo, jamón, bacon…) */
  cured: Food[];
  /** salsas y bases (tomate frito, pesto, bechamel…) */
  sauces: Food[];
  /** pan, tortillas de trigo… que acompañan */
  sides: Food[];
  /** queso, frutos secos, hierbas, especias, aguacate… */
  toppings: Food[];
  slot: CreatorSlot;
}

const n = (f?: Food) => (f ? shortName(f) : '');
const names = (fs: (Food | undefined)[]) => fs.filter((f): f is Food => !!f).map(n);
const COOKING_SAUCE = /tomate_frito|tomate_triturado|bechamel|pesto|salsa_soja|leche_coco|caldo|miso|nata/;
const aromaticStep = (c: Ctx) => (c.aromatics.length ? `Pica ${list(c.aromatics.map(n))} y sofríe a fuego medio con el aceite 3–4 minutos.` : '');
const curedStep = (c: Ctx, raw = false) => (c.cured.length ? (raw ? `Añade ${list(c.cured.map(n))} en tiras.` : `Añade ${list(c.cured.map(n))} en dados y rehoga 1 minuto.`) : '');
const sauceStep = (c: Ctx, cold = false) => {
  if (!c.sauces.length) return '';
  if (cold) return c.sauces.some((f) => COOKING_SAUCE.test(f.id)) ? `Calienta ${list(c.sauces.map(n))} en un cazo y sirve por encima.` : `Aliña con ${list(c.sauces.map(n))}.`;
  return `Añade ${list(c.sauces.map(n))} y deja que se integre a fuego suave 2–3 minutos.`;
};
const toppingStep = (c: Ctx) => {
  const t = c.toppings.filter((f) => roleOf(f) !== 'spice');
  const spices = c.toppings.filter((f) => roleOf(f) === 'spice');
  const out: string[] = [];
  if (spices.length) out.push(`Sazona con ${list(spices.map(n))}.`);
  if (t.length) out.push(`Termina con ${list(t.map((f) => (f.id === 'limon' || f.id === 'lima' ? `unas gotas de ${n(f)}` : n(f))))}.`);
  return out.join(' ');
};
const sideStep = (c: Ctx) => (c.sides.length ? `Acompaña con ${list(c.sides.map(n))}.` : '');
/** «Corta en dados…» (sin pronombres que obliguen a concordar género y número) */
const vegCook = (c: Ctx, how: 'plancha' | 'saltear' | 'rehogar') => {
  if (!c.vegs.length) return '';
  const v = list(c.vegs.map(n));
  if (how === 'plancha') return `Corta ${v} y haz a la plancha con unas gotas de aceite, hasta que esté tierno.`.replace('esté tierno', c.vegs.length > 1 ? 'esté todo tierno' : 'quede tierno');
  if (how === 'saltear') return `Añade ${v} en tiras y saltea 4–5 minutos, que quede al dente.`;
  return `Añade ${v} en trozos y rehoga 3 minutos.`;
};

function carbStep(c: Ctx): string {
  const f = c.carb;
  if (!f) return '';
  const id = f.id;
  if (STARCHY_VEG.has(id)) return `Pela ${n(f)}, corta en dados y cuece o asa unos 20 minutos, hasta que se pinche con facilidad.`;
  if (COOKED_CARB.has(id)) return `Calienta ${n(f)} unos minutos en la sartén.`;
  if (/^arroz/.test(id)) return `Cuece ${n(f)} en agua con sal (15–18 minutos${/integral/.test(id) ? ', 30 si es integral' : ''}) y escurre.`;
  if (/pasta|fideos/.test(id)) return `Cuece ${n(f)} en abundante agua con sal el tiempo que indique el paquete y escurre.`;
  if (id === 'quinoa' || id === 'mijo') return `Lava ${n(f)} y cuece 12–15 minutos en el doble de agua.`;
  if (id === 'cuscus' || id === 'bulgur' || id === 'semola') return `Hidrata ${n(f)} con el mismo volumen de agua hirviendo, tapa 5 minutos y suelta los granos con un tenedor.`;
  if (id === 'gnocchi') return `Cuece ${n(f)} en agua hirviendo hasta que suban a la superficie (2–3 minutos).`;
  return '';
}

const onlyLegumes = (c: Ctx) => c.mains.length > 0 && c.mains.every((f) => roleOf(f) === 'legume');
const ready = (f: Food) => f.category === 'conservas' || roleOf(f) === 'legume';

function proteinCook(c: Ctx, how: 'plancha' | 'horno' | 'salteado' | 'guiso'): string {
  const fresh = c.mains.filter((f) => !ready(f) && roleOf(f) !== 'egg');
  const canned = c.mains.filter(ready);
  const out: string[] = [];
  const dry = canned.filter((f) => DRY_LEGUME.has(f.id));
  if (dry.length) out.push(`Deja ${list(dry.map(n))} en remojo la noche anterior y cuece hasta que estén tiernas (1 hora aproximadamente).`);
  const tins = canned.filter((f) => !DRY_LEGUME.has(f.id));
  if (tins.length) out.push(`Escurre ${list(tins.map(n))}${tins.some((f) => roleOf(f) === 'legume') ? (tins.length > 1 ? ' (enjuaga las legumbres)' : ' y enjuaga') : ''}.`);
  if (fresh.length) {
    const nm = list(fresh.map(n));
    const fish = fresh.some(isFish);
    if (how === 'plancha') out.push(`Seca ${nm}, salpimienta y cocina a la plancha bien caliente ${fish ? '2–3 minutos por cada lado' : '4–5 minutos por cada lado'}.`);
    else if (how === 'horno') out.push(`Pon ${nm} en la bandeja, salpimienta y hornea a 200 °C ${fish ? '12–15 minutos' : '20–25 minutos'}.`);
    else if (how === 'salteado') out.push(fresh.every((f) => f.group === 'Mariscos') ? `Saltea ${nm} a fuego fuerte 2–3 minutos.` : `Corta ${nm} en tiras o dados, salpimienta y saltea a fuego fuerte hasta que se dore.`);
    else out.push(`Añade ${nm} en trozos, salpimienta y dora unos minutos.`);
  }
  return out.join(' ');
}

const METHODS: Record<string, Method> = {
  plancha: {
    key: 'plancha', minutes: 20,
    title: (c) => `${cap(n(c.main))} a la plancha${[c.carb, ...c.vegs, ...c.leaves].filter(Boolean).length ? ` con ${list(names([c.carb, ...c.vegs, ...c.leaves]).slice(0, 2))}` : ''}`,
    steps: (c) => [carbStep(c), vegCook(c, 'plancha'), c.leaves.length ? `Lava y corta ${list(c.leaves.map(n))}.` : '', proteinCook(c, 'plancha'), curedStep(c, true), sauceStep(c, true) || 'Sirve todo junto con un hilo de aceite.', toppingStep(c), sideStep(c)],
  },
  horno: {
    key: 'horno', minutes: 35,
    title: (c) => `${cap(n(c.main))} al horno${[c.carb, ...c.vegs].filter(Boolean).length ? ` con ${list(names([c.carb, ...c.vegs]).slice(0, 2))}` : ''}`,
    steps: (c) => {
      const tray = [c.carb && STARCHY_VEG.has(c.carb.id) ? c.carb : undefined, ...c.vegs, ...c.aromatics].filter((x): x is Food => !!x);
      return ['Precalienta el horno a 200 °C.', tray.length ? `Corta ${list(tray.map(n))} en trozos, aliña con aceite y sal y hornea 15 minutos en una bandeja.` : '', c.carb && !STARCHY_VEG.has(c.carb.id) ? carbStep(c) : '', proteinCook(c, 'horno'), curedStep(c, true), sauceStep(c, true), toppingStep(c), sideStep(c)];
    },
  },
  salteado: {
    key: 'salteado', minutes: 20,
    title: (c) => `Salteado de ${list(names([c.main, ...(c.mains.length ? c.vegs : [])]).slice(0, 2))}${c.carb && !STARCHY_VEG.has(c.carb.id) ? ` con ${n(c.carb)}` : ''}`,
    steps: (c) => [carbStep(c), aromaticStep(c), curedStep(c), proteinCook(c, 'salteado'), vegCook(c, 'saltear'), sauceStep(c), c.carb ? `Incorpora ${n(c.carb)}, mezcla un minuto y sirve.` : 'Sirve recién hecho.', toppingStep(c), sideStep(c)],
  },
  guiso: {
    key: 'guiso', minutes: 40,
    title: (c) => `Guiso de ${n(c.main)}${[...c.vegs, ...c.cured, c.carb].filter(Boolean).length ? ` con ${list(names([...c.cured, ...c.vegs, c.carb]).slice(0, 2))}` : ''}`,
    steps: (c) => {
      const legumes = c.mains.filter((f) => roleOf(f) === 'legume' && !DRY_LEGUME.has(f.id));
      const prep = c.mains.filter((f) => !ready(f));
      return [
        aromaticStep(c) || 'Calienta el aceite en una cazuela.',
        curedStep(c),
        prep.length ? proteinCook({ ...c, mains: prep }, 'guiso') : '',
        [...c.vegs, ...(c.carb ? [c.carb] : [])].length ? `Añade ${list([...c.vegs, ...(c.carb ? [c.carb] : [])].map(n))} en trozos y rehoga 3 minutos.` : '',
        sauceStep(c),
        c.mains.some((f) => DRY_LEGUME.has(f.id)) ? `Añade ${list(c.mains.filter((f) => DRY_LEGUME.has(f.id)).map(n))} (en remojo desde la noche anterior), cubre con agua, sala y cuece a fuego suave 1 hora.` : 'Cubre con agua o caldo, sala y cuece a fuego suave 20–25 minutos, hasta que todo esté tierno.',
        legumes.length ? `Escurre y enjuaga ${list(legumes.map(n))} y añade en los últimos 10 minutos.` : '',
        c.mains.filter((f) => f.category === 'conservas' && roleOf(f) !== 'legume').length ? `Al final, añade ${list(c.mains.filter((f) => f.category === 'conservas' && roleOf(f) !== 'legume').map(n))} escurrido.` : '',
        toppingStep(c), sideStep(c),
      ];
    },
  },
  pasta: {
    key: 'pasta', minutes: 20,
    title: (c) => `${cap(n(c.carb))} con ${list(names([...c.mains, ...c.cured, ...c.vegs, ...c.sauces]).slice(0, 2)) || 'aceite y ajo'}`,
    steps: (c) => [carbStep(c), aromaticStep(c), curedStep(c), proteinCook(c, 'salteado'), vegCook(c, 'saltear'), sauceStep(c), `Mezcla con ${n(c.carb)} en la sartén un minuto.`, c.leaves.length ? `Añade ${list(c.leaves.map(n))} troceado al servir.`.replace('troceado al servir', 'al servir') : '', toppingStep(c) || 'Sirve caliente.'],
  },
  arroz: {
    key: 'arroz', minutes: 30,
    title: (c) => `${c.carb && /^arroz/.test(c.carb.id) ? 'Arroz salteado' : cap(n(c.carb))} con ${list(names([...c.mains, ...c.cured, ...c.vegs]).slice(0, 2)) || 'verduras'}`,
    steps: (c) => [carbStep(c), aromaticStep(c), curedStep(c), proteinCook(c, 'salteado'), c.vegs.length ? `Añade ${list(c.vegs.map(n))} en dados pequeños y saltea 5 minutos.` : '', sauceStep(c), `Incorpora ${n(c.carb)} y saltea todo junto 2 minutos a fuego fuerte.`, c.leaves.length ? `Sirve con ${list(c.leaves.map(n))} en crudo al lado.` : '', toppingStep(c)],
  },
  ensalada: {
    key: 'ensalada', minutes: 15,
    title: (c) => `Ensalada de ${list(names([...c.mains, c.carb, ...c.leaves, ...c.vegs]).slice(0, 3))}`,
    steps: (c) => [c.carb ? `${carbStep(c)} Deja enfriar.` : '', proteinCook(c, 'plancha'), c.mains.some((f) => !ready(f) && roleOf(f) !== 'egg') ? 'Deja templar y corta en tiras.' : '', c.mains.some((f) => roleOf(f) === 'egg') ? 'Cuece los huevos 10 minutos, enfría en agua y pela.' : '', [...c.leaves, ...c.vegs].length ? `Lava y corta ${list([...c.leaves, ...c.vegs].map(n))}.` : '', curedStep(c, true), `Junta todo en un bol y aliña con ${c.sauces.length ? list(c.sauces.map(n)) : 'aceite, sal y unas gotas de vinagre o limón'}.`, toppingStep(c), sideStep(c)],
  },
  tortilla: {
    key: 'tortilla', minutes: 20,
    title: (c) => `Tortilla de ${list(names([...c.mains.filter((f) => roleOf(f) !== 'egg'), c.carb, ...c.vegs, ...c.cured]).slice(0, 2)) || 'huevo'}`,
    steps: (c) => [c.carb && STARCHY_VEG.has(c.carb.id) ? `Corta ${n(c.carb)} en láminas finas y fríe a fuego suave con el aceite unos 15 minutos, hasta que esté tierna.` : carbStep(c), aromaticStep(c), vegCook(c, 'saltear'), curedStep(c), proteinCook({ ...c, mains: c.mains.filter((f) => roleOf(f) !== 'egg') }, 'salteado'), 'Bate los huevos con una pizca de sal y mezcla con el resto.', 'Cuaja la tortilla en una sartén pequeña a fuego medio, dale la vuelta con un plato y termina 1–2 minutos.', toppingStep(c), sideStep(c)],
  },
  revuelto: {
    key: 'revuelto', minutes: 12,
    title: (c) => `Revuelto de ${list(names([...c.mains.filter((f) => roleOf(f) !== 'egg'), ...c.vegs, ...c.cured]).slice(0, 2)) || 'huevo'}${c.carb ? ` con ${n(c.carb)}` : ''}`,
    steps: (c) => [carbStep(c), aromaticStep(c), vegCook(c, 'saltear'), curedStep(c), proteinCook({ ...c, mains: c.mains.filter((f) => roleOf(f) !== 'egg') }, 'salteado'), 'Baja el fuego, añade los huevos batidos con sal y remueve sin parar hasta que cuajen pero sigan jugosos.', c.carb ? `Sirve con ${n(c.carb)} al lado.` : '', toppingStep(c), sideStep(c)],
  },
  crema: {
    key: 'crema', minutes: 30,
    title: (c) => `Crema de ${list(names([c.main, ...c.vegs]).slice(0, 2))}`,
    steps: (c) => [aromaticStep(c) || 'Calienta el aceite en una olla.', `Añade ${list(names([c.main, ...c.vegs, c.carb]))} en trozos y rehoga 5 minutos.`, 'Cubre justo con agua o caldo, sala y cuece 20 minutos.', 'Tritura hasta que quede fina y ajusta de sal.', curedStep(c, true), toppingStep(c), sideStep(c)],
  },
  verduras: {
    key: 'verduras', minutes: 20,
    title: (c) => `Salteado de ${list(names([c.main, ...c.vegs]).slice(0, 3))}${c.carb ? ` con ${n(c.carb)}` : ''}`,
    steps: (c) => [carbStep(c), aromaticStep(c), curedStep(c), `Corta ${list(names([c.main, ...c.vegs]))} en tiras y saltea a fuego fuerte 5–6 minutos, que quede al dente.`, sauceStep(c), c.carb ? `Incorpora ${n(c.carb)} y mezcla.` : '', toppingStep(c), sideStep(c)],
  },
  wrap: {
    key: 'wrap', minutes: 15,
    title: (c) => `Wrap de ${list(names([...c.mains, ...c.cured, ...c.vegs, ...c.leaves]).slice(0, 2)) || 'verduras'}`,
    steps: (c) => [proteinCook(c, 'salteado'), c.vegs.length ? `Saltea ${list(c.vegs.map(n))} en tiras.` : '', c.leaves.length ? `Lava y corta ${list(c.leaves.map(n))}.` : '', `Calienta ${n(c.sides.find((f) => roleOf(f) === 'wrap'))} en la sartén 20 segundos por cada lado.`, `Rellena con todo${c.sauces.length ? ` y ${list(c.sauces.map(n))}` : ''}${c.toppings.length ? `, ${list(c.toppings.map(n))}` : ''}, enrolla apretando y corta por la mitad.`],
  },
  pizza: {
    key: 'pizza', minutes: 25,
    title: (c) => `Pizza de ${list(names([...c.mains, ...c.cured, ...c.vegs]).slice(0, 2)) || 'verduras'}`,
    steps: (c) => ['Precalienta el horno a 220 °C.', 'Extiende la masa en una bandeja con papel de horno.', c.sauces.length ? `Cubre con ${list(c.sauces.map(n))}.` : '', `Reparte por encima ${list(names([...c.mains, ...c.cured, ...c.vegs, ...c.leaves, ...c.toppings])) || 'los ingredientes'}.`, 'Hornea 12–15 minutos, hasta que el borde esté dorado.'],
  },
  bol: {
    key: 'bol', minutes: 20,
    title: (c) => `Bol de ${c.carb ? n(c.carb) : n(c.main)} con ${list(names([...(c.carb ? c.mains : c.mains.slice(1)), ...c.vegs, ...c.leaves]).slice(0, 2)) || 'verduras'}`,
    steps: (c) => [carbStep(c), proteinCook(c, 'plancha'), c.vegs.length ? `Saltea o asa ${list(c.vegs.map(n))}.` : '', c.leaves.length ? `Lava y corta ${list(c.leaves.map(n))}.` : '', curedStep(c, true), `Monta el bol por secciones y aliña con ${c.sauces.length ? list(c.sauces.map(n)) : 'aceite y sal'}.`, toppingStep(c)],
  },
};

/** Cuáles de los métodos tienen sentido con estos alimentos (por orden de preferencia). */
function methodsFor(c: Ctx): string[] {
  const out: string[] = [];
  const main = c.main;
  const mainRole = c.mains.length && main ? roleOf(main) : null;
  const carb = c.carb;
  const hotSauce = c.sauces.some((f) => COOKING_SAUCE.test(f.id));
  if (c.sides.some((f) => f.id === 'masa_pizza') || carb?.id === 'masa_pizza') return ['pizza'];
  if (c.sides.some((f) => roleOf(f) === 'wrap')) out.push('wrap');
  if (c.leaves.length >= 2 && !hotSauce) out.push('ensalada');
  if (mainRole === 'egg') {
    if (carb && STARCHY_VEG.has(carb.id)) out.push('tortilla');
    out.push(c.slot === 'cena' ? 'revuelto' : 'tortilla', c.slot === 'cena' ? 'tortilla' : 'revuelto');
  }
  if (carb && /pasta|fideos|gnocchi/.test(carb.id)) out.push('pasta');
  if (carb && /^arroz|quinoa|cuscus|bulgur|mijo/.test(carb.id)) out.push(/^arroz/.test(carb.id) && !c.leaves.length ? 'arroz' : 'bol', 'arroz');
  if (onlyLegumes(c)) out.push('guiso', hotSauce ? 'guiso' : 'ensalada');
  if (mainRole === 'legume') out.push('bol');
  if (c.leaves.length === 1 && !c.vegs.length && !carb && !hotSauce) out.push('ensalada');
  if (mainRole && mainRole !== 'legume' && mainRole !== 'egg') {
    if (main!.category === 'conservas') out.push(hotSauce ? 'pasta' : 'ensalada', 'bol');
    else out.push('plancha', 'horno', 'salteado', 'guiso');
  }
  if (!c.mains.length && (c.vegs.length || main)) out.push('crema', 'verduras');
  const uniq = [...new Set(out)].filter((k) => METHODS[k] && (k !== 'pasta' || (carb && /pasta|fideos|gnocchi/.test(carb.id))));
  return uniq.length ? uniq : ['bol'];
}

function breakfastIdea(picks: Chosen[], variant: number): { title: string; steps: string[]; minutes: number } {
  const by = (r: Role) => picks.filter((p) => p.role === r).map((p) => p.food);
  const dairy = by('dairy'), milk = by('milk'), fruit = by('fruit'), nuts = by('nuts'), bread = by('bread'), cheese = by('cheese'), eggs = by('egg'), cured = by('cured'), sweet = by('sweet'), fat = by('fat');
  const cereal = by('carb').filter((f) => BREAKFAST_CEREAL.has(f.id));
  const tops = [...fruit, ...nuts, ...sweet].map(n);
  const options: { title: string; steps: string[]; minutes: number }[] = [];
  if (bread.length) {
    const on = [...fat, ...cheese, ...cured, ...eggs, ...by('saladLeaf'), ...by('veg'), ...fruit, ...sweet].map(n);
    options.push({ title: `Tostada de ${n(bread[0])}${on.length ? ` con ${list(on.slice(0, 3))}` : ''}`, minutes: eggs.length ? 12 : 8, steps: [`Tuesta ${n(bread[0])}.`, eggs.length ? 'Haz el huevo a la plancha o revuelto con una pizca de sal.' : '', fat.some((f) => f.id === 'aguacate') ? 'Machaca el aguacate con un poco de sal.' : '', on.length ? `Cubre con ${list(on)}.` : 'Termina con un hilo de aceite.', fruit.length && !on.includes(n(fruit[0])) ? `Acompaña con ${list(fruit.map(n))}.` : ''] });
  }
  if (cereal.length && (milk.length || dairy.length)) {
    const liquid = milk[0] ?? dairy[0];
    options.push({ title: `Porridge de ${n(cereal[0])}${tops.length ? ` con ${list(tops.slice(0, 2))}` : ''}`, minutes: 10, steps: [`Cuece ${n(cereal[0])} con ${n(liquid)} a fuego suave 4–5 minutos, removiendo, hasta que espese.`, tops.length ? `Sirve con ${list(tops)} por encima.` : 'Sirve templado.'] });
  }
  if (dairy.length) {
    options.push({ title: `Bol de ${n(dairy[0])}${[...cereal, ...fruit, ...nuts].length ? ` con ${list([...fruit, ...cereal, ...nuts].map(n).slice(0, 3))}` : ''}`, minutes: 5, steps: [`Pon ${n(dairy[0])} en un bol.`, fruit.length ? `Trocea ${list(fruit.map(n))}.` : '', [...cereal, ...fruit, ...nuts, ...sweet].length ? `Añade por encima ${list([...fruit, ...cereal, ...nuts, ...sweet].map(n))}.` : ''] });
  }
  if ((milk.length || dairy.length) && fruit.length) {
    options.push({ title: `Batido de ${list(fruit.map(n).slice(0, 2))}`, minutes: 5, steps: [`Trocea ${list(fruit.map(n))}.`, `Tritura con ${n(milk[0] ?? dairy[0])}${[...cereal, ...nuts, ...sweet].length ? `, ${list([...cereal, ...nuts, ...sweet].map(n))}` : ''} hasta que quede fino.`, 'Sirve frío.'] });
  }
  if (eggs.length) {
    const rest = [...by('veg'), ...by('saladLeaf'), ...cheese, ...cured].map(n);
    options.push({ title: `Revuelto de huevo${rest.length ? ` con ${list(rest.slice(0, 2))}` : ''}`, minutes: 10, steps: [rest.length ? `Trocea ${list(rest)} y saltea un par de minutos.` : '', 'Añade los huevos batidos con sal y remueve a fuego suave hasta que cuajen.', bread.length ? `Sirve con ${n(bread[0])} tostado.` : '', fruit.length ? `Acompaña con ${list(fruit.map(n))}.` : ''] });
  }
  if (!options.length) {
    const all = picks.map((p) => n(p.food));
    options.push({ title: fruit.length ? `Macedonia de ${list(fruit.map(n).slice(0, 3))}` : `Bol de ${list(all.slice(0, 3))}`, minutes: 5, steps: [`Trocea ${list(all)}.`, 'Junta todo en un bol y sirve.'] });
  }
  const o = options[variant % options.length];
  return { ...o, steps: o.steps.filter(Boolean) };
}

const kcalOf = (data: Pick<AppData, 'customFoods'>, items: { foodId: string; amount: number }[]): Macros =>
  items.reduce((acc, i) => {
    const f = getFood(data, i.foodId);
    return f ? addMacros(acc, foodMacros(f, i.amount)) : acc;
  }, { ...ZERO });

/** Lo máximo razonable por ración (para no proponer 500 g de pescado y llegar a las kcal). */
function maxPortion(f: Food): number {
  const r = roleOf(f);
  if (r === 'protein') return f.category === 'conservas' ? 140 : 250;
  if (r === 'egg') return 220;
  if (r === 'cured') return 100;
  if (r === 'legume') return DRY_LEGUME.has(f.id) ? 110 : 350;
  if (r === 'carb') return STARCHY_VEG.has(f.id) ? 400 : COOKED_CARB.has(f.id) ? 300 : BREAKFAST_CEREAL.has(f.id) ? 90 : f.id === 'gnocchi' ? 280 : 130;
  if (r === 'bread' || r === 'wrap') return 120;
  if (r === 'cheese') return 120;
  if (r === 'milk') return 350;
  if (r === 'dairy') return 300;
  if (r === 'fruit') return 300;
  return 1000;
}

/** Aviso cuando las kcal se quedan lejos de las pedidas. */
export function kcalTip(data: Pick<AppData, 'customFoods'>, idea: Pick<RecipeIdea, 'items'>, target: number): string | undefined {
  const k = ideaMacros(data, idea).kcal;
  if (k < target * 0.75) return `Se queda en unas ${Math.round(k / 10) * 10} kcal. Para llegar a ${target}, acompaña con pan, arroz, patata o fruta.`;
  if (k > target * 1.3) return `Pasa de ${target} kcal (unas ${Math.round(k / 10) * 10}). Si quieres menos, reduce lo más calórico o comparte la ración.`;
  return undefined;
}

/** Ajusta las cantidades de lo que más aporta (proteína, hidratos, grasas) a las kcal buscadas. */
export function scaleToKcal(data: Pick<AppData, 'customFoods'>, items: { foodId: string; amount: number }[], target: number): { foodId: string; amount: number }[] {
  const scalable = (id: string) => {
    const f = getFood(data, id);
    if (!f) return false;
    const r = roleOf(f);
    return ['protein', 'legume', 'carb', 'bread', 'wrap', 'cheese', 'dairy', 'milk', 'cured', 'fruit', 'egg'].includes(r);
  };
  const fixedKcal = kcalOf(data, items.filter((i) => !scalable(i.foodId))).kcal;
  const varKcal = kcalOf(data, items.filter((i) => scalable(i.foodId))).kcal;
  if (varKcal <= 0) return items;
  const k = Math.min(1.7, Math.max(0.55, (target - fixedKcal) / varKcal));
  return items.map((i) => {
    if (!scalable(i.foodId)) return i;
    const f = getFood(data, i.foodId)!;
    const step = roleOf(f) === 'egg' ? 55 : i.amount * k >= 60 ? 5 : 1;
    const amount = Math.max(step, Math.round((i.amount * k) / step) * step);
    return { ...i, amount: Math.min(amount, Math.max(i.amount, maxPortion(f))) };
  });
}

/** Generador propio: monta una receta coherente con los alimentos elegidos, sin conexión. */
export function generateLocalRecipe(data: Pick<AppData, 'customFoods' | 'profile'>, input: CreatorInput): RecipeIdea {
  const foods = [...new Set(input.foodIds)].map((id) => getFood(data, id)).filter((f): f is Food => !!f);
  const picks: Chosen[] = foods.map((food) => ({ food, role: roleOf(food) }));
  const skipped: string[] = [];
  const savory = input.slot === 'comida' || input.slot === 'cena';

  // Lo que no tiene sentido en este momento del día
  const usable = picks.filter((p) => {
    const bad = NOT_A_DISH.has(p.food.id) || (savory && (p.role === 'sweet' || (p.role === 'fruit' && !['limon', 'lima', 'aguacate'].includes(p.food.id)) || (p.role === 'carb' && BREAKFAST_CEREAL.has(p.food.id)) || p.role === 'milk' || (p.role === 'dairy' && !/^yogur|nata/.test(p.food.id))));
    if (bad) skipped.push(p.food.name);
    return !bad;
  });

  const items = new Map<string, number>();
  const put = (f: Food, amount: number) => items.set(f.id, (items.get(f.id) ?? 0) + amount);
  let title: string;
  let steps: string[];
  let minutes: number;
  let description: string;

  if (!savory && !usable.some((p) => ['dairy', 'milk', 'bread', 'wrap', 'carb', 'fruit', 'egg', 'cheese', 'cured', 'nuts'].includes(p.role))) {
    throw new CreatorError(`Con ${foods.length === 1 ? 'este alimento' : 'estos alimentos'} no sale ${input.slot === 'desayuno' ? 'un desayuno' : 'una merienda'}. Añade algo como yogur, leche, pan, avena, fruta o huevo.`);
  }
  if (!savory) {
    const b = breakfastIdea(usable, input.variant);
    title = b.title;
    steps = b.steps;
    minutes = b.minutes;
    const eggs = usable.filter((p) => p.role === 'egg').length;
    for (const p of usable) put(p.food, p.role === 'egg' && eggs ? 110 : p.role === 'fruit' ? (input.slot === 'merienda' ? 120 : 130) : p.role === 'milk' ? 200 : basePortion(p.food, p.role, input.slot) * (p.role === 'nuts' ? 0.75 : 1));
    description = `${input.slot === 'desayuno' ? 'Desayuno' : 'Merienda'} sencillo con lo que has elegido.`;
  } else {
    const by = (...r: Role[]) => usable.filter((p) => r.includes(p.role)).map((p) => p.food);
    const mains = by('protein', 'legume', 'egg');
    const carbs = by('carb');
    const sauces = by('sauce');
    const ctx: Ctx = {
      mains,
      main: mains[0],
      carb: carbs[0],
      vegs: by('veg'),
      leaves: by('saladLeaf'),
      aromatics: by('aromatic'),
      cured: by('cured'),
      sauces,
      sides: [...by('bread', 'wrap'), ...carbs.slice(1)],
      toppings: by('cheese', 'nuts', 'herb', 'spice', 'fat', 'dairy', 'fruit', 'other').filter((f) => f.id !== 'aceite'),
      slot: input.slot,
    };
    // La cebolla o el puerro solos hacen de verdura
    if (!ctx.mains.length && !ctx.vegs.length && !ctx.leaves.length && !ctx.carb) {
      ctx.vegs = ctx.aromatics.filter((f) => f.id !== 'ajo' && f.id !== 'jengibre');
      ctx.aromatics = ctx.aromatics.filter((f) => !ctx.vegs.includes(f));
    }
    if (!ctx.mains.length && !ctx.cured.length && !ctx.vegs.length && !ctx.leaves.length && !ctx.carb) {
      throw new CreatorError(`Con ${foods.length === 1 ? 'este alimento' : 'estos alimentos'} no sale ${input.slot === 'cena' ? 'una cena' : 'una comida'}. Añade algo principal: una proteína (pollo, pescado, huevo, legumbres…), un cereal (arroz, pasta, patata…) o una verdura.`);
    }
    // Sin proteína: el embutido hace de principal; sin nada de eso, la primera verdura
    if (!ctx.mains.length && ctx.cured.length) { ctx.mains = [ctx.cured[0]]; ctx.main = ctx.cured[0]; ctx.cured = ctx.cured.slice(1); }
    if (!ctx.main) {
      const first = ctx.vegs[0] ?? ctx.leaves[0] ?? ctx.carb;
      ctx.main = first;
      if (first === ctx.vegs[0]) ctx.vegs = ctx.vegs.slice(1);
      else if (first === ctx.leaves[0]) ctx.leaves = ctx.leaves.slice(1);
      else if (first === ctx.carb) ctx.carb = undefined;
    }
    const options = methodsFor(ctx);
    const key = options[input.variant % options.length];
    // Ajo solo si se cocina y el usuario permite básicos
    if (input.basics && !ctx.aromatics.length && key !== 'ensalada' && key !== 'wrap' && key !== 'pizza' && key !== 'bol') {
      const ajo = getFood(data, 'ajo');
      if (ajo && !foods.some((x) => x.id === 'ajo')) ctx.aromatics.push(ajo);
    }
    const m = METHODS[key];
    title = m.title(ctx);
    steps = m.steps(ctx).filter(Boolean);
    minutes = m.minutes + (ctx.mains.some((f) => DRY_LEGUME.has(f.id)) ? 60 : 0) + (ctx.carb && /integral/.test(ctx.carb.id) ? 10 : 0);
    const light = !ctx.mains.length;
    description = `${key === 'ensalada' ? 'Ensalada' : key === 'crema' ? 'Crema de verduras' : 'Plato'} para ${input.slot === 'cena' ? 'la cena' : 'la comida'} con tus alimentos.${light ? ' Para que sea completo, añade una proteína (huevo, pescado, carne, legumbres o tofu).' : ''}`;

    // Cantidades: proteínas repartidas, verduras hasta ~250 g en total
    const mainList = ctx.mains.length ? ctx.mains : [];
    for (const f of mainList) put(f, basePortion(f, roleOf(f), input.slot) / Math.max(1, mainList.length * 0.75));
    if (!mainList.length && ctx.main) put(ctx.main, roleOf(ctx.main) === 'carb' ? basePortion(ctx.main, 'carb', input.slot) : 200);
    if (ctx.carb) put(ctx.carb, basePortion(ctx.carb, 'carb', input.slot));
    const vegs = ctx.vegs.length;
    for (const f of ctx.vegs) put(f, Math.min(150, Math.max(60, Math.round(220 / Math.max(1, vegs) / 10) * 10)));
    for (const f of ctx.leaves) put(f, basePortion(f, 'saladLeaf', input.slot));
    for (const f of ctx.aromatics) put(f, basePortion(f, 'aromatic', input.slot) * (key === 'crema' || key === 'guiso' ? 1 : 0.7));
    for (const f of [...ctx.cured, ...ctx.sauces, ...ctx.sides, ...ctx.toppings]) if (!items.has(f.id)) put(f, basePortion(f, roleOf(f), input.slot));
  }

  // Aceite: se da por hecho (como en la despensa)
  const oil = getFood(data, 'aceite');
  const raw = steps.join(' ').toLowerCase();
  if (oil && (input.basics || foods.some((f) => f.id === 'aceite')) && /aceite|sart[eé]n|plancha|saltea|rehoga|póchalo|aliña/.test(raw)) items.set('aceite', Math.max(items.get('aceite') ?? 0, savory ? 10 : 5));

  let list2 = [...items].map(([foodId, amount]) => ({ foodId, amount: Math.round(amount) }));
  const target = input.kcal ?? suggestedKcal(data, input.slot);
  list2 = scaleToKcal(data, list2, target);

  return { title: cap(title).slice(0, 80), description, minutes, items: list2, steps: steps.map((s) => s.trim()).filter(Boolean), source: 'local', skipped, tip: kcalTip(data, { items: list2 }, target) };
}

/** Comprueba y limpia una receta que llega de la IA: solo alimentos permitidos y cantidades razonables. */
export function sanitizeIdea(data: Pick<AppData, 'customFoods'>, raw: unknown, allowed: Set<string>): RecipeIdea | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 80) : '';
  const rawItems = Array.isArray(r.ingredients) ? r.ingredients : Array.isArray(r.items) ? r.items : [];
  const items: { foodId: string; amount: number }[] = [];
  for (const it of rawItems) {
    const o = it as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id : typeof o.foodId === 'string' ? o.foodId : '';
    const amount = typeof o.amount === 'number' ? o.amount : typeof o.grams === 'number' ? o.grams : NaN;
    if (!allowed.has(id) || !getFood(data, id) || !(amount > 0) || amount > 1000) continue;
    const prev = items.find((x) => x.foodId === id);
    if (prev) prev.amount += Math.round(amount);
    else items.push({ foodId: id, amount: Math.round(amount) });
  }
  const steps = (Array.isArray(r.steps) ? r.steps : []).filter((s): s is string => typeof s === 'string' && !!s.trim()).map((s) => s.trim().replace(/^\d+[.)]\s*/, '').slice(0, 400)).slice(0, 12);
  if (title.length < 3 || !items.length || !steps.length) return null;
  const minutes = typeof r.minutes === 'number' && r.minutes > 0 && r.minutes <= 600 ? Math.round(r.minutes) : 25;
  const description = typeof r.description === 'string' ? r.description.trim().slice(0, 200) : '';
  return { title, description, minutes, items, steps, source: 'ia', skipped: [] };
}

export function ideaMacros(data: Pick<AppData, 'customFoods'>, idea: Pick<RecipeIdea, 'items'>): Macros {
  return kcalOf(data, idea.items);
}

/**
 * Crea la receta: primero con la IA (si el servidor la tiene activa) y, si no hay IA, falla o
 * devuelve algo inválido, con el generador propio. Nunca deja al usuario sin receta.
 */
export async function createRecipe(
  data: Pick<AppData, 'customFoods' | 'profile'>,
  input: CreatorInput & { notes: string; avoid: string[] },
  ai: { recipe?: (req: import('./ai/types').RecipeRequest, signal?: AbortSignal) => Promise<unknown>; mode: 'demo' | 'ia' } | null,
  signal?: AbortSignal,
): Promise<RecipeIdea & { fallback?: string }> {
  const kcal = input.kcal ?? suggestedKcal(data, input.slot);
  if (ai && ai.mode === 'ia' && ai.recipe) {
    const toReq = (ids: readonly string[]) => ids.map((id) => getFood(data, id)).filter((f): f is Food => !!f).map((f) => ({ id: f.id, name: f.name, unit: f.unit }));
    const foods = toReq([...new Set(input.foodIds)]);
    const basics = input.basics ? toReq(BASIC_IDS.filter((id) => !input.foodIds.includes(id))) : [];
    try {
      const raw = await ai.recipe({ foods, basics, slot: input.slot, kcal, notes: input.notes, avoid: input.avoid }, signal);
      const idea = sanitizeIdea(data, raw, new Set([...foods, ...basics].map((f) => f.id)));
      if (idea) {
        // La IA propone cantidades; la app las acerca a las kcal pedidas si se ha desviado mucho
        const now = ideaMacros(data, idea).kcal;
        if (now > 0 && Math.abs(now - kcal) / kcal > 0.25) idea.items = scaleToKcal(data, idea.items, kcal);
        const used = new Set(idea.items.map((i) => i.foodId));
        idea.skipped = foods.filter((f) => !used.has(f.id)).map((f) => f.name);
        idea.tip = kcalTip(data, idea, kcal);
        return idea;
      }
      return { ...generateLocalRecipe(data, { ...input, kcal }), fallback: 'La IA no ha devuelto una receta válida; la ha preparado Brote.' };
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
      return { ...generateLocalRecipe(data, { ...input, kcal }), fallback: 'La IA no está disponible ahora mismo; la ha preparado Brote.' };
    }
  }
  return generateLocalRecipe(data, { ...input, kcal });
}
