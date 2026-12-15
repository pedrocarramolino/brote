import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Apple, ChefHat, ChevronRight, Clock, Coffee, Cookie, Heart, History, IceCreamCone, LayoutGrid, Moon, Plus, Refrigerator, Sandwich, Search, Shuffle, SlidersHorizontal, Soup, Sparkles, X, type LucideIcon } from 'lucide-react';
import type { Cuisine, Difficulty, MainIngredient, Recipe, RecipeCategory } from '../types';
import { KitchenMiniTabs, KitchenTabs } from '../components/layout/KitchenTabs';
import { PageHeader } from '../components/layout/AppShell';
import { Button, Card, Chip, EmptyState, IconButton, Segmented, Toggle, cx } from '../components/ui/primitives';
import { Sheet } from '../components/ui/Sheet';
import { useData } from '../store/AppStore';
import { n0, normalize } from '../lib/format';
import { navigate } from '../lib/router';
import { allRecipes } from '../services/catalog';
import { COLLECTIONS, recipeHistory } from '../services/library';
import { recipeFit } from '../services/nutrition';
import {
  CATEGORY_META, CATEGORY_ORDER, CUISINE_LABEL, CUISINE_ORDER, DIET_LABEL, DIFFICULTY_LABEL, MAIN_LABEL, dietLabels, recipeMacros, recipeMatches, recipeTitle, type DietLabel,
} from '../services/recipeMeta';
import { RecipeCover } from '../features/meals/RecipeBits';
import { RecipeSheet } from '../features/meals/RecipeSheet';
import { AddToPlanSheet } from '../features/meals/AddToPlanSheet';
import { SurpriseSheet } from '../features/meals/SurpriseSheet';
import { DishEditor } from '../features/dishes/DishEditor';
import { LogFoodSheet } from '../features/log/LogFoodSheet';
import { CookableSheet } from '../features/pantry/PantrySheets';
import { userDishes } from '../services/dishes';
import { navigate as go } from '../lib/router';
import { todayISO } from '../lib/dates';
import { slotsOrdered, SLOT_META } from '../services/catalog';
import { kindOf, nextSlot, recommend } from '../services/recommend';
import { MEAL_KIND_LABEL } from '../data/recipeLibrary/mealKind';
import { RecommendedRail } from '../features/meals/RecommendedRail';
import { RecipeCreatorSheet } from '../features/creator/RecipeCreatorSheet';

type TimeF = 'all' | '10' | '20' | '30' | '45';
type KcalF = 'all' | 'lt250' | '250-450' | '450-650' | 'gt650';
type ProtF = 'all' | '15' | '25' | '35';
type Sort = 'recomendadas' | 'tiempo' | 'kcal' | 'proteina' | 'nombre';

interface Filters {
  time: TimeF;
  kcal: KcalF;
  protein: ProtF;
  mains: MainIngredient[];
  difficulty: Difficulty[];
  diets: DietLabel[];
  cuisines: Cuisine[];
  compatible: boolean;
  favorites: boolean;
  recent: boolean;
  /** solo «Mis platos» */
  mine: boolean;
  /** colección activa (ver todas) */
  collection: string | null;
  /** bajas en calorías: ≤ 450 kcal las comidas y cenas, ≤ 200 el resto */
  light: boolean;
}

const EMPTY: Filters = { time: 'all', kcal: 'all', protein: 'all', mains: [], difficulty: [], diets: [], cuisines: [], compatible: false, favorites: false, recent: false, mine: false, collection: null, light: false };

const MAIN_GROUPS: MainIngredient[] = ['pollo', 'pavo', 'ternera', 'cerdo', 'pescado_blanco', 'pescado_azul', 'atun', 'marisco', 'huevo', 'lacteo', 'legumbre', 'proteina_vegetal', 'cereal', 'verdura', 'fruta'];

/** Momentos del día que se eligen arriba (uno a la vez). Comidas y cenas se separan por su clasificación. */
const MOMENTS: { key: 'todas' | 'comida' | 'cena' | RecipeCategory; label: string; icon: LucideIcon }[] = [
  { key: 'todas', label: 'Todas', icon: LayoutGrid },
  { key: 'desayuno', label: 'Desayunos', icon: Coffee },
  { key: 'comida', label: 'Comidas', icon: Soup },
  { key: 'cena', label: 'Cenas', icon: Moon },
  { key: 'mediamanana', label: 'Media mañana', icon: Apple },
  { key: 'merienda', label: 'Meriendas', icon: Sandwich },
  { key: 'postre', label: 'Postres', icon: IceCreamCone },
  { key: 'snack', label: 'Picoteo', icon: Cookie },
];

