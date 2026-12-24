import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Minus, Plus, Search, Trash2, Undo2 } from 'lucide-react';
import type { Food, ISODate, MealSlot } from '../../types';
import { Sheet } from '../../components/ui/Sheet';
import { Button, IconButton, cx } from '../../components/ui/primitives';
import { useFeedback } from '../../components/ui/Feedback';
import { RollNumber } from '../../components/ui/RollNumber';
import { useData, useStore } from '../../store/AppStore';
import { getFood, SLOT_META, slotsOrdered } from '../../services/catalog';
import { addMacros, ZERO } from '../../services/nutrition';
import { buildMealEntry, upsertMealEntry } from '../../services/mealNow';
import { defaultQuantity, UNIT_LABEL } from '../../services/dishes';
import { freeSpot, itemMacros, plateBudget, rimSegments, trayFoods, type PlateItem, type RimSegment } from '../../services/plate';
import { nextQty } from '../meals/QuantityEditor';
import { IngredientPicker } from '../dishes/DishEditor';
import { CustomFoodForm } from '../log/CustomFoodForm';
import { formatShort } from '../../lib/dates';
import { n0, n1 } from '../../lib/format';
import { FoodArt, FoodDefs } from './FoodArt';
import { usePlateMotion, type Pose } from './usePlateMotion';

interface Props { open: boolean; onClose: () => void; date: ISODate; dayLabel: string; slot: MealSlot }

/**
 * «Monta tu plato»: se arrastran (o se tocan) alimentos de la bandeja al plato y el borde se va
 * llenando con las kcal de cada uno. Registra lo mismo que «Hoy he comido…» (una comida puntual).
 */
export function PlateSheet({ open, ...rest }: Props) {
  return open ? <PlateInner {...rest} /> : null;
}

const shortName = (f: Food) => f.name.replace(/\s*\(.*?\)\s*/g, '').split(',')[0].trim();
/** tamaño de un alimento respecto al diámetro del plato */
const FOOD = 0.42;
/** cuánto puede alejarse del centro al soltarlo (fracción del radio) */
const REACH = 0.47;

