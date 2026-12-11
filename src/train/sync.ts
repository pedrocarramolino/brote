// Sincronización entre Entreno y el resto de Brote.
//
// Peso corporal: un único registro (el de Brote). Entreno lo usa a través del puente (bridge.ts).
//
// Entrenamientos terminados → actividad de Brote:
//  - cada entrenamiento completado aparece como sesión de «Gimnasio» del día (id «dx-<id>»),
//    con su duración real; si se edita o se borra en Entreno, la sesión se actualiza o desaparece;
//  - la primera vez se añade también una estimación de calorías quemadas con actividad, si hay
//    un peso registrado: (MET − 1) × kg × horas, con MET 3,5 para entrenamiento de fuerza con
//    varios ejercicios de 8–15 repeticiones (Compendium of Physical Activities, código 02054).
//    Se resta 1 MET porque el gasto en reposo ya está en el cálculo de Brote. Se marca como
//    estimación y se puede borrar o cambiar como cualquier otro registro.
import type { AppData, WeightEntry } from '../types';
import type { BodyWeight, Workout } from './db/types';
import { setBridge } from './bridge';
import { subscribe, notify } from './db/database';
import { absorbImportedWeights, listWorkouts } from './db/repo';
import { workoutDurationMs } from './domain/metrics';
import { latestWeightKg } from '../services/burn';

type Mutate = (fn: (d: AppData) => void) => void;

export const TRAIN_MET = 3.5;
export const sessionId = (workoutId: string) => `dx-${workoutId}`;

export function toBodyWeight(w: WeightEntry): BodyWeight {
  return { id: w.id, date: w.date, time: w.time ?? null, weightKg: w.kg, note: w.note ?? '', createdAt: w.createdAt ?? 0, updatedAt: w.updatedAt ?? 0 };
}

/** Kilocalorías de actividad estimadas para un entrenamiento de fuerza (sin el gasto en reposo). */
export function estimateTrainKcal(minutes: number, kg: number): number {
  return Math.round((TRAIN_MET - 1) * kg * (minutes / 60));
}

/** Refleja en Brote los entrenamientos completados (crea, actualiza y retira sesiones). */
export function reconcileWorkouts(d: AppData, workouts: Workout[]) {
  const done = workouts.filter((w) => w.status === 'completed' && w.endedAt);
  const ids = new Set(done.map((w) => sessionId(w.id)));
  d.sessions = d.sessions.filter((s) => s.source !== 'entreno' || ids.has(s.id));
  d.burned = (d.burned ?? []).filter((b) => b.source !== 'entreno' || ids.has(b.id));
  for (const w of done) {
    const id = sessionId(w.id);
    const minutes = Math.max(1, Math.round(workoutDurationMs(w) / 60000));
    const s = d.sessions.find((x) => x.id === id);
    if (s) {
      s.date = w.date;
      s.title = w.name;
      s.minutes = minutes;
      const b = d.burned.find((x) => x.id === id);
      if (b) {
        const kg = latestWeightKg(d, w.date);
        b.date = w.date;
        if (kg) b.kcal = estimateTrainKcal(minutes, kg);
      }
      continue;
    }
    d.sessions.push({ id, date: w.date, type: 'gimnasio', title: w.name, minutes, source: 'entreno' });
    const kg = latestWeightKg(d, w.date);
    if (kg) {
      const kcal = estimateTrainKcal(minutes, kg);
      if (kcal > 0) d.burned.push({ id, date: w.date, kcal, note: `${w.name} (estimado)`, createdAt: new Date(w.endedAt!).toISOString(), source: 'entreno' });
    }
  }
}

/** Activa el puente y la sincronización. Devuelve la función para desactivarlos. */
export function startSync(getData: () => AppData, mutate: Mutate): () => void {
  setBridge({
    listWeights: () => getData().weights.map(toBodyWeight),
    saveWeight: (rec) =>
      mutate((d) => {
        const entry: WeightEntry = { id: rec.id, date: rec.date, kg: rec.weightKg, time: rec.time, note: rec.note || undefined, createdAt: rec.createdAt, updatedAt: rec.updatedAt };
        const i = d.weights.findIndex((w) => w.id === rec.id);
        if (i >= 0) d.weights[i] = { ...d.weights[i], ...entry, demo: undefined };
        else d.weights.push(entry);
      }),
    deleteWeight: (id) =>
      mutate((d) => {
        d.weights = d.weights.filter((w) => w.id !== id);
      }),
    importWeights: (recs) => {
      const have = new Set(getData().weights.map((w) => `${w.date}|${w.kg}`));
      const fresh = recs.filter((r) => !have.has(`${r.date}|${Math.round(r.weightKg * 100) / 100}`));
      if (fresh.length)
        mutate((d) => {
          for (const r of fresh) d.weights.push({ id: r.id, date: r.date, kg: Math.round(r.weightKg * 100) / 100, time: r.time, note: r.note || undefined, createdAt: r.createdAt, updatedAt: r.updatedAt });
        });
      return fresh.length;
    },
  });

  let alive = true;
  let lastSig = '';
  const run = async () => {
    const workouts = (await listWorkouts()).filter((w) => w.status === 'completed');
    const sig = workouts.map((w) => `${w.id}|${w.date}|${w.name}|${Math.round(workoutDurationMs(w) / 60000)}`).join(';');
    const brote = getData();
    const linked = brote.sessions.filter((x) => x.source === 'entreno').length;
    // sin cambios: no se reescribe nada (durante un entrenamiento se guarda a menudo)
    if (!alive || (sig === lastSig && linked === workouts.length)) return;
    lastSig = sig;
    mutate((d) => reconcileWorkouts(d, workouts));
  };
  absorbImportedWeights()
    .catch(() => 0)
    .then(run)
    .catch((e) => console.error('Entreno: sincronización', e));
  const unsub = subscribe((stores) => {
    if (stores.has('workouts')) run().catch((e) => console.error('Entreno: sincronización', e));
  });
  // Entreno vuelve a leer el peso cuando cambia en Brote
  notify('bodyweights');
  return () => {
    alive = false;
    unsub();
    setBridge(null);
  };
}