/** Colecciones que se muestran desplegadas al explorar; el resto aparece como atajo. */
const FEATURED = ['rapidas', 'cuchara', 'cenas-faciles', 'mediterranea'];

const KCAL_RANGE: Record<Exclude<KcalF, 'all'>, [number, number]> = { lt250: [0, 250], '250-450': [250, 450], '450-650': [450, 650], gt650: [650, 99999] };

function countActive(f: Filters) {
  return (
    Number(f.time !== 'all') + Number(f.kcal !== 'all') + Number(f.protein !== 'all') + f.mains.length + f.difficulty.length + f.diets.length + f.cuisines.length +
    Number(f.compatible) + Number(f.favorites) + Number(f.recent) + Number(f.mine) + Number(!!f.collection) + Number(f.light)
  );
}

export function RecipesPage({ params }: { params?: URLSearchParams }) {
  const data = useData();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<RecipeCategory | null>(null);
  /** comidas o cenas según su clasificación (mealKind): lo contundente a mediodía, lo ligero por la noche */
  const [moment, setMoment] = useState<'comida' | 'cena' | null>(null);
  // «?mios=1» abre directamente Mis platos
  const [filters, setFilters] = useState<Filters>(() => (params?.get('mios') ? { ...EMPTY, mine: true } : EMPTY));
  /** cuántas tarjetas se muestran (se amplía de 30 en 30) */
  const [shown, setShown] = useState(30);
  const [sheet, setSheet] = useState(false);
  // «?despensa=1» (botón de la nevera en Hoy y «Mi despensa» en Perfil) abre directamente la despensa
  const [cookOpen, setCookOpen] = useState(() => params?.get('despensa') === '1');
  const [sort, setSort] = useState<Sort>('recomendadas');
  const [open, setOpen] = useState<Recipe | null>(null);
  const [adding, setAdding] = useState<{ recipe: Recipe; source: 'manual' | 'sorpresa' } | null>(null);
  const [surpriseOpen, setSurpriseOpen] = useState(false);
  const [editor, setEditor] = useState<{ recipe: Recipe | null; name?: string; template?: Recipe } | null>(params?.get('nuevo') ? { recipe: null } : null);
  const [logDish, setLogDish] = useState<Recipe | null>(null);
  const [creator, setCreator] = useState<{ foods?: string[] } | null>(() => (params?.get('crear') ? {} : null));
  const mine = useMemo(() => userDishes(data), [data]);
  const openRecipe = open ? (open.custom ? mine.find((r) => r.id === open.id) ?? null : open) : null;

  const library = useMemo(() => allRecipes(data).filter((r) => !r.custom), [data]);

  const counts = useMemo(() => {
    const c: Partial<Record<RecipeCategory, number>> = {};
    library.forEach((r) => (c[r.category] = (c[r.category] ?? 0) + 1));
    return c;
  }, [library]);

  const momentCounts = useMemo(() => {
    const c = { comida: 0, cena: 0 };
    for (const r of library) {
      if (r.category !== 'comida' && r.category !== 'cena') continue;
      if (r.slots.includes('comida')) c.comida++;
      if (r.slots.includes('cena')) c.cena++;
    }
    return c;
  }, [library]);

  const history = useMemo(() => recipeHistory(data), [data]);
  const collectionIds = useMemo(() => {
    const c = COLLECTIONS.find((x) => x.id === filters.collection);
    return c ? c.pick(data, library).map((r) => r.id) : null;
  }, [filters.collection, data, library]);

  const list = useMemo(() => {
    const nq = normalize(q.trim());
    const favs = new Set(data.favorites.recipes);
    const recentOrder = new Map(history.map((h, i) => [h.recipe.id, i]));
    const inCollection = collectionIds ? new Map(collectionIds.map((id, i) => [id, i])) : null;
    const res = (filters.mine ? mine : [...mine, ...library]).filter((r) => {
      if (cat && r.category !== cat) return false;
      if (moment && ((r.category !== 'comida' && r.category !== 'cena') || !r.slots.includes(moment))) return false;
      if (filters.favorites && !favs.has(r.id)) return false;
      if (filters.recent && !recentOrder.has(r.id)) return false;
      if (inCollection && !inCollection.has(r.id)) return false;
      if (filters.cuisines.length && (!r.cuisine || !filters.cuisines.includes(r.cuisine))) return false;
      if (filters.time !== 'all' && r.minutes > Number(filters.time)) return false;
      if (filters.mains.length && !filters.mains.includes(r.main)) return false;
      if (filters.difficulty.length && !filters.difficulty.includes(r.difficulty)) return false;
      const m = recipeMacros(data, r);
      if (filters.kcal !== 'all') {
        const [lo, hi] = KCAL_RANGE[filters.kcal];
        if (m.kcal < lo || m.kcal >= hi) return false;
      }
      if (filters.protein !== 'all' && m.protein < Number(filters.protein)) return false;
      if (filters.light && m.kcal > (r.category === 'comida' || r.category === 'cena' ? 450 : 200)) return false;
      if (filters.diets.length) {
        const d = dietLabels(data, r);
        const has = (x: DietLabel) => d.includes(x) || (x === 'vegetariana' && d.includes('vegana')) || (x === 'pescetariana' && (d.includes('vegana') || d.includes('vegetariana')));
        if (!filters.diets.every(has)) return false;
      }
      if (filters.compatible && !recipeFit(data, r, data.profile).ok) return false;
      if (nq && !recipeMatches(data, r, nq, normalize)) return false;
      return true;
    });
    const by: Record<Sort, (a: Recipe, b: Recipe) => number> = {
      recomendadas: (a, b) =>
        (filters.recent ? (recentOrder.get(a.id) ?? 0) - (recentOrder.get(b.id) ?? 0) : 0) ||
        (inCollection ? (inCollection.get(a.id) ?? 0) - (inCollection.get(b.id) ?? 0) : 0) ||
        Number(!!b.custom) - Number(!!a.custom) ||
        Number(favs.has(b.id)) - Number(favs.has(a.id)) ||
        CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
      tiempo: (a, b) => a.minutes - b.minutes,
      kcal: (a, b) => recipeMacros(data, a).kcal - recipeMacros(data, b).kcal,
      proteina: (a, b) => recipeMacros(data, b).protein - recipeMacros(data, a).protein,
      nombre: (a, b) => recipeTitle(a).localeCompare(recipeTitle(b), 'es'),
    };
    return res.sort(by[sort]);
  }, [library, mine, q, cat, moment, filters, sort, data, history, collectionIds]);
  const browsing = !q.trim() && !cat && !moment && countActive(filters) === 0;
  useEffect(() => setShown(30), [q, cat, moment, filters, sort]);
  const nowSlot = useMemo(() => nextSlot(data, todayISO()), [data]);
  // la recomendada para ahora «gotea» de la barra compacta al bajar
  const topRec = useMemo(() => recommend(data, todayISO(), nowSlot, 1)[0], [data, nowSlot]);
  const canCreateFromQuery = q.trim().length >= 2 && !filters.mine;

  const active = countActive(filters);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const toggleIn = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <>
      <PageHeader
        kicker="Recetas y platos"
        title="Cocina"
        compact={<KitchenMiniTabs active="recetas" />}
        drip={topRec ? { label: recipeTitle(topRec.recipe), meta: `${n0(topRec.macros.kcal)} kcal`, color: 'rgb(var(--accent))', onClick: () => setOpen(topRec.recipe) } : null}
        subtitle={`${library.length} recetas${mine.length ? ` · ${mine.length} ${mine.length === 1 ? 'plato tuyo' : 'platos tuyos'}` : ''}`}
        actions={
          <>
            <IconButton label="Sorpréndeme" variant="secondary" onClick={() => setSurpriseOpen(true)} data-open-surprise>
              <Shuffle size={19} />
            </IconButton>
            <IconButton label="Crear mi plato" variant="primary" onClick={() => setEditor({ recipe: null })} data-create-dish>
              <Plus size={22} />
            </IconButton>
          </>
        }
      />
      <KitchenTabs active="recetas" />

      <button
        type="button"
        onClick={() => setCreator({})}
        className="press btn-gradient mb-3 flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left"
        data-open-creator
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20"><Sparkles size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold leading-tight">Crear receta con mis alimentos</span>
          <span className="block text-[13px] opacity-85">Elige lo que tienes y te propongo un plato</span>
        </span>
        <ChevronRight size={20} className="shrink-0 opacity-80" />
      </button>

      <div className="mb-3 flex gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[12px] bg-surface px-3 ring-1 ring-line/70 focus-within:ring-2 focus-within:ring-accent">
          <Search size={18} className="shrink-0 text-ink3" aria-hidden="true" />
          <span className="sr-only">Buscar por nombre o ingrediente</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Busca «pollo», «tortilla», «lentejas»…"
            className="h-full w-full min-w-0 bg-transparent text-[16px] placeholder:text-ink3 focus:outline-none"
            data-recipe-search
          />
        </label>
        <Button variant={active ? 'tinted' : 'secondary'} icon={<SlidersHorizontal size={18} />} onClick={() => setSheet(true)} data-open-filters>
          <span className="hidden xs:inline">Filtros</span>
          {active > 0 && <span className="tabular ml-0.5">({active})</span>}
        </Button>
      </div>

      {/* Qué buscar: el momento del día (uno) */}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" data-no-swipe data-moments>
        {MOMENTS.map(({ key, label, icon: Icon }) => {
          const selected = key === 'todas' ? !cat && !moment : key === 'comida' || key === 'cena' ? moment === key : cat === key;
          const n = key === 'todas' ? library.length : key === 'comida' || key === 'cena' ? momentCounts[key] : counts[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (key === 'todas') { setCat(null); setMoment(null); }
                else if (key === 'comida' || key === 'cena') { setCat(null); setMoment(moment === key ? null : key); }
                else { setMoment(null); setCat(cat === key ? null : key); }
              }}
              className={cx(
                'press flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-[18px] px-1 py-2.5 text-center ring-1 transition-colors',
                selected ? 'bg-accent text-accentInk ring-accent' : 'bg-surface text-ink ring-line/70 hover:bg-surface2',
              )}
              data-moment={key}
            >
              <Icon size={22} strokeWidth={1.8} />
              <span className="text-[13px] font-semibold leading-tight">{label}</span>
              <span className={cx('tabular text-[11px]', selected ? 'opacity-80' : 'text-ink3')}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* Atajos que se combinan */}
      <div className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" data-no-swipe data-quick-filters>
        <Chip selected={filters.favorites} onClick={() => set('favorites', !filters.favorites)}>
          <Heart size={14} className="mr-0.5" /> Favoritas
        </Chip>
        <Chip selected={filters.time === '20'} onClick={() => set('time', filters.time === '20' ? 'all' : '20')}>
          <Clock size={14} className="mr-0.5" /> Rápidas
        </Chip>
        <Chip selected={filters.protein === '25'} onClick={() => set('protein', filters.protein === '25' ? 'all' : '25')}>Altas en proteína</Chip>
        <Chip selected={filters.light} onClick={() => set('light', !filters.light)}>Ligeras</Chip>
        <Chip selected={filters.mine} onClick={() => set('mine', !filters.mine)}>
          <ChefHat size={14} className="mr-0.5" /> Mis platos <span className={cx('tabular ml-1', filters.mine ? 'opacity-70' : 'text-ink3')} data-my-dishes-count>{mine.length}</span>
        </Chip>
        <Chip selected={filters.recent} onClick={() => set('recent', !filters.recent)}>
          <History size={14} className="mr-0.5" /> Recientes
        </Chip>
        <Chip selected={false} onClick={() => setCookOpen(true)}>
          <Refrigerator size={14} className="mr-0.5" /> ¿Qué puedo cocinar?
        </Chip>
      </div>

      {browsing && (
        <div className="mb-8">
          <RecommendedRail date={todayISO()} slot={nowSlot} onOpen={(r) => setOpen(r)} title={`Para ti ahora · ${SLOT_META[nowSlot].label.toLowerCase()}`} />
        </div>
      )}

      {browsing && (
        <section className="mb-8" aria-labelledby="mis-platos" data-my-dishes-section>
          <RailHeader id="mis-platos" title="Mis platos" subtitle={mine.length ? 'Tus recetas, con sus calorías calculadas' : 'Crea tus recetas con sus ingredientes y cantidades'} action={mine.length > 0 ? { label: `Ver ${mine.length}`, onClick: () => set('mine', true) } : undefined} />
          <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" data-no-swipe>
            <li className="w-[150px] shrink-0">
              <button type="button" onClick={() => setEditor({ recipe: null })} className="press flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[18px] border-2 border-dashed border-ink/25 bg-ink/[0.06] text-ink">
                <Plus size={24} />
                <span className="text-[14px] font-semibold">Crear mi plato</span>
              </button>
            </li>
            {mine.slice(0, 10).map((r) => (
              <li key={r.id} className="w-[150px] shrink-0">
                <RailCard recipe={r} meta={`${n0(recipeMacros(data, r).kcal)} kcal/ración`} onOpen={() => setOpen(r)} dataAttr={{ 'data-my-dish': r.id }} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {browsing && (
        <div className="mb-6 space-y-8" data-collections>
          {COLLECTIONS.filter((c) => FEATURED.includes(c.id)).map((c) => {
            const items = c.pick(data, library);
            if (items.length < 3) return null;
            return (
              <section key={c.id} aria-labelledby={`col-${c.id}`}>
                <RailHeader id={`col-${c.id}`} title={c.title} subtitle={c.subtitle} action={{ label: `Ver ${items.length}`, onClick: () => set('collection', c.id), data: c.id }} />
                <ul className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" data-no-swipe>
                  {items.slice(0, 8).map((r) => (
                    <li key={r.id} className="w-[150px] shrink-0">
                      <RailCard recipe={r} meta={`${n0(recipeMacros(data, r).kcal)} kcal · ${r.minutes} min`} onOpen={() => setOpen(r)} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {/* el resto de colecciones, como atajos */}
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" data-no-swipe>
            {COLLECTIONS.filter((c) => !FEATURED.includes(c.id)).map((c) => (
              <button key={c.id} type="button" onClick={() => set('collection', c.id)} className="press inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-accentSoft px-4 text-[14px] font-semibold text-accent-deep" data-collection={c.id}>
                {c.title} <ChevronRight size={15} />
              </button>
            ))}
          </div>
          <h2 className="pt-2 text-[22px] font-bold tracking-[-0.02em]">Todas las recetas</h2>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between gap-2 text-[14px] text-ink2">
        <span className="tabular" data-result-count>{list.length} {list.length === 1 ? 'receta' : 'recetas'}</span>
        <label className="flex items-center gap-1.5">
          <span>Ordenar</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 rounded-[10px] bg-surface2 px-2 text-[16px] text-ink">
            <option value="recomendadas">Recomendadas</option>
            <option value="tiempo">Menos tiempo</option>
            <option value="kcal">Menos calorías</option>
            <option value="proteina">Más proteína</option>
            <option value="nombre">Nombre</option>
          </select>
        </label>
      </div>

      {active > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {filters.collection && <ActiveChip onClear={() => set('collection', null)}>{COLLECTIONS.find((c) => c.id === filters.collection)?.title}</ActiveChip>}
          {filters.mine && <ActiveChip onClear={() => set('mine', false)}>Mis platos</ActiveChip>}
          {filters.favorites && <ActiveChip onClear={() => set('favorites', false)}>Favoritas</ActiveChip>}
          {filters.recent && <ActiveChip onClear={() => set('recent', false)}>Recientes</ActiveChip>}
          {filters.cuisines.map((c) => <ActiveChip key={c} onClear={() => set('cuisines', filters.cuisines.filter((x) => x !== c))}>Cocina {CUISINE_LABEL[c].toLowerCase()}</ActiveChip>)}
          {filters.compatible && <ActiveChip onClear={() => set('compatible', false)}>Compatibles con mi perfil</ActiveChip>}
          {filters.time !== 'all' && <ActiveChip onClear={() => set('time', 'all')}>≤ {filters.time} min</ActiveChip>}
          {filters.kcal !== 'all' && <ActiveChip onClear={() => set('kcal', 'all')}>{kcalLabel(filters.kcal)}</ActiveChip>}
          {filters.protein !== 'all' && <ActiveChip onClear={() => set('protein', 'all')}>≥ {filters.protein} g proteína</ActiveChip>}
          {filters.mains.map((m) => <ActiveChip key={m} onClear={() => set('mains', filters.mains.filter((x) => x !== m))}>{MAIN_LABEL[m]}</ActiveChip>)}
          {filters.difficulty.map((d) => <ActiveChip key={d} onClear={() => set('difficulty', filters.difficulty.filter((x) => x !== d))}>{DIFFICULTY_LABEL[d]}</ActiveChip>)}
          {filters.diets.map((d) => <ActiveChip key={d} onClear={() => set('diets', filters.diets.filter((x) => x !== d))}>{DIET_LABEL[d]}</ActiveChip>)}
          <button type="button" className="px-2 text-[14px] font-semibold text-accent" onClick={() => setFilters(EMPTY)}>Limpiar</button>
        </div>
      )}

      {list.length === 0 && canCreateFromQuery ? (
        <div data-no-results>
          <p className="mb-2 px-1 text-[14px] text-ink2">Ninguna receta coincide con «{q.trim()}».</p>
          <CreateFromQuery query={q.trim()} onCreate={() => setEditor({ recipe: null, name: q.trim() })} />
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState icon={filters.favorites ? <Heart size={24} /> : <Search size={24} />} title="Sin resultados">
            {filters.mine && !mine.length
              ? 'Todavía no has creado ningún plato. Pulsa «Crear mi plato» y añade sus ingredientes.'
              : filters.favorites && !data.favorites.recipes.length
              ? 'Abre una receta y pulsa el corazón para guardarla.'
              : filters.recent && !history.length
                ? 'Aquí aparecerán las recetas de tu menú a medida que pasen los días.'
                : 'Prueba con otra búsqueda o quita algún filtro.'}
          </EmptyState>
        </Card>
      ) : (
        <>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-recipe-list>
            {list.slice(0, shown).map((r) => (
              <li key={r.id} className="min-w-0">
                <RecipeRow recipe={r} onOpen={() => setOpen(r)} />
              </li>
            ))}
          </ul>
          {list.length > shown && (
            <LoadMore onMore={() => setShown((n) => n + 30)} remaining={list.length - shown} />
          )}
        </>
      )}
      {list.length > 0 && canCreateFromQuery && (
        <div className="mt-3">
          <CreateFromQuery query={q.trim()} onCreate={() => setEditor({ recipe: null, name: q.trim() })} />
        </div>
      )}

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Filtros"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setFilters(EMPTY)}>Limpiar</Button>
            <Button className="flex-1" onClick={() => setSheet(false)}>Ver {list.length} recetas</Button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <Toggle checked={filters.compatible} onChange={(v) => set('compatible', v)} label="Compatibles con mi perfil" description="Respeta tu alimentación, alergias y lo que no te gusta" />
            <Toggle checked={filters.favorites} onChange={(v) => set('favorites', v)} label="Solo favoritas" />
          </div>
          <Group label="Tiempo de preparación">
            <Segmented label="Tiempo" value={filters.time} onChange={(v) => set('time', v)} options={[{ value: 'all', label: 'Todo' }, { value: '10', label: '≤10' }, { value: '20', label: '≤20' }, { value: '30', label: '≤30' }, { value: '45', label: '≤45' }]} />
          </Group>
          <Group label="Calorías por ración">
            <div className="flex flex-wrap gap-2">
              {(['all', 'lt250', '250-450', '450-650', 'gt650'] as KcalF[]).map((k) => (
                <Chip key={k} selected={filters.kcal === k} onClick={() => set('kcal', k)}>{k === 'all' ? 'Cualquiera' : kcalLabel(k)}</Chip>
              ))}
            </div>
          </Group>
          <Group label="Proteína por ración">
            <Segmented label="Proteína" value={filters.protein} onChange={(v) => set('protein', v)} options={[{ value: 'all', label: 'Todo' }, { value: '15', label: '≥15 g' }, { value: '25', label: '≥25 g' }, { value: '35', label: '≥35 g' }]} />
          </Group>
          <Group label="Cocina">
            <div className="flex flex-wrap gap-2">
              {CUISINE_ORDER.map((c) => <Chip key={c} selected={filters.cuisines.includes(c)} onClick={() => set('cuisines', toggleIn(filters.cuisines, c))}>{CUISINE_LABEL[c]}</Chip>)}
            </div>
          </Group>
          <Group label="Ingrediente principal">
            <div className="flex flex-wrap gap-2">
              {MAIN_GROUPS.map((m) => <Chip key={m} selected={filters.mains.includes(m)} onClick={() => set('mains', toggleIn(filters.mains, m))}>{MAIN_LABEL[m]}</Chip>)}
            </div>
          </Group>
          <Group label="Tipo de alimentación">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DIET_LABEL) as DietLabel[]).map((d) => <Chip key={d} selected={filters.diets.includes(d)} onClick={() => set('diets', toggleIn(filters.diets, d))}>{DIET_LABEL[d]}</Chip>)}
            </div>
          </Group>
          <Group label="Dificultad">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => <Chip key={d} selected={filters.difficulty.includes(d)} onClick={() => set('difficulty', toggleIn(filters.difficulty, d))}>{DIFFICULTY_LABEL[d]}</Chip>)}
            </div>
          </Group>
        </div>
      </Sheet>

      <RecipeSheet
        recipe={openRecipe ?? undefined}
        open={!!openRecipe}
        onClose={() => setOpen(null)}
        onAddToPlan={openRecipe ? () => { setAdding({ recipe: openRecipe, source: 'manual' }); setOpen(null); } : undefined}
        onEditDish={(r) => { setOpen(null); setEditor({ recipe: r }); }}
        onCustomize={(r) => { setOpen(null); setEditor({ recipe: null, template: r }); }}
        onLogDish={openRecipe ? (r) => { setOpen(null); setLogDish(r); } : undefined}
      />
      <DishEditor
        open={!!editor}
        recipe={editor?.recipe}
        initialName={editor?.name}
        template={editor?.template}
        onClose={() => { setEditor(null); if (params?.get('nuevo')) go('recetas'); }}
        onSaved={() => set('mine', true)}
      />
      <LogFoodSheet
        open={!!logDish}
        onClose={() => setLogDish(null)}
        date={todayISO()}
        slot={defaultSlotFor(data.profile.mealSlots, logDish)}
        initialDish={logDish}
      />
      <SurpriseSheet
        open={surpriseOpen}
        onClose={() => setSurpriseOpen(false)}
        onOpen={(r) => { setSurpriseOpen(false); setOpen(r); }}
        onAdd={(r) => { setSurpriseOpen(false); setAdding({ recipe: r, source: 'sorpresa' }); }}
      />
      <CookableSheet open={cookOpen} onClose={() => { setCookOpen(false); if (params?.get('despensa')) navigate('recetas'); }} onOpenRecipe={(r) => { setCookOpen(false); setOpen(r); }} onCreate={(foods) => { setCookOpen(false); setCreator({ foods }); }} />
      <RecipeCreatorSheet
        open={!!creator}
        initialFoods={creator?.foods}
        onClose={() => { setCreator(null); if (params?.get('crear')) go('recetas'); }}
        onSaved={(r) => { setCreator(null); set('mine', true); setOpen(r); }}
      />
      <AddToPlanSheet recipe={adding?.recipe ?? null} source={adding?.source} open={!!adding} onClose={() => setAdding(null)} />
    </>
  );
}

function kcalLabel(k: Exclude<KcalF, 'all'> | KcalF) {
  return k === 'lt250' ? '< 250 kcal' : k === '250-450' ? '250–450 kcal' : k === '450-650' ? '450–650 kcal' : k === 'gt650' ? '> 650 kcal' : '';
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[14px] font-semibold text-ink2">{label}</h3>
      {children}
    </section>
  );
}

function ActiveChip({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    <span className={cx('inline-flex h-8 items-center gap-1 rounded-full bg-accentSoft pl-3 pr-1 text-[13px] font-medium text-accent-deep')}>
      {children}
      <IconButton label="Quitar filtro" onClick={onClear} className="!h-7 !w-7">
        <X size={14} />
      </IconButton>
    </span>
  );
}

/** Comida en la que registrar un plato hoy: la de su categoría si la usa el usuario, si no la primera. */
function defaultSlotFor(slots: import('../types').MealSlot[], r: Recipe | null) {
  const ordered = slotsOrdered(slots);
  const pref = r?.slots.find((x) => ordered.includes(x));
  return pref ?? ordered[0] ?? 'comida';
}

/** Fila del buscador para crear un plato propio con el nombre buscado (abre el creador completo). */
function CreateFromQuery({ query, onCreate }: { query: string; onCreate: () => void }) {
  return (
    <button type="button" onClick={onCreate} className="press flex w-full items-center gap-3 rounded-[14px] bg-accentSoft/60 px-3 py-2.5 text-left" data-search-create-dish>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-surface text-accent"><Plus size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-accent-deep">Crear «{query}» como mi plato</span>
        <span className="block text-[13px] text-ink2">Con tus ingredientes y cantidades</span>
      </span>
    </button>
  );
}

function RailHeader({ id, title, subtitle, action }: { id: string; title: string; subtitle?: string; action?: { label: string; onClick: () => void; data?: string } }) {
  return (
    <div className="mb-2.5 flex items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 id={id} className="text-[20px] font-bold tracking-[-0.02em]">{title}</h2>
        {subtitle && <p className="truncate text-[13px] text-ink3">{subtitle}</p>}
      </div>
      {action && (
        <button type="button" className="inline-flex shrink-0 items-center text-[14px] font-semibold text-accent" onClick={action.onClick} data-collection={action.data}>
          {action.label} <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}

/** Tarjeta de las filas horizontales: portada cuadrada, nombre y un dato. */
function RailCard({ recipe, meta, onOpen, dataAttr }: { recipe: Recipe; meta: string; onOpen: () => void; dataAttr?: Record<string, string> }) {
  return (
    <button type="button" onClick={onOpen} className="press block w-full text-left" {...dataAttr}>
      <RecipeCover recipe={recipe} size="full" className="aspect-square w-full" rounded="rounded-[18px]" />
      <span className="mt-2 line-clamp-2 text-[14px] font-semibold leading-snug">{recipeTitle(recipe)}</span>
      <span className="tabular block text-[12px] text-ink3">{meta}</span>
    </button>
  );
}

/** Fila compacta de la lista completa: se ven muchas más recetas de un vistazo. */
function RecipeRow({ recipe: r, onOpen }: { recipe: Recipe; onOpen: () => void }) {
  const data = useData();
  const m = recipeMacros(data, r);
  const fit = recipeFit(data, r, data.profile);
  const fav = data.favorites.recipes.includes(r.id);
  const kind = kindOf(r);
  return (
    <button type="button" onClick={onOpen} className="press flex w-full items-center gap-3 rounded-[18px] bg-surface p-2 pr-3 text-left shadow-card ring-1 ring-black/[0.03] dark:ring-white/[0.06]" data-recipe={r.id}>
      <RecipeCover recipe={r} size={64} rounded="rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{recipeTitle(r)}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink3">
          <span>{r.custom ? 'Mi plato' : kind ? MEAL_KIND_LABEL[kind] : CATEGORY_META[r.category].label}</span>
          {r.minutes > 0 && <span className="inline-flex items-center gap-0.5"><Clock size={11} />{r.minutes} min</span>}
          {fav && <Heart size={12} className="fill-danger text-danger" aria-label="Favorita" />}
          {!fit.ok && <span className="font-semibold text-danger">{fit.reasons[0]}</span>}
        </span>
      </span>
      <span className="tabular shrink-0 text-right">
        <span className="block text-[16px] font-bold leading-none">{n0(m.kcal)}</span>
        <span className="block text-[11px] text-ink3">kcal</span>
        <span className="mt-1 block text-[11px] font-semibold text-protein">P {n0(m.protein)} g</span>
      </span>
    </button>
  );
}

/** Carga más recetas al llegar al final de la lista (y botón por si acaso). */
function LoadMore({ onMore, remaining }: { onMore: () => void; remaining: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && onMore(), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [onMore]);
  return (
    <Button ref={ref} variant="secondary" className="mt-4 w-full" onClick={onMore} data-show-more>
      Ver más recetas ({remaining})
    </Button>
  );
}
