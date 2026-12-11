import { useMemo } from 'react';
import { ChevronRight, Flame, History, PieChart } from 'lucide-react';
import type { AppData, ISODate, Macros } from '../../types';
import { Card, EmptyState } from '../../components/ui/primitives';
import { addDays, formatLong, rangeDays } from '../../lib/dates';
import { n0 } from '../../lib/format';
import { navigate } from '../../lib/router';
import { dayTotals } from '../../services/nutrition';
import { Bars, type Point } from './Charts';

/**
 * Nutrición en Progreso: calorías y macros consumidos (de los registros y las comidas hechas),
 * media semanal, días cerca del objetivo e historial de alimentación. Sin juicios: pasarse un día
 * no es un fallo; se muestra la tendencia.
 */
export function NutritionProgress({ data, range, today, start, series }: {
  data: AppData;
  range: ISODate[];
  today: ISODate;
  start: ISODate;
  series: (get: (d: string) => number | null, digits?: number) => Point[];
}) {
  const target = data.profile.targets;
  const byDay = useMemo(() => {
    const m = new Map<string, { c: Macros; meals: number; logs: number }>();
    for (const d of rangeDays(addDays(today, -89), today)) {
      if (d < start) continue;
      const t = dayTotals(data, d);
      if (t.consumed.kcal > 0) m.set(d, { c: t.consumed, meals: t.doneMeals, logs: t.logCount });
    }
    return m;
  }, [data, today, start]);

  const inRange = range.filter((d) => byDay.has(d));
  const avgOf = (ds: string[], k: keyof Macros) => (ds.length ? ds.reduce((a, d) => a + byDay.get(d)!.c[k], 0) / ds.length : null);
  const last7 = rangeDays(addDays(today, -6), today).filter((d) => byDay.has(d));
  const prev7 = rangeDays(addDays(today, -13), addDays(today, -7)).filter((d) => byDay.has(d));
  const kcal7 = avgOf(last7, 'kcal');
  const kcalPrev = avgOf(prev7, 'kcal');
  const near = target?.kcal ? inRange.filter((d) => Math.abs(byDay.get(d)!.c.kcal / target.kcal! - 1) <= 0.1).length : null;

  const kcalSeries = series((d) => byDay.get(d)?.c.kcal ?? null);
  const protSeries = series((d) => byDay.get(d)?.c.protein ?? null);

  const avgP = avgOf(inRange, 'protein');
  const avgC = avgOf(inRange, 'carbs');
  const avgF = avgOf(inRange, 'fat');
  const energy = avgP !== null && avgC !== null && avgF !== null ? avgP * 4 + avgC * 4 + avgF * 9 : 0;
  const macroRows = [
    { k: 'Proteínas', v: avgP, t: target?.protein, cls: 'bg-protein', txt: 'text-protein', kcalPer: 4 },
    { k: 'Hidratos', v: avgC, t: target?.carbs, cls: 'bg-carbs', txt: 'text-carbs', kcalPer: 4 },
    { k: 'Grasas', v: avgF, t: target?.fat, cls: 'bg-fat', txt: 'text-fat', kcalPer: 9 },
  ];

  const history = [...byDay.keys()].sort((a, b) => b.localeCompare(a)).slice(0, 14);

  if (!byDay.size) {
    return (
      <Card className="mb-5 p-5" data-nutrition-progress>
        <h2 className="mb-1 text-[20px] font-bold tracking-[-0.02em]">Alimentación</h2>
        <EmptyState icon={<Flame size={24} />} title="Aún no hay registros">
          Cuando marques comidas como hechas o registres lo que comes, verás aquí tus calorías, macros e historial.
        </EmptyState>
      </Card>
    );
  }

  return (
    <section className="mb-5 space-y-5" data-nutrition-progress>
      <Card className="p-5">
        <h2 className="mb-4 text-[20px] font-bold tracking-[-0.02em]">Alimentación <span className="text-[15px] font-medium text-ink3">· últimos 7 días</span></h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Media diaria" value={kcal7 !== null ? `${n0(kcal7)} kcal` : '—'} sub={target?.kcal ? `Objetivo: ${n0(target.kcal)}` : undefined} />
          <Stat label="Semana anterior" value={kcalPrev !== null ? `${n0(kcalPrev)} kcal` : '—'} sub={kcal7 !== null && kcalPrev !== null ? `${kcal7 >= kcalPrev ? '+' : '−'}${n0(Math.abs(kcal7 - kcalPrev))} kcal/día` : undefined} />
          <Stat label="Proteína media" value={avgOf(last7, 'protein') !== null ? `${n0(avgOf(last7, 'protein')!)} g` : '—'} sub={target?.protein ? `Objetivo: ${n0(target.protein)} g` : undefined} />
          <Stat label="Cerca del objetivo" value={near !== null ? `${near} de ${inRange.length}` : '—'} sub={near !== null ? 'días (±10 %) en el periodo' : 'Sin objetivo calórico'} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5" data-kcal-chart>
          <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><Flame size={18} style={{ color: 'rgb(var(--burn))' }} /> Calorías consumidas</h3>
          <Bars data={kcalSeries} unit="kcal" target={target?.kcal} targetLabel={target?.kcal ? 'Objetivo' : undefined} />
          <p className="mt-2 text-[12px] text-ink3">Suma de lo registrado y de las comidas marcadas como hechas.</p>
        </Card>
        <Card className="p-5" data-protein-chart>
          <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><span className="h-3 w-3 rounded-full bg-protein" /> Proteína por día</h3>
          <Bars data={protSeries} unit="g" target={target?.protein} targetLabel={target?.protein ? 'Objetivo' : undefined} />
        </Card>
      </div>

      <Card className="p-5" data-macros>
        <h3 className="flex items-center gap-2 text-[17px] font-bold"><PieChart size={18} /> Macronutrientes</h3>
        <p className="mb-4 mt-0.5 text-[13px] text-ink3">Media diaria del periodo</p>
        <div className="space-y-4">
          {macroRows.map((r) => {
            const pct = energy && r.v !== null ? Math.round(((r.v * r.kcalPer) / energy) * 100) : null;
            return (
              <div key={r.k}>
                <div className="mb-1.5 flex items-baseline justify-between text-[15px]">
                  <span className="font-semibold">{r.k}</span>
                  <span className="tabular text-ink2">
                    <span className={`font-bold ${r.txt}`}>{r.v !== null ? `${n0(r.v)} g` : '—'}</span>
                    {r.t ? ` / ${n0(r.t)} g` : ''}{pct !== null ? ` · ${pct} % de la energía` : ''}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface2">
                  <div className={`h-full rounded-full ${r.cls}`} style={{ width: `${Math.min(100, r.t && r.v !== null ? (r.v / r.t) * 100 : pct ?? 0)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="overflow-hidden p-0" data-food-history>
        <h3 className="flex items-center gap-2 px-5 pb-2 pt-5 text-[17px] font-bold"><History size={18} /> Historial de alimentación</h3>
        <ul className="divide-y divide-line/60">
          {history.map((d) => {
            const v = byDay.get(d)!;
            return (
              <li key={d}>
                <button type="button" onClick={() => navigate('hoy', { d })} className="flex w-full items-center gap-3 px-5 py-3 text-left hover:bg-surface2/50" data-history-day={d}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold first-letter:uppercase">{d === today ? 'Hoy' : formatLong(d)}</span>
                    <span className="tabular block text-[13px] text-ink2">
                      P {n0(v.c.protein)} g · H {n0(v.c.carbs)} g · G {n0(v.c.fat)} g · {v.meals + v.logs} {v.meals + v.logs === 1 ? 'registro' : 'registros'}
                    </span>
                  </span>
                  <span className="tabular shrink-0 text-[16px] font-bold">{n0(v.c.kcal)} <span className="text-[12px] font-semibold text-ink3">kcal</span></span>
                  <ChevronRight size={18} className="shrink-0 text-ink3" />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="px-5 pb-4 pt-2 text-[12px] text-ink3">Últimos días con registros. Toca un día para ver todo lo que comiste.</p>
      </Card>
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <p className="text-[13px] font-medium text-ink2">{label}</p>
      <p className="tabular text-[22px] font-bold leading-tight tracking-[-0.02em]">{value}</p>
      {sub && <p className="tabular text-[12px] text-ink3">{sub}</p>}
    </div>
  );
}
