import { useEffect, useState } from 'react';
import { BookmarkPlus, Check, Pencil, Trash2 } from 'lucide-react';
import type { FoodLogEntry } from '../../types';
import { Sheet } from '../../components/ui/Sheet';
import { Button, TextField } from '../../components/ui/primitives';
import { useFeedback } from '../../components/ui/Feedback';
import { useData, useStore } from '../../store/AppStore';
import { SLOT_META } from '../../services/catalog';
import { mealBreakdown, saveMealAsDish } from '../../services/mealNow';
import { UNIT_LABEL } from '../../services/dishes';
import { todayISO } from '../../lib/dates';
import { n0, n1 } from '../../lib/format';
import { navigate } from '../../lib/router';

/** Desglose de una comida puntual («Hoy he comido…»): ingredientes, valores y acciones. */
export function MealEntrySheet({ entry, onClose, onEdit, onSaveAsDish }: {
  entry: FoodLogEntry | null;
  onClose: () => void;
  onEdit: (e: FoodLogEntry) => void;
  onSaveAsDish: (id: string) => void;
}) {
  const data = useData();
  const { mutate } = useStore();
  const { toast, confirm } = useFeedback();
  const live = entry ? data.log.find((l) => l.id === entry.id) ?? null : null;
  const rows = live ? mealBreakdown(data, live) : [];
  const total = live?.snapshot?.perServing;
  const saved = live?.savedDishId ? data.customRecipes.find((r) => r.id === live.savedDishId) : undefined;

  const remove = async () => {
    if (!live) return;
    if (!(await confirm({ title: 'Eliminar esta comida', message: 'Se quita de tu registro de hoy. Si la guardaste como plato, el plato sigue en Mis platos.', confirmLabel: 'Eliminar', destructive: true }))) return;
    const before = live;
    mutate((d) => void (d.log = d.log.filter((l) => l.id !== before.id)));
    toast('Comida eliminada', { action: { label: 'Deshacer', onClick: () => mutate((d) => void d.log.push(before)) } });
    onClose();
  };

  return (
    <Sheet open={!!live} onClose={onClose} title={live?.snapshot?.name ?? 'Comida'} subtitle={live ? `${SLOT_META[live.slot].label} · registrada con «Hoy he comido…»` : undefined}>
      {live && total && (
        <div className="space-y-5" data-meal-entry>
          <div className="grid grid-cols-4 gap-2 rounded-[18px] bg-accentSoft/60 p-3 text-center" data-meal-totals>
            {[
              ['kcal', n0(total.kcal)],
              ['Proteínas', `${n1(total.protein)} g`],
              ['Hidratos', `${n1(total.carbs)} g`],
              ['Grasas', `${n1(total.fat)} g`],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="tabular text-[18px] font-bold leading-tight">{v}</p>
                <p className="text-[12px] text-ink2">{k}</p>
              </div>
            ))}
          </div>

          <section>
            <h3 className="mb-2 text-[15px] font-semibold">Ingredientes</h3>
            <ul className="divide-y divide-line/60 overflow-hidden rounded-[16px] bg-surface2/60 ring-1 ring-line/60">
              {rows.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[14px]" data-meal-item>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.food?.name ?? 'Alimento'}</span>
                    <span className="tabular block text-[12px] text-ink3">
                      {String(r.quantity).replace('.', ',')} {UNIT_LABEL[r.unit].short}{r.unit !== r.food?.unit ? ` (${n0(r.amount)} ${r.food?.unit ?? 'g'})` : ''} · P {n1(r.macros.protein)} · H {n1(r.macros.carbs)} · G {n1(r.macros.fat)}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-semibold">{n0(r.macros.kcal)} kcal</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] text-ink3">Valores calculados con la cantidad de cada alimento y sus datos por 100 g/ml al registrarla.</p>
          </section>

          <div className="space-y-2">
            {saved ? (
              <button type="button" onClick={() => { onClose(); navigate('recetas', { mios: '1' }); }} className="flex w-full items-center justify-center gap-2 rounded-full bg-surface2 px-4 py-3 text-[15px] font-semibold text-accent-deep" data-meal-saved>
                <Check size={18} /> Guardada en Mis platos como «{saved.title ?? saved.name}»
              </button>
            ) : (
              <Button variant="tinted" className="w-full" icon={<BookmarkPlus size={18} />} onClick={() => onSaveAsDish(live.id)} data-meal-save-dish>
                Guardar como plato
              </Button>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" icon={<Pencil size={17} />} onClick={() => onEdit(live)} data-meal-edit>Editar</Button>
              <Button variant="secondary" icon={<Trash2 size={17} />} onClick={() => void remove()} className="text-danger" data-meal-delete>Eliminar</Button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/** «Guardar como plato»: voluntario, con el nombre que elija el usuario. */
export function SaveMealAsDishSheet({ entryId, onClose }: { entryId: string | null; onClose: () => void }) {
  const data = useData();
  const { mutate } = useStore();
  const { toast } = useFeedback();
  const entry = entryId ? data.log.find((l) => l.id === entryId) : undefined;
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (entryId) {
      setName(entry?.snapshot?.name ?? '');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entryId]);

  const save = () => {
    if (name.trim().length < 2) return setError('Ponle un nombre al plato.');
    let saved: string | null = null;
    mutate((d) => { saved = saveMealAsDish(d, entryId!, name, todayISO())?.title ?? null; });
    toast(`«${saved ?? name.trim()}» guardado en Mis platos`, { action: { label: 'Ver', onClick: () => navigate('recetas', { mios: '1' }) } });
    onClose();
  };

  return (
    <Sheet
      open={!!entry}
      onClose={onClose}
      title="Guardar como plato"
      subtitle="Se guardan los ingredientes y sus cantidades para usarlo cuando quieras."
      footer={<Button className="w-full" onClick={save} data-confirm-save-dish>Guardar en Mis platos</Button>}
    >
      <TextField label="Nombre del plato" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} error={error ?? undefined} data-save-dish-name data-autofocus />
      <p className="mt-3 text-[13px] text-ink3">{entry?.items?.length ?? 0} ingredientes · {n0(entry?.snapshot?.perServing.kcal ?? 0)} kcal por ración</p>
    </Sheet>
  );
}