function PlateInner({ onClose, date, dayLabel, slot: firstSlot }: Omit<Props, 'open'>) {
  const data = useData();
  const { mutate } = useStore();
  const { confirm, toast } = useFeedback();
  const slots = slotsOrdered(data.profile.mealSlots);
  const [slot, setSlot] = useState<MealSlot>(firstSlot);
  const [items, setItems] = useState<PlateItem[]>([]);
  const [past, setPast] = useState<PlateItem[][]>([]);
  /** alimentos que vuelven a la bandeja (siguen dibujados hasta que llegan) */
  const [leaving, setLeaving] = useState<string[]>([]);
  /** alimento de la bandeja en el dedo, aún sin servir */
  const [lifted, setLifted] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState<'plate' | 'pick' | 'newfood'>('plate');
  const [logged, setLogged] = useState(false);
  const [layout, setLayout] = useState(0);

  const stage = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const foods = useMemo(() => trayFoods(data, slot), [data, slot]);
  const live = plateBudget(data, date, slot);
  // al registrar, lo registrado pasa al día: se congela el objetivo para que el borde no lo cuente dos veces
  const frozen = useRef(live);
  if (!logged) frozen.current = live;
  const { kcal: budget, logged: already } = frozen.current;

  const parts = items.map((it) => ({ it, food: getFood(data, it.foodId), macros: itemMacros(data, it) ?? ZERO }));
  const total = parts.reduce((a, p) => addMacros(a, p.macros), ZERO);
  const left = Math.round(budget - already - total.kcal) || 0; // «|| 0» evita «-0»
  const segments = rimSegments([{ id: '_ya', kcal: already }, ...parts.map((p) => ({ id: p.it.foodId, kcal: p.macros.kcal }))], budget);
  const selected = parts.find((p) => p.it.foodId === sel);

  /* ------------------------------ Geometría ------------------------------ */
  // offsetLeft/Top: no les afectan las animaciones de la hoja ni el cambio de plato
  const rel = (el: HTMLElement) => {
    let x = el.offsetWidth / 2;
    let y = el.offsetHeight / 2;
    for (let n: HTMLElement | null = el; n && n !== stage.current; n = n.offsetParent as HTMLElement | null) {
      x += n.offsetLeft;
      y += n.offsetTop;
    }
    return { x, y };
  };
  const lastSize = useRef(280 * FOOD);
  const foodSize = useCallback(() => {
    if (plate.current?.offsetWidth) lastSize.current = plate.current.offsetWidth * FOOD;
    return lastSize.current;
  }, []);
  const motion = usePlateMotion(foodSize);
  const portionScale = (it: PlateItem) => {
    const f = getFood(data, it.foodId);
    if (!f) return 1;
    const d = defaultQuantity(f);
    return d.unit === it.unit ? Math.min(1.22, Math.max(0.74, Math.sqrt(it.quantity / d.quantity))) : 1;
  };
  const trayPose = (id: string): Pose => {
    const slotEl = tray.current?.querySelector<HTMLElement>(`[data-hollow="${id}"]`);
    if (slotEl) return { ...rel(slotEl), s: slotEl.offsetWidth / foodSize(), lift: 0 };
    // los que vienen del buscador no tienen hueco: entran y salen por el centro de la bandeja
    return { ...(tray.current ? rel(tray.current) : { x: 0, y: 0 }), s: 0.02, lift: 0 };
  };
  const platePose = (it: PlateItem): Pose => {
    const c = rel(plate.current!);
    const r = plate.current!.offsetWidth / 2;
    return { x: c.x + it.x * r, y: c.y + it.y * r, s: portionScale(it), lift: sel === it.foodId ? 0.55 : 0 };
  };

  /** velocidad del dedo al soltar, para el siguiente destino de ese alimento */
  const fling = useRef<{ id: string; v: [number, number] } | null>(null);
  const seenLayout = useRef(0);
  useLayoutEffect(() => {
    if (view !== 'plate' || !plate.current) return;
    const snap = seenLayout.current !== layout;
    seenLayout.current = layout;
    const v = (id: string) => (fling.current?.id === id ? fling.current.v : undefined);
    for (const it of items) {
      motion.spawn(it.foodId, trayPose(it.foodId));
      if (!motion.isHeld(it.foodId)) motion.send(it.foodId, platePose(it), { v: v(it.foodId), snap });
    }
    for (const id of leaving) {
      if (!motion.has(id)) continue;
      motion.send(id, trayPose(id), {
        v: v(id),
        onRest: () => {
          motion.drop(id);
          setLeaving((l) => l.filter((x) => x !== id));
        },
      });
    }
    fling.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, leaving, layout, view, sel]);

  useEffect(() => {
    if (view !== 'plate' || !stage.current) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) return void (first = false);
      setLayout((n) => n + 1);
    });
    ro.observe(stage.current);
    return () => ro.disconnect();
  }, [view]);

  // al cambiar de comida, la bandeja se rellena alimento a alimento
  const firstTray = useRef(true);
  useEffect(() => {
    if (firstTray.current) return void (firstTray.current = false);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    tray.current?.querySelectorAll('[data-hollow] > svg').forEach((el, i) =>
      el.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.08)', offset: 0.7 }, { transform: 'none' }], { duration: 340, delay: 60 + i * 55, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }));
  }, [slot]);

  /* ------------------------------ Cambios del plato ------------------------------ */
  const apply = (next: PlateItem[]) => {
    const ids = new Set(next.map((i) => i.foodId));
    const gone = items.map((i) => i.foodId).filter((id) => !ids.has(id));
    setLeaving((l) => [...l.filter((id) => !ids.has(id)), ...gone.filter((id) => !l.includes(id))]);
    setItems(next);
    if (sel && !ids.has(sel)) setSel(null);
  };
  const commit = (next: PlateItem[]) => {
    setPast((p) => [...p.slice(-40), items]);
    apply(next);
  };
  const topZ = () => Math.max(0, ...items.map((i) => i.z)) + 1;
  const add = (food: Food, at?: { x: number; y: number }) => {
    if (items.some((i) => i.foodId === food.id)) return;
    commit([...items, { foodId: food.id, ...defaultQuantity(food), ...(at ?? freeSpot(items)), z: topZ() }]);
  };
  const remove = (id: string) => commit(items.filter((i) => i.foodId !== id));
  const undo = () => {
    if (!past.length) return;
    apply(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };
  const bump = (it: PlateItem, dir: 1 | -1) => {
    const q = nextQty(it.quantity, it.unit, dir);
    if (q !== null) commit(items.map((i) => (i.foodId === it.foodId ? { ...i, quantity: q } : i)));
  };

  /* ------------------------------ Arrastre ------------------------------ */
  const drag = useRef<{ id: string; pid: number; from: 'tray' | 'plate'; x0: number; y0: number; dx: number; dy: number; on: boolean; samples: { x: number; y: number; t: number }[] } | null>(null);
  const dragged = useRef(false);

  const down = (e: React.PointerEvent<HTMLElement>, id: string, from: 'tray' | 'plate') => {
    dragged.current = false;
    if (e.button > 0 || logged || drag.current || (from === 'tray' && items.some((i) => i.foodId === id))) return;
    const o = stage.current!.getBoundingClientRect();
    const c = motion.pose(id) ?? trayPose(id);
    drag.current = { id, pid: e.pointerId, from, x0: e.clientX, y0: e.clientY, dx: c.x - (e.clientX - o.left), dy: c.y - (e.clientY - o.top), on: false, samples: [] };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
      d.on = true;
      dragged.current = true;
      if (d.from === 'tray') {
        motion.spawn(d.id, trayPose(d.id));
        setLeaving((l) => l.filter((x) => x !== d.id));
        setLifted(d.id);
        setSel(null);
      } else setItems((l) => l.map((i) => (i.foodId === d.id ? { ...i, z: topZ() } : i)));
    }
    const o = stage.current!.getBoundingClientRect();
    const it = items.find((i) => i.foodId === d.id);
    motion.hold(d.id, e.clientX - o.left + d.dx, e.clientY - o.top + d.dy, it ? portionScale(it) : 1);
    d.samples.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    while (d.samples.length > 2 && e.timeStamp - d.samples[0].t > 90) d.samples.shift();
  };
  const up = (e: React.PointerEvent<HTMLElement>, cancelled = false) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    drag.current = null;
    if (!d.on) return;
    const pose = motion.pose(d.id)!;
    const a = d.samples[0];
    const b = d.samples[d.samples.length - 1];
    const dt = b.t - a.t;
    const v: [number, number] = dt > 0 && e.timeStamp - b.t < 80 ? [((b.x - a.x) / dt) * 1000, ((b.y - a.y) / dt) * 1000] : [0, 0];
    const c = rel(plate.current!);
    const r = plate.current!.offsetWidth / 2;
    // cae donde lo llevaría el impulso: un lanzamiento corto hacia el plato basta
    let x = (pose.x + v[0] * 0.11 - c.x) / r;
    let y = (pose.y + v[1] * 0.11 - c.y) / r;
    const inside = Math.hypot(x, y) < 1.02 || (Math.hypot(pose.x - c.x, pose.y - c.y) < r * 0.8 && Math.hypot(...v) < 900);
    const far = Math.hypot(x, y);
    if (far > REACH) [x, y] = [(x / far) * REACH, (y / far) * REACH];
    const cap = 1800 / Math.max(1800, Math.hypot(...v));
    fling.current = { id: d.id, v: [v[0] * cap, v[1] * cap] };
    motion.send(d.id, { ...pose, s: pose.s, lift: 0 }); // deja de estar agarrado; el destino lo pone el efecto
    const food = getFood(data, d.id);
    if (d.from === 'tray') {
      setLifted(null);
      if (inside && food && !cancelled) add(food, { x, y });
      else setLeaving((l) => [...l, d.id]);
    } else if (cancelled) setItems((l) => [...l]);
    else if (inside) commit(items.map((i) => (i.foodId === d.id ? { ...i, x, y } : i)));
    else remove(d.id);
  };
  const dragProps = (id: string, from: 'tray' | 'plate') => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => down(e, id, from),
    onPointerMove: move,
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => up(e),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => up(e, true),
  });
  const tap = (fn: () => void) => () => {
    if (dragged.current) return void (dragged.current = false);
    if (!logged) fn();
  };

  /* ------------------------------ Registrar ------------------------------ */
  /** El plato lleno sale hacia la izquierda y entra uno vacío por la derecha. */
  const swapPlates = () => {
    const st = stage.current;
    const pl = plate.current;
    if (!st || !pl?.animate || !layer.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const w = st.offsetWidth + 60;
    const c = rel(pl);
    const out = document.createElement('div');
    out.inert = true;
    out.setAttribute('aria-hidden', 'true');
    out.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3';
    const p2 = pl.cloneNode(true) as HTMLElement;
    p2.style.cssText = `position:absolute;left:${c.x - pl.offsetWidth / 2}px;top:${c.y - pl.offsetHeight / 2}px;width:${pl.offsetWidth}px;height:${pl.offsetHeight}px`;
    out.append(p2, layer.current.cloneNode(true));
    st.appendChild(out);
    const a = out.animate([{ transform: 'none' }, { transform: `translate3d(${-w}px,0,0)` }], { duration: 420, easing: 'cubic-bezier(.55,0,.8,.45)', fill: 'forwards' });
    a.onfinish = a.oncancel = () => out.remove();
    pl.animate([{ transform: `translate3d(${w}px,0,0)` }, { transform: 'none' }], { duration: 620, delay: 180, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
  };
  const log = () => {
    if (!items.length || logged) return;
    const ordered = items.map(({ foodId, quantity, unit }) => ({ foodId, quantity, unit }));
    const { entry, invalid } = buildMealEntry(data, { date, slot, items: ordered });
    if (invalid.length) return toast(`Revisa la cantidad de ${invalid.join(', ')}.`);
    setSel(null);
    setLogged(true);
    mutate((x) => upsertMealEntry(x, entry));
    const next = slots[slots.indexOf(slot) + 1];
    timer.current = window.setTimeout(() => {
      if (!next) {
        toast(`Registrado en ${SLOT_META[slot].label.toLowerCase()} · ${n0(entry.snapshot!.perServing.kcal)} kcal`);
        return onClose();
      }
      swapPlates();
      motion.clear();
      setItems([]);
      setLeaving([]);
      setPast([]);
      setLogged(false);
      setSlot(next);
    }, 1050);
  };
  const close = async () => {
    if (view !== 'plate') return setView('plate');
    if (items.length && !logged && !(await confirm({ title: 'Descartar el plato', message: 'Lo que has servido no se ha registrado.', confirmLabel: 'Descartar', destructive: true }))) return;
    onClose();
  };

  /* ------------------------------ Vista ------------------------------ */
  const drawn = [...items.map((i) => i.foodId), ...leaving, ...(lifted ? [lifted] : [])];
  const label = SLOT_META[slot].label;

  return (
    <Sheet
      open
      fill
      size="lg"
      onClose={close}
      title={view === 'pick' ? 'Buscar alimento' : view === 'newfood' ? 'Nuevo alimento' : 'Monta tu plato'}
      subtitle={view === 'plate' && dayLabel !== 'Hoy' ? `${dayLabel} · ${formatShort(date)}` : undefined}
      headerAction={
        view === 'plate' ? (
          <>
            <IconButton label="Deshacer" variant="secondary" className="!h-9 !w-9" disabled={!past.length || logged} onClick={undo} data-plate-undo><Undo2 size={17} /></IconButton>
            <IconButton label="Vaciar el plato" variant="secondary" className="!h-9 !w-9" disabled={!items.length || logged} onClick={() => commit([])} data-plate-clear><Trash2 size={17} /></IconButton>
          </>
        ) : undefined
      }
      footer={
        view === 'plate' ? (
          <Button size="lg" variant="gradient" className="!rounded-full" disabled={!items.length} onClick={log} data-plate-log>
            <span key={logged ? 'ok' : slot} className="plate-label inline-flex items-center gap-2" role="status">
              {logged ? <><Check size={20} strokeWidth={2.6} /> Registrado</> : `Registrar ${label.toLowerCase()}`}
            </span>
          </Button>
        ) : undefined
      }
    >
      {view === 'pick' && (
        <IngredientPicker
          onPick={(f) => { setView('plate'); add(f); }}
          onCreate={() => setView('newfood')}
          onBack={() => setView('plate')}
        />
      )}
      {view === 'newfood' && <CustomFoodForm onCancel={() => setView('pick')} onSaved={(f) => { setView('plate'); add(f); }} />}

      {view === 'plate' && (
        <div ref={stage} className="relative flex h-full min-h-[430px] select-none flex-col" data-plate-stage>
          <FoodDefs />
          <div className="flex shrink-0 items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex h-8 items-center gap-1.5 whitespace-nowrap text-[15px] font-medium text-ink2">
                <label className="relative -ml-2.5 inline-flex h-8 items-center gap-1 rounded-full bg-surface2 pl-3 pr-2 font-semibold text-ink">
                  {label}
                  <ChevronDown size={15} className="text-ink3" aria-hidden="true" />
                  <select aria-label="Comida" value={slot} disabled={logged} onChange={(e) => setSlot(e.target.value as MealSlot)} className="absolute inset-0 w-full cursor-pointer appearance-none opacity-0" data-plate-slot>
                    {slots.map((s) => <option key={s} value={s}>{SLOT_META[s].label}</option>)}
                  </select>
                </label>
                <span key={logged ? 'ok' : left < 0 ? 'mas' : 'menos'} className="plate-label tabular" data-plate-left>
                  {logged ? 'registrada' : left < 0 ? `${n0(-left)} por encima` : `quedan ${n0(left)}`}
                </span>
              </div>
              <p className="mt-1 flex items-baseline gap-1.5" data-plate-kcal={Math.round(total.kcal)}>
                <RollNumber value={Math.round(total.kcal)} className="text-[46px] font-bold leading-none tracking-[-0.04em]" />
                <span className="text-[16px] font-semibold text-ink2">kcal</span>
              </p>
            </div>
            <dl className="shrink-0 space-y-1 pt-1.5 text-[13px]">
              {([['Proteína', total.protein, 'text-protein'], ['Hidratos', total.carbs, 'text-carbs'], ['Grasas', total.fat, 'text-fat']] as const).map(([k, val, c]) => (
                <div key={k} className="flex items-baseline justify-between gap-5">
                  <dt className="font-medium text-ink2">{k}</dt>
                  <dd className={cx('min-w-[46px] text-right font-bold', c)}><RollNumber value={Math.round(val)} /> <span className="font-medium text-ink3">g</span></dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="plate-area min-h-0 flex-1 py-3">
            <div className="plate-fit">
              <div ref={plate} className="plate" data-plate>
                <div className="plate-well" />
                <Rim segments={segments} />
              </div>
            </div>
          </div>

          <div ref={tray} className="shrink-0 rounded-[24px] bg-surface2 px-2 pb-2.5 pt-1.5" data-plate-tray>
            <div className="flex h-10 items-center gap-1 pl-2">
              {selected?.food ? (
                <div key={selected.food.id} className="anim-fade flex w-full items-center gap-1.5" data-plate-edit>
                  <span className="min-w-0 flex-1 text-[13px] leading-[1.2]">
                    <span className="block truncate font-semibold">{selected.food.name}</span>
                    <span className="tabular block font-medium text-ink2" data-plate-item-kcal>{n0(selected.macros.kcal)} kcal</span>
                  </span>
                  <IconButton label={`Menos ${shortName(selected.food)}`} variant="ghost" className="!h-9 !w-9 bg-surface text-ink" disabled={nextQty(selected.it.quantity, selected.it.unit, -1) === null} onClick={() => bump(selected.it, -1)}><Minus size={16} /></IconButton>
                  <span className="tabular min-w-[46px] text-center text-[14px] font-bold" aria-live="polite" data-plate-qty>{qtyText(selected.it)}</span>
                  <IconButton label={`Más ${shortName(selected.food)}`} variant="ghost" className="!h-9 !w-9 bg-surface text-ink" onClick={() => bump(selected.it, 1)}><Plus size={16} /></IconButton>
                  <IconButton label={`Quitar ${shortName(selected.food)}`} variant="destructive" className="!h-9 !w-9" onClick={() => remove(selected.it.foodId)}><Trash2 size={16} /></IconButton>
                </div>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink2">{items.length ? 'Toca uno del plato para ajustarlo' : 'Arrastra o toca para servir'}</span>
                  <Button size="sm" variant="plain" className="!h-9 !text-[14px]" icon={<Search size={15} />} disabled={logged} onClick={() => setView('pick')} data-plate-search>Buscar otro</Button>
                </>
              )}
            </div>
            <ul className="grid grid-cols-6 gap-0.5">
              {foods.map((f) => {
                const on = items.some((i) => i.foodId === f.id);
                const away = drawn.includes(f.id);
                const kcal = itemMacros(data, { foodId: f.id, ...defaultQuantity(f) })?.kcal ?? 0;
                return (
                  <li key={f.id} className="min-w-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-label={`${f.name}, ${n0(kcal)} kcal${on ? '. En el plato: tocar para quitarlo' : ''}`}
                      className="press flex w-full touch-none flex-col items-center rounded-[16px] py-1"
                      {...dragProps(f.id, 'tray')}
                      onClick={tap(() => (on ? remove(f.id) : add(f)))}
                      data-tray-food={f.id}
                    >
                      <span className="plate-hollow" data-hollow={f.id}>
                        {!away && <FoodArt food={f} className="h-full w-full" />}
                      </span>
                      <span className={cx('mt-1 w-full truncate text-center text-[11px] font-semibold leading-tight tracking-[-0.02em] transition-opacity duration-300', away && 'opacity-45')}>{shortName(f).split(' ')[0]}</span>
                      <span className={cx('tabular text-[11px] text-ink2 transition-opacity duration-300', away && 'opacity-45')}>{n0(kcal)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div ref={layer} className="pointer-events-none absolute inset-0 z-[2]" data-plate-layer>
            {drawn.map((id) => {
              const food = getFood(data, id);
              const it = items.find((i) => i.foodId === id);
              if (!food) return null;
              return (
                <button
                  key={id}
                  type="button"
                  ref={(el) => motion.node(id, el)}
                  className={cx('plate-food', it && 'pointer-events-auto')}
                  style={{ width: foodSize(), height: foodSize(), zIndex: id === lifted ? 999 : sel === id ? 998 : it?.z ?? 900 }}
                  tabIndex={it ? 0 : -1}
                  aria-hidden={!it}
                  aria-pressed={it ? sel === id : undefined}
                  aria-label={it ? `${food.name}, ${qtyText(it)}. Ajustar` : undefined}
                  {...dragProps(id, 'plate')}
                  onClick={tap(() => setSel((s) => (s === id ? null : id)))}
                  data-plate-food={id}
                >
                  <span className="plate-shadow" />
                  <FoodArt food={food} className="relative block h-full w-full" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Sheet>
  );
}

const qtyText = (it: PlateItem) => (it.unit === 'unidad' ? `${n1(it.quantity)} ud.` : `${n1(it.quantity)} ${UNIT_LABEL[it.unit].short}`);

/* ------------------------------ Borde del plato ------------------------------ */
const R = 87;
const W = 9;
/** grados que ocupa cada extremo redondeado, más media separación */
const CAP = (W / 2 / R) * (180 / Math.PI);
const GAP = 1.1;

/** Borde: un tramo por alimento, en proporción a sus kcal; al quitarlo se desvanece y el resto se recoloca. */
function Rim({ segments }: { segments: RimSegment[] }) {
  const last = useRef(new Map<string, RimSegment>());
  const [, force] = useState(0);
  const now = new Set(segments.map(key));
  const gone = [...last.current].filter(([k]) => !now.has(k));
  useEffect(() => {
    segments.forEach((s) => last.current.set(key(s), s));
    if (!gone.length) return;
    const t = window.setTimeout(() => {
      gone.forEach(([k]) => last.current.delete(k));
      force((n) => n + 1);
    }, 320);
    return () => window.clearTimeout(t);
  });
  const all = [...segments.map((s) => ({ s, off: false })), ...gone.map(([, s]) => ({ s, off: true }))].sort((a, b) => Number(a.s.over) - Number(b.s.over));
  return (
    <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" aria-hidden="true" data-plate-rim>
      <circle cx="100" cy="100" r={R} fill="none" className="plate-track" strokeWidth={W} />
      {all.map(({ s, off }) => <Arc key={key(s)} s={s} off={off} />)}
    </svg>
  );
}
const key = (s: RimSegment) => `${s.id}${s.over ? '+' : ''}`;

function Arc({ s, off }: { s: RimSegment; off: boolean }) {
  // nace como un punto y se estira hasta su tamaño
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(id);
  }, []);
  const pad = Math.min(CAP + GAP, s.sweep / 2);
  const len = grown ? Math.max(0.01, s.sweep - pad * 2) : 0.01;
  return (
    <circle
      cx="100"
      cy="100"
      r={R}
      fill="none"
      pathLength={360}
      strokeWidth={W}
      strokeLinecap="round"
      strokeDasharray={`${len.toFixed(2)} 720`}
      className={cx('plate-arc', s.id === '_ya' && 'plate-arc-ya', s.over && 'plate-arc-over')}
      style={{ transform: `rotate(${(s.start + pad - 90).toFixed(2)}deg)`, opacity: off ? 0 : 1 }}
      data-arc={key(s)}
    />
  );
}
