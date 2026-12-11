import { useMemo, useState, type ReactNode } from 'react';
import { Plus, Refrigerator, Search, Sparkles, X } from 'lucide-react';
import type { Recipe } from '../../types';
import { Sheet } from '../../components/ui/Sheet';
import { Badge, Button, EmptyState, IconButton } from '../../components/ui/primitives';
import { useData, useStore } from '../../store/AppStore';
import { BASE_FOODS } from '../../data/foods';
import { FoodIndex } from '../../services/foodSearch';
import { getFood, allRecipes } from '../../services/catalog';
import { PANTRY_STARTERS, cookableRecipes } from '../../services/pantry';
import { recipeMacros, recipeTitle } from '../../services/recipeMeta';
import { n0 } from '../../lib/format';

/** Editor de la despensa: buscar alimentos y añadirlos o quitarlos. */
export function PantrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const data = useData();
  const { mutate } = useStore();
  const [q, setQ] = useState('');
  const pantry = data.pantry ?? [];
  // Solo alimentos de la app y los propios: son los que usan las recetas (el catálogo
  // BEDCA/USDA tiene variantes como «Pollo, frito» que ninguna receta lleva).
  const index = useMemo(() => {
    const idx = new FoodIndex();
    idx.add(BASE_FOODS, 6);
    idx.add(data.customFoods.filter((f) => !f.brand), 5);
    return idx;
  }, [data.customFoods]);
  const local = useMemo(() => index.search(q, { limit: 40 }), [index, q]);

  const add = (id: string) => mutate((d) => { d.pantry = [...new Set([...(d.pantry ?? []), id])]; });
  const remove = (id: string) => mutate((d) => { d.pantry = (d.pantry ?? []).filter((x) => x !== id); });

  const suggestions = useMemo(
    () => PANTRY_STARTERS.filter((id) => !pantry.includes(id)).map((id) => getFood(data, id)).filter((f): f is NonNullable<typeof f> => !!f).slice(0, 14),
    [data, pantry],
  );
  const results = q.trim() ? local.filter((f) => !pantry.includes(f.id)).slice(0, 30) : [];

  return (
    <Sheet open={open} onClose={onClose} title="Mi despensa" subtitle="Lo que tienes en casa. El aceite se da por hecho." fill>
      <div className="flex flex-col gap-4">
        <label className="flex h-11 items-center gap-2 rounded-[12px] bg-surface px-3 ring-1 ring-line/70 focus-within:ring-2 focus-within:ring-accent">
          <Search size={18} className="shrink-0 text-ink3" aria-hidden="true" />
          <span className="sr-only">Buscar alimento</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Busca «pollo», «garbanzos», «queso»…"
            className="h-full w-full min-w-0 bg-transparent text-[16px] placeholder:text-ink3 focus:outline-none"
            data-pantry-search
          />
        </label>

        {results.length > 0 && (
          <ul className="flex flex-col divide-y divide-line/60 rounded-[12px] bg-surface ring-1 ring-line/70" data-pantry-results>
            {results.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => add(f.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-accent/5">
                  <span className="min-w-0 truncate text-[15px]">{f.name}</span>
                  <span className="flex shrink-0 items-center gap-1 text-[13px] text-accent"><Plus size={14} /> Añadir</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <section aria-label="En tu despensa">
          <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">En tu despensa ({pantry.length})</h3>
          {pantry.length === 0 ? (
            <p className="text-[14px] text-ink3">Todavía no has añadido nada. Empieza por lo que más tienes en casa.</p>
          ) : (
            <div className="flex flex-wrap gap-2" data-pantry-list>
              {pantry.map((id) => (
                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-accent/10 py-1 pl-3 pr-1 text-[14px] text-ink">
                  {getFood(data, id)?.name ?? id}
                  <IconButton label={`Quitar ${getFood(data, id)?.name ?? id}`} onClick={() => remove(id)} className="!h-7 !w-7">
                    <X size={14} />
                  </IconButton>
                </span>
              ))}
            </div>
          )}
        </section>

        {!q.trim() && suggestions.length > 0 && (
          <section aria-label="Sugerencias">
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">Básicos para empezar</h3>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((f) => (
                <button key={f.id} type="button" onClick={() => add(f.id)} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-[14px] ring-1 ring-line/70 hover:bg-accent/5">
                  <Plus size={13} /> {f.name}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </Sheet>
  );
}

/** Recetas de la biblioteca que se pueden cocinar con la despensa, o que solo les falta uno o dos ingredientes. */
export function CookableSheet({ open, onClose, onOpenRecipe, onCreate }: { open: boolean; onClose: () => void; onOpenRecipe: (r: Recipe) => void; onCreate?: (foods: string[]) => void }) {
  const data = useData();
  const [editing, setEditing] = useState(false);
  const pantry = data.pantry ?? [];
  const matches = useMemo(() => cookableRecipes(data, allRecipes(data), 2), [data]);
  const kcalOf = (r: Recipe) => Math.round(recipeMacros(data, r).kcal);
  const ready = matches.filter((m) => m.missing.length === 0);
  const almost = matches.filter((m) => m.missing.length > 0);

  return (
    <>
      <Sheet
        open={open && !editing}
        onClose={onClose}
        title="¿Qué puedo cocinar?"
        subtitle={pantry.length ? `Con lo que tienes en casa (${pantry.length} alimentos)` : undefined}
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" variant="secondary" icon={<Refrigerator size={18} />} onClick={() => setEditing(true)} data-edit-pantry>Editar despensa</Button>
            {onCreate && pantry.length > 0 && (
              <Button className="flex-1" variant="gradient" icon={<Sparkles size={18} />} onClick={() => onCreate(pantry)} data-create-from-pantry>Crear receta</Button>
            )}
          </div>
        }
        fill
      >
        {pantry.length === 0 ? (
          <EmptyState icon={<Refrigerator size={26} />} title="Tu despensa está vacía" action={<Button onClick={() => setEditing(true)}>Añadir lo que tengo</Button>}>
            Añade lo que tienes en casa y te diré qué recetas puedes hacer ya y cuáles te faltan solo un par de cosas.
          </EmptyState>
        ) : matches.length === 0 ? (
          <EmptyState icon={<Refrigerator size={26} />} title="No hay recetas con esto">
            Prueba a añadir más alimentos a tu despensa.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-5" data-cookable>
            <Group title={`Puedes hacerlas ya (${ready.length})`}>
              {ready.slice(0, 40).map((m) => <Row key={m.recipe.id} recipe={m.recipe} kcal={kcalOf(m.recipe)} onOpen={() => onOpenRecipe(m.recipe)} />)}
            </Group>
            <Group title={`Te falta poco (${almost.length})`}>
              {almost.slice(0, 40).map((m) => (
                <Row key={m.recipe.id} recipe={m.recipe} kcal={kcalOf(m.recipe)} onOpen={() => onOpenRecipe(m.recipe)}
                  note={`Te falta: ${m.missing.map((x) => x.name.toLowerCase()).join(', ')}`} />
              ))}
            </Group>
          </div>
        )}
      </Sheet>
      <PantrySheet open={open && editing} onClose={() => setEditing(false)} />
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink3">{title}</h3>
      {children}
    </section>
  );
}

function Row({ recipe, onOpen, note, kcal }: { recipe: Recipe; onOpen: () => void; note?: string; kcal: number }) {
  return (
    <button type="button" onClick={onOpen} className="mb-2 flex w-full flex-col gap-0.5 rounded-[12px] bg-surface px-3 py-2.5 text-left ring-1 ring-line/70 hover:bg-accent/5">
      <span className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[15px] font-medium">{recipeTitle(recipe)}</span>
        <Badge>{n0(kcal)} kcal</Badge>
      </span>
      <span className="text-[13px] text-ink3">{note ?? `${recipe.minutes} min`}</span>
    </button>
  );
}
