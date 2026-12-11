import { useEffect, useMemo, useRef, useState } from 'react';
import { ChefHat, Clock, Plus, RefreshCw, Refrigerator, Search, Sparkles, X } from 'lucide-react';
import type { QtyUnit, Recipe } from '../../types';
import { Sheet } from '../../components/ui/Sheet';
import { Badge, Button, Chip, IconButton, Toggle, cx } from '../../components/ui/primitives';
import { useFeedback } from '../../components/ui/Feedback';
import { useData, useStore } from '../../store/AppStore';
import { useAI } from '../../hooks/useAI';
import { BASE_FOODS } from '../../data/foods';
import { FoodIndex } from '../../services/foodSearch';
import { getFood } from '../../services/catalog';
import { PANTRY_STARTERS } from '../../services/pantry';
import { foodMacros } from '../../services/nutrition';
import { saveDish } from '../../services/dishes';
import { CreatorError, createRecipe, ideaMacros, suggestedKcal, type CreatorSlot, type RecipeIdea } from '../../services/recipeGen';
import { todayISO } from '../../lib/dates';
import { n0, uid } from '../../lib/format';

const SLOTS: { value: CreatorSlot; label: string }[] = [
  { value: 'desayuno', label: 'Desayuno' },
  { value: 'comida', label: 'Comida' },
  { value: 'cena', label: 'Cena' },
  { value: 'merienda', label: 'Merienda' },
];

function slotNow(): CreatorSlot {
  const h = new Date().getHours();
  if (h < 11) return 'desayuno';
  if (h < 16) return 'comida';
  if (h < 19) return 'merienda';
  return 'cena';
}

/**
 * «Crear receta con mis alimentos»: eliges los alimentos y el momento, y se escribe una receta
 * con ellos (con IA si el servidor la tiene; si no, con el generador propio de Brote).
 * Las calorías y macros las calcula siempre la app con su base de alimentos.
 */
