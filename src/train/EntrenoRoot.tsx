// Punto de entrada de la sección Entreno dentro de Brote (se carga bajo demanda).
// Abre la base de datos de entrenamiento (IndexedDB), aplica los ajustes y monta las pantallas.
import { useEffect, useRef, useState } from 'react';
import './styles.css';
import { App } from './app/App';
import { getDB } from './db/database';
import { getSettings, updateSettings } from './db/repo';
import { setTimezone } from './lib/dates';
import { setUnits } from './lib/units';
import type { Settings } from './db/types';
import { markTrainUsed } from './usage';
import { startSync } from './sync';
import { notify } from './db/database';
import { useStore } from '../store/AppStore';
import type { AppData } from '../types';

export interface EntrenoProfile {
  /** Nombre del perfil de Brote */
  name: string;
  /** Días con actividad en el plan semanal de Brote (para el objetivo de sesiones) */
  activeDays: number;
}

/** Primera vez: Entreno no muestra su propia bienvenida; toma el nombre y el objetivo de Brote. */
async function ensureOnboarded(s: Settings, profile: EntrenoProfile): Promise<Settings> {
  const patch: Partial<Settings> = {};
  if (!s.onboarded) {
    patch.onboarded = true;
    patch.weeklyGoal = Math.min(7, Math.max(1, profile.activeDays || 3));
  }
  if (profile.name && s.name !== profile.name) patch.name = profile.name;
  if (s.theme !== 'auto') patch.theme = 'auto';
  return Object.keys(patch).length ? updateSettings(patch) : s;
}

export default function EntrenoRoot({ profile }: { profile: EntrenoProfile }) {
  const [state, setState] = useState<{ settings: Settings } | { error: unknown } | null>(null);
  const { data, mutate } = useStore();
  const dataRef = useRef<AppData | null>(data);
  dataRef.current = data;
  // el peso de Brote es el de Entreno: si cambia fuera, Entreno vuelve a leerlo
  useEffect(() => {
    if (state && 'settings' in state) notify('bodyweights');
  }, [data?.weights, state]);
  useEffect(() => {
    if (!state || !('settings' in state)) return;
    return startSync(() => dataRef.current!, mutate);
  }, [state, mutate]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await getDB();
        const settings = await ensureOnboarded(await getSettings(), profile);
        setTimezone(settings.timezone);
        setUnits(settings.weightUnit, settings.lengthUnit);
        markTrainUsed();
        if (alive) setState({ settings });
      } catch (e) {
        console.error(e);
        if (alive) setState({ error: e });
      }
    })();
    return () => {
      alive = false;
    };
    // el perfil solo se toma al abrir la sección
  }, []);

  if (!state) return <div className="dx dx-root" aria-busy="true" />;
  if ('error' in state)
    return (
      <div className="dx dx-root">
        <div className="panel" role="alert">
          <h2 className="card-title">No se pudo abrir el almacenamiento de Entreno</h2>
          <p className="small muted mt">
            Los entrenamientos se guardan en este dispositivo (IndexedDB) y el navegador lo ha bloqueado. Puede pasar en modo privado o si el almacenamiento del sitio está desactivado.
          </p>
          <p className="tiny muted mt">Detalle: {state.error instanceof Error ? state.error.message : String(state.error)}</p>
          <button className="btn btn-primary btn-block mt" onClick={() => location.reload()}>
            Reintentar
          </button>
        </div>
      </div>
    );
  return (
    <div className="dx dx-root">
      <App initialSettings={state.settings} />
    </div>
  );
}
