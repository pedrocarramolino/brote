// Integración Entreno ⇄ Brote: un solo peso corporal y los entrenamientos como actividad del día.
import { beforeEach, describe, expect, it } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { resetDBConnection } from '../db/database';
import * as repo from '../db/repo';
import { applyImport, exportBackup, planImport } from '../db/backup';
import { startSync, reconcileWorkouts, estimateTrainKcal, sessionId } from '../sync';
import type { AppData } from '../../types';
import type { Workout } from '../db/types';

function brote(): AppData {
  return { weights: [], sessions: [], burned: [] } as unknown as AppData;
}

const tick = () => new Promise((r) => setTimeout(r, 30));

let data: AppData;
let stop: (() => void) | null = null;
const mutate = (fn: (d: AppData) => void) => {
  const copy = structuredClone(data);
  fn(copy);
  data = copy;
};

beforeEach(async () => {
  stop?.();
  stop = null;
  await resetDBConnection();
  globalThis.indexedDB = new IDBFactory();
  data = brote();
});

function workout(id: string, date: string, minutes: number, status: Workout['status'] = 'completed'): Workout {
  const startedAt = new Date(`${date}T10:00:00`).getTime();
  return { id, routineId: null, routineName: null, name: `Pierna ${id}`, status, startedAt, endedAt: status === 'completed' ? startedAt + minutes * 60000 : null, pausedAt: null, pausedTotalMs: 0, date, exercises: [], notes: '', rest: null, planEntryId: null, createdAt: startedAt, updatedAt: startedAt };
}

describe('peso corporal compartido', () => {
  it('Entreno lee, guarda y borra en el registro de peso de Brote', async () => {
    data.weights.push({ id: 'w1', date: '2026-12-01', kg: 70 });
    stop = startSync(() => data, mutate);
    expect((await repo.listBodyWeights()).map((w) => w.weightKg)).toEqual([70]);
    const rec = await repo.saveBodyWeight({ date: '2026-12-02', time: '08:00', weightKg: 69.6, note: 'en ayunas' });
    expect(data.weights).toHaveLength(2);
    expect(data.weights.find((w) => w.id === rec.id)).toMatchObject({ kg: 69.6, time: '08:00', note: 'en ayunas' });
    await repo.saveBodyWeight({ ...rec, weightKg: 69.4 });
    expect(data.weights.find((w) => w.id === rec.id)?.kg).toBe(69.4);
    await repo.deleteBodyWeight('w1');
    expect(data.weights.map((w) => w.id)).toEqual([rec.id]);
    // nada queda en el almacén propio de Entreno
    const db = await (await import('../db/database')).getDB();
    expect(await db.count('bodyweights')).toBe(0);
  });

  it('al importar una copia de DRAXIVO los pesos pasan a Brote sin duplicados', async () => {
    // copia hecha en DRAXIVO (sin puente): dos pesos y un entrenamiento
    await repo.saveBodyWeight({ date: '2026-11-01', weightKg: 72 });
    await repo.saveBodyWeight({ date: '2026-11-08', weightKg: 71.5 });
    const w = await repo.startWorkout({});
    await repo.finishWorkout({ ...w });
    const file = JSON.stringify(await exportBackup({ includePhotos: false }));
    await resetDBConnection();
    globalThis.indexedDB = new IDBFactory();

    data.weights.push({ id: 'b1', date: '2026-11-01', kg: 72 }); // ya estaba en Brote
    stop = startSync(() => data, mutate);
    const plan = await planImport(file, { includeSettings: false });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    await applyImport(plan.plan, { includeSettings: false });
    expect(await repo.absorbImportedWeights()).toBe(1);
    expect(data.weights.map((x) => x.kg).sort()).toEqual([71.5, 72]);
    expect((await repo.listWorkouts()).length).toBe(1);
  });
});

describe('entrenamientos como actividad', () => {
  it('crea la sesión y la estimación de calorías, y las actualiza o retira', () => {
    data.weights.push({ id: 'w', date: '2026-12-01', kg: 80 });
    reconcileWorkouts(data, [workout('a', '2026-12-03', 60), workout('b', '2026-12-04', 30, 'active')]);
    expect(data.sessions).toEqual([expect.objectContaining({ id: sessionId('a'), date: '2026-12-03', type: 'gimnasio', minutes: 60, source: 'entreno' })]);
    // (3,5 − 1) MET × 80 kg × 1 h = 200 kcal
    expect(estimateTrainKcal(60, 80)).toBe(200);
    expect(data.burned).toEqual([expect.objectContaining({ id: sessionId('a'), kcal: 200, source: 'entreno' })]);

    // se edita la duración: se actualizan sesión y estimación
    reconcileWorkouts(data, [workout('a', '2026-12-03', 45)]);
    expect(data.sessions[0].minutes).toBe(45);
    expect(data.burned[0].kcal).toBe(150);

    // la persona borra la estimación: no se vuelve a crear
    data.burned = [];
    reconcileWorkouts(data, [workout('a', '2026-12-03', 45)]);
    expect(data.burned).toHaveLength(0);

    // se borra el entrenamiento: desaparece la sesión; las sesiones manuales se respetan
    data.sessions.push({ id: 'manual', date: '2026-12-03', type: 'general', title: 'Paseo', minutes: 40 });
    reconcileWorkouts(data, []);
    expect(data.sessions.map((s) => s.id)).toEqual(['manual']);
  });

  it('sin peso registrado no inventa calorías', () => {
    reconcileWorkouts(data, [workout('a', '2026-12-03', 60)]);
    expect(data.sessions).toHaveLength(1);
    expect(data.burned).toHaveLength(0);
  });

  it('al terminar un entrenamiento en Entreno aparece en Brote', async () => {
    stop = startSync(() => data, mutate);
    const w = await repo.startWorkout({});
    await tick();
    expect(data.sessions).toHaveLength(0); // en curso: todavía no cuenta
    await repo.finishWorkout(w);
    await tick();
    expect(data.sessions).toHaveLength(1);
    expect(data.sessions[0].source).toBe('entreno');
    await repo.deleteWorkout(w.id);
    await tick();
    expect(data.sessions).toHaveLength(0);
  });
});