export function RecipeCreatorSheet({ open, onClose, onSaved, initialFoods }: {
  open: boolean;
  onClose: () => void;
  /** receta ya guardada en Mis platos */
  onSaved: (r: Recipe) => void;
  initialFoods?: string[];
}) {
  const data = useData();
  const { mutate } = useStore();
  const { toast } = useFeedback();
  const { provider } = useAI();
  const [foods, setFoods] = useState<string[]>([]);
  const [slot, setSlot] = useState<CreatorSlot>(slotNow);
  const [kcalText, setKcalText] = useState('');
  const [basics, setBasics] = useState(true);
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [idea, setIdea] = useState<(RecipeIdea & { fallback?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variant, setVariant] = useState(0);
  const tried = useRef<string[]>([]);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    setFoods(initialFoods?.length ? [...new Set(initialFoods)] : []);
    setIdea(null);
    setQ('');
    setVariant(0);
    tried.current = [];
    return () => abort.current?.abort();
  }, [open, initialFoods]);

  const index = useMemo(() => {
    const idx = new FoodIndex();
    idx.add(BASE_FOODS, 6);
    idx.add(data.customFoods.filter((f) => !f.brand), 5);
    return idx;
  }, [data.customFoods]);
  const results = useMemo(() => (q.trim() ? index.search(q, { limit: 30 }).filter((f) => !foods.includes(f.id)).slice(0, 12) : []), [index, q, foods]);
  const suggestions = useMemo(() => PANTRY_STARTERS.filter((id) => !foods.includes(id)).map((id) => getFood(data, id)).filter((f): f is NonNullable<typeof f> => !!f).slice(0, 12), [data, foods]);
  const pantry = data.pantry ?? [];
  const target = Number(kcalText) >= 100 && Number(kcalText) <= 2000 ? Math.round(Number(kcalText)) : null;
  const defaultKcal = suggestedKcal(data, slot);

  const add = (id: string) => { setFoods((f) => (f.includes(id) ? f : [...f, id])); setQ(''); };
  const remove = (id: string) => setFoods((f) => f.filter((x) => x !== id));

  const run = async (nextVariant: number) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setBusy(true);
    setError(null);
    try {
      const r = await createRecipe(data, { foodIds: foods, slot, kcal: target, basics, variant: nextVariant, notes: notes.trim(), avoid: tried.current }, provider, ctrl.signal);
      tried.current = [...tried.current, r.title].slice(-6);
      setVariant(nextVariant);
      setIdea(r);
    } catch (e) {
      if (e instanceof CreatorError) { setError(e.message); setIdea(null); }
      else if ((e as Error).name !== 'AbortError') toast('No se ha podido crear la receta. Inténtalo de nuevo.');
    } finally {
      if (abort.current === ctrl) setBusy(false);
    }
  };

  const save = () => {
    if (!idea) return;
    const id = uid('dish');
    const category = slot === 'merienda' ? 'merienda' : slot;
    const out: { r: Recipe | null } = { r: null };
    mutate((d) => {
      out.r = saveDish(d, {
        id,
        name: idea.title,
        description: idea.description,
        category,
        servings: 1,
        minutes: idea.minutes,
        steps: idea.steps.join('\n'),
        items: idea.items.map((i) => ({ foodId: i.foodId, quantity: i.amount, unit: (getFood(d, i.foodId)?.unit ?? 'g') as QtyUnit })),
      }, todayISO());
    });
    toast(`«${idea.title}» guardada en Mis platos`);
    if (out.r) onSaved(out.r);
  };

  const macros = idea ? ideaMacros(data, idea) : null;

  if (idea && macros) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="Tu receta"
        subtitle={idea.source === 'ia' ? 'Escrita con IA con tus alimentos' : 'Preparada por Brote con tus alimentos'}
        fill
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" icon={<RefreshCw size={17} className={busy ? 'animate-spin' : ''} />} onClick={() => run(variant + 1)} disabled={busy} data-creator-again>
              Otra versión
            </Button>
            <Button variant="gradient" className="flex-1" icon={<ChefHat size={17} />} onClick={save} disabled={busy} data-creator-save>
              Guardar plato
            </Button>
          </div>
        }
      >
        <div className={cx('flex flex-col gap-4 transition-opacity', busy && 'opacity-50')} data-creator-result data-source={idea.source}>
          <button type="button" onClick={() => setIdea(null)} className="self-start text-[14px] font-medium text-accent" data-creator-back>
            ‹ Cambiar alimentos
          </button>
          <div>
            <h3 className="text-[22px] font-bold leading-tight" data-creator-title>{idea.title}</h3>
            {idea.description && <p className="mt-1 text-[14px] text-ink2">{idea.description}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="accent"><span data-creator-kcal>{n0(macros.kcal)}</span>&nbsp;kcal</Badge>
              <Badge>{n0(macros.protein)} g proteína</Badge>
              <Badge>{n0(macros.carbs)} g hidratos</Badge>
              <Badge>{n0(macros.fat)} g grasas</Badge>
              <Badge><Clock size={12} className="mr-1" />{idea.minutes} min</Badge>
            </div>
            <p className="mt-2 text-[12px] text-ink3">Una ración. Valores calculados por Brote con su base de alimentos (BEDCA/USDA).</p>
          </div>

          {idea.tip && <p className="rounded-[12px] bg-accent/10 px-3 py-2 text-[13px] text-ink2" data-creator-tip>{idea.tip}</p>}
          {idea.fallback && <p className="rounded-[12px] bg-surface2 px-3 py-2 text-[13px] text-ink2" data-creator-fallback>{idea.fallback}</p>}
          {idea.skipped.length > 0 && (
            <p className="rounded-[12px] bg-warnSoft px-3 py-2 text-[13px] text-ink2" data-creator-skipped>
              No he usado {idea.skipped.map((s) => s.toLowerCase()).join(', ')}: no encaja en este plato.
            </p>
          )}

          <section>
            <h4 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">Ingredientes</h4>
            <ul className="divide-y divide-line/60 rounded-[12px] bg-surface ring-1 ring-line/70" data-creator-ingredients>
              {idea.items.map((i) => {
                const f = getFood(data, i.foodId);
                if (!f) return null;
                const chosen = foods.includes(f.id);
                return (
                  <li key={i.foodId} className="flex items-center justify-between gap-2 px-3 py-2 text-[15px]">
                    <span className="min-w-0 truncate">
                      {f.name}
                      {!chosen && <span className="ml-1.5 text-[12px] text-ink3">básico</span>}
                    </span>
                    <span className="tabular shrink-0 text-ink2">{n0(i.amount)} {f.unit} · <span className="text-ink3">{n0(foodMacros(f, i.amount).kcal)} kcal</span></span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section>
            <h4 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">Preparación</h4>
            <ol className="flex flex-col gap-2" data-creator-steps>
              {idea.steps.map((s, k) => (
                <li key={k} className="flex gap-3 text-[15px] leading-snug">
                  <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/10 text-[13px] font-semibold text-accent">{k + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Crear receta"
      subtitle="Elige los alimentos que quieres usar y te propongo un plato"
      fill
      footer={
        <Button variant="gradient" className="w-full" icon={<Sparkles size={18} className={busy ? 'animate-pulse' : ''} />} onClick={() => run(0)} disabled={!foods.length || busy} data-creator-go>
          {busy ? 'Creando receta…' : foods.length ? `Crear receta con ${foods.length} ${foods.length === 1 ? 'alimento' : 'alimentos'}` : 'Elige al menos un alimento'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5" data-creator>
        {error && <p role="alert" className="rounded-[12px] bg-warnSoft px-3 py-2.5 text-[14px] text-ink" data-creator-error>{error}</p>}
        <section aria-label="Momento del día">
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">¿Para cuándo?</h3>
          <div className="grid grid-cols-4 gap-1.5" data-creator-slots>
            {SLOTS.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={slot === s.value}
                onClick={() => setSlot(s.value)}
                className={cx('press rounded-[12px] px-1 py-2 text-[14px] font-semibold ring-1', slot === s.value ? 'bg-accent text-accentInk ring-accent' : 'bg-surface ring-line/70')}
                data-creator-slot={s.value}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Alimentos">
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">Tus alimentos ({foods.length})</h3>
          {foods.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-2" data-creator-chosen>
              {foods.map((id) => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-accent/10 py-1 pl-3 pr-1 text-[14px]">
                  {getFood(data, id)?.name ?? id}
                  <IconButton label={`Quitar ${getFood(data, id)?.name ?? id}`} onClick={() => remove(id)} className="!h-7 !w-7"><X size={14} /></IconButton>
                </span>
              ))}
            </div>
          )}
          <label className="flex h-11 items-center gap-2 rounded-[12px] bg-surface px-3 ring-1 ring-line/70 focus-within:ring-2 focus-within:ring-accent">
            <Search size={18} className="shrink-0 text-ink3" aria-hidden="true" />
            <span className="sr-only">Buscar alimento</span>
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Añade «merluza», «arroz», «calabacín»…"
              className="h-full w-full min-w-0 bg-transparent text-[16px] placeholder:text-ink3 focus:outline-none"
              data-creator-search
            />
          </label>
          {results.length > 0 && (
            <ul className="mt-2 flex flex-col divide-y divide-line/60 rounded-[12px] bg-surface ring-1 ring-line/70" data-creator-results>
              {results.map((f) => (
                <li key={f.id}>
                  <button type="button" onClick={() => add(f.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-accent/5" data-creator-food={f.id}>
                    <span className="min-w-0 truncate text-[15px]">{f.name}</span>
                    <span className="flex shrink-0 items-center gap-1 text-[13px] text-accent"><Plus size={14} /> Añadir</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!q.trim() && (
            <div className="mt-3 flex flex-wrap gap-2">
              {pantry.length > 0 && (
                <Chip selected={false} onClick={() => setFoods((f) => [...new Set([...f, ...pantry])])}>
                  <Refrigerator size={14} className="mr-0.5" /> Usar mi despensa ({pantry.length})
                </Chip>
              )}
              {suggestions.map((f) => (
                <button key={f.id} type="button" onClick={() => add(f.id)} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[14px] ring-1 ring-line/70 hover:bg-accent/5">
                  <Plus size={13} /> {f.name}
                </button>
              ))}
            </div>
          )}
        </section>

        <section aria-label="Ajustes" className="flex flex-col gap-3">
          <label className="flex items-center justify-between gap-3">
            <span className="text-[15px]">
              Calorías por ración
              <span className="block text-[13px] text-ink3">Si lo dejas vacío, unas {n0(defaultKcal)} kcal</span>
            </span>
            <span className="flex h-11 w-28 items-center rounded-[12px] bg-surface2 px-3 ring-1 ring-transparent focus-within:ring-2 focus-within:ring-accent">
              <input inputMode="numeric" value={kcalText} onChange={(e) => setKcalText(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={String(defaultKcal)} className="tabular w-full min-w-0 bg-transparent text-right text-[16px] focus:outline-none" aria-label="Calorías por ración" data-creator-kcal-input />
              <span className="ml-1 text-[13px] text-ink3">kcal</span>
            </span>
          </label>
          <Toggle checked={basics} onChange={setBasics} label="Puede añadir básicos" description="Aceite, ajo, cebolla, limón y especias, aunque no los hayas elegido" />
          <label className="block">
            <span className="mb-1.5 block text-[15px]">Preferencias <span className="text-ink3">(opcional)</span></span>
            <input value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 200))} placeholder="Al horno, sin picante, que sea rápido…" className="h-11 w-full rounded-[12px] bg-surface2 px-3 text-[16px] ring-1 ring-transparent placeholder:text-ink3 focus:outline-none focus:ring-2 focus:ring-accent" data-creator-notes />
            <span className="mt-1 block text-[12px] text-ink3">Las tiene en cuenta la IA cuando está disponible.</span>
          </label>
        </section>
      </div>
    </Sheet>
  );
}
