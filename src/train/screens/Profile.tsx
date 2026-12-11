import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, CalendarDays, ChartNoAxesColumnIncreasing, ClipboardCheck, Download, Globe, Info, Ruler, Scale as ScaleIcon, Settings, ShieldCheck, Smartphone, Target, Timer, Trash2, Upload} from 'lucide-react';
import { useSettings, useToast } from '../app/context';
import { navigate } from '../app/router';
import { isStandalone } from '../app/pwa';
import { notifyState, requestNotifyPermission, showRestNotification } from '../app/notify';
import { ensurePushSubscription } from '../app/push';
import { applyImport, downloadText, exportBackup, exportCSV, planImport, type ImportPlan } from '../db/backup';
import { requestPersistentStorage, storageEstimate } from '../db/database';
import { absorbImportedWeights, wipeAllData } from '../db/repo';
import { fmtSeconds, today, WEEKDAYS, WEEKDAYS_ABBR } from '../lib/dates';
import { fmtWeight } from '../lib/units';
import { GOALS } from '../lib/labels';
import { Button, Field, IconButton, List, LogoMark, Page, PickerRow, Row, Section, Segmented, Sheet, Toggle, cx, useConfirm } from '../ui/kit';

export function Profile() {
  const { settings: s, update } = useSettings();
  const toast = useToast();
  const [perm, setPerm] = useState(notifyState);
  const toggleNotify = async (on: boolean) => {
    if (!on) return update({ restNotify: false });
    const p = notifyState() === 'granted' ? 'granted' : await requestNotifyPermission();
    setPerm(p);
    if (p === 'granted') {
      update({ restNotify: true });
      ensurePushSubscription();
      showRestNotification('Así te avisaremos cuando termine el descanso.');
    } else if (p === 'unsupported') toast('Este navegador no admite notificaciones. En iPhone, añade Brote a la pantalla de inicio.', { tone: 'error' });
    else toast('Permiso de notificaciones denegado. Actívalo en los ajustes del navegador o del sistema.', { tone: 'error' });
  };
  const notifyHint =
    perm === 'unsupported'
      ? 'No disponible en este navegador. En iPhone, instala la app en la pantalla de inicio.'
      : perm === 'denied'
        ? 'Permiso denegado: actívalo en los ajustes del sistema para Brote.'
        : 'Aviso del sistema aunque estés en otra app o con la pantalla bloqueada.';
  const [daysOpen, setDaysOpen] = useState(false);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const zones = (() => {
    try {
      return (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [s.timezone];
    } catch {
      return [s.timezone];
    }
  })();
  const days = s.trainingDays.length ? s.trainingDays.map((d) => WEEKDAYS_ABBR[d]).join(', ') : 'Sin definir';

  return (
    <Page
      title="Ajustes"
      actions={
        <IconButton label="Datos y copias de seguridad" onClick={() => navigate('/profile/data')}>
          <Settings size={24} />
        </IconButton>
      }
    >
      <Section>
        <List>
          <PickerRow icon={<Target size={20} />} title="Objetivo" value={s.goal} onChange={(v) => update({ goal: v })} options={[{ value: '', label: 'Sin especificar' }, ...GOALS.map((g) => ({ value: g, label: g }))]} />
          <PickerRow
            icon={<ChartNoAxesColumnIncreasing size={20} />}
            title="Experiencia"
            value={s.experience}
            onChange={(v) => update({ experience: v })}
            options={[
              { value: '', label: 'Sin especificar' },
              { value: 'principiante', label: 'Principiante' },
              { value: 'intermedio', label: 'Intermedio' },
              { value: 'avanzado', label: 'Avanzado' },
            ]}
          />
          <Row icon={<CalendarDays size={20} />} title="Días de entrenamiento" value={days} onClick={() => setDaysOpen(true)} />
          <PickerRow
            icon={<CalendarCheck size={20} />}
            title="Objetivo semanal"
            value={String(s.weeklyGoal)}
            onChange={(v) => update({ weeklyGoal: Number(v) })}
            options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'sesión' : 'sesiones'}` }))}
          />
        </List>
      </Section>

      <Section>
        <List>
          <Row icon={<ScaleIcon size={20} />} title="Peso objetivo" value={s.weightGoalKg != null ? fmtWeight(s.weightGoalKg) : s.weightGoalType ? { perder: 'Perder', ganar: 'Ganar', mantener: 'Mantener' }[s.weightGoalType] : 'Opcional'} onClick={() => navigate('/body/weight')} />
          <Row icon={<Ruler size={20} />} title="Unidades" value={`${s.weightUnit}, ${s.lengthUnit}`} onClick={() => setUnitsOpen(true)} />
          <PickerRow icon={<Globe size={20} />} title="Zona horaria" value={s.timezone} onChange={(v) => update({ timezone: v })} options={[...new Set([s.timezone, ...zones])].map((z) => ({ value: z, label: z }))} />
        </List>
      </Section>

      <Section title="Entrenamiento">
        <List>
          <PickerRow
            icon={<Timer size={20} />}
            title="Descanso predeterminado"
            value={String(s.defaultRestSec)}
            onChange={(v) => update({ defaultRestSec: Number(v) })}
            options={[30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((x) => ({ value: String(x), label: fmtSeconds(x) }))}
          />
          <Toggle checked={s.autoStartRest} onChange={(v) => update({ autoStartRest: v })} label="Iniciar descanso al completar una serie" />
          <Toggle checked={s.restSound} onChange={(v) => update({ restSound: v })} label="Sonido al terminar el descanso" description="Sólo con la app abierta en pantalla." />
          <Toggle checked={s.restNotify && perm === 'granted'} onChange={toggleNotify} label="Notificación al terminar el descanso" description={notifyHint} />
          <Toggle checked={s.restVibration} onChange={(v) => update({ restVibration: v })} label="Vibración al terminar el descanso" description="No disponible en iPhone (Safari no permite vibrar)." />
        </List>
      </Section>

      <Section title="Revisión semanal" footer="De viernes a domingo se revisa la semana en curso; de lunes a jueves, la semana anterior.">
        <List>
          <Toggle checked={s.reviewEnabled} onChange={(v) => update({ reviewEnabled: v })} label="Recordar la revisión en Inicio" description="Nunca bloquea el entrenamiento y se puede posponer." />
          <PickerRow icon={<ClipboardCheck size={20} />} title="Día de revisión" value={String(s.reviewDay)} onChange={(v) => update({ reviewDay: Number(v) })} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d[0].toUpperCase() + d.slice(1) }))} />
        </List>
      </Section>

      <Section title="Datos y privacidad">
        <List>
          <Row icon={<Download size={20} />} title="Exportar datos" onClick={() => navigate('/profile/data')} />
          <Row icon={<Upload size={20} />} title="Importar datos" onClick={() => navigate('/profile/data')} />
          <Row icon={<Trash2 size={20} />} title="Eliminar datos" onClick={() => navigate('/profile/data')} />
          <Row icon={<ShieldCheck size={20} />} title="Privacidad y almacenamiento" onClick={() => navigate('/profile/about')} />
        </List>
      </Section>

      <p className="tiny muted mt-lg" style={{ textAlign: 'center' }}>
        Tu nombre, el peso y la actividad diaria se comparten con el resto de Brote.
      </p>

      <Sheet open={daysOpen} onClose={() => setDaysOpen(false)} title="Días de entrenamiento">
        <p className="small muted">Elige los días en los que sueles entrenar. Sólo se usa como referencia en la planificación.</p>
        <div className="chips chips-wrap mt">
          {WEEKDAYS.map((d, i) => {
            const on = s.trainingDays.includes(i);
            return (
              <button key={d} className={cx('chip', on && 'active')} aria-pressed={on} onClick={() => update({ trainingDays: on ? s.trainingDays.filter((x) => x !== i) : [...s.trainingDays, i].sort() })}>
                {d[0].toUpperCase() + d.slice(1)}
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={unitsOpen} onClose={() => setUnitsOpen(false)} title="Unidades">
        <Field label="Peso">
          <Segmented label="Unidad de peso" value={s.weightUnit} onChange={(v) => update({ weightUnit: v })} options={[{ value: 'kg', label: 'Kilogramos' }, { value: 'lb', label: 'Libras' }]} />
        </Field>
        <Field label="Longitud">
          <Segmented label="Unidad de longitud" value={s.lengthUnit} onChange={(v) => update({ lengthUnit: v })} options={[{ value: 'cm', label: 'Centímetros' }, { value: 'in', label: 'Pulgadas' }]} />
        </Field>
        <p className="small muted">Los datos se guardan siempre en kg y cm; sólo cambia cómo se muestran.</p>
      </Sheet>
    </Page>
  );
}

const CSV_KINDS = [
  ['workouts', 'Entrenamientos'],
  ['sets', 'Series'],
  ['routines', 'Rutinas'],
  ['exercises', 'Ejercicios'],
  ['bodyweights', 'Peso corporal'],
  ['measurements', 'Medidas'],
  ['reviews', 'Revisiones'],
  ['settings', 'Configuración'],
] as const;

const STORE_LABELS: Record<string, string> = {
  settings: 'Configuración',
  exercises: 'Ejercicios',
  folders: 'Carpetas',
  routines: 'Rutinas',
  workouts: 'Entrenamientos',
  bodyweights: 'Registros de peso',
  measurements: 'Medidas',
  photos: 'Fotos',
  plan: 'Planificación',
  weekgoals: 'Objetivos semanales',
  reviews: 'Revisiones',
};

export function DataScreen() {
  const toast = useToast();
  const confirm = useConfirm();
  const [photos, setPhotos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [includeSettings, setIncludeSettings] = useState(false);
  const fileText = useRef('');
  const fileRef = useRef<HTMLInputElement>(null);

  const exportJson = async () => {
    setBusy(true);
    try {
      const data = await exportBackup({ includePhotos: photos });
      downloadText(`brote-entreno-copia-${today()}.json`, JSON.stringify(data), 'application/json');
      toast('Copia de seguridad descargada');
    } catch (e) {
      toast(`Error al exportar: ${(e as Error).message}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const analyze = async (text: string, incl: boolean) => {
    const res = await planImport(text, { includeSettings: incl });
    if (res.ok) {
      setPlan(res.plan);
      setErrors([]);
    } else {
      setPlan(null);
      setErrors(res.errors);
    }
  };

  return (
    <Page title="Datos de entreno" back="/profile" backLabel="Ajustes">
      <div className="callout callout-neutral" data-import-hint>
        <Info size={18} />
        <span>¿Venías de DRAXIVO? Abre DRAXIVO, descarga tu copia (Perfil → Datos → Descargar copia) e impórtala aquí: rutinas, entrenamientos, medidas y revisiones pasan a Brote y tus pesos se suman a tu registro de peso sin duplicados.</span>
      </div>
      <div className="callout callout-neutral mt">
        <Info size={18} />
        <span>Tus datos sólo existen en este navegador. Si borras los datos del sitio, desinstalas la app o el sistema libera espacio, podrías perderlos. Haz copias de seguridad periódicas.</span>
      </div>

      <Section title="Copia de seguridad de entreno (JSON)" footer="Incluye rutinas, ejercicios, entrenamientos, peso, medidas, planificación, revisiones y configuración de Entreno. Las comidas y recetas tienen su propia copia en Perfil.">
        <List>
          <Toggle checked={photos} onChange={setPhotos} label="Incluir fotos de progreso" description="El archivo será más grande. Guárdalo en un lugar privado." />
        </List>
        <Button variant="primary" block className="mt" icon={<Download size={18} />} onClick={exportJson} disabled={busy}>
          {busy ? 'Preparando…' : 'Descargar copia'}
        </Button>
      </Section>

      <Section title="Exportar a CSV" footer="Archivos compatibles con Excel, Numbers o Google Sheets. Pesos en kg.">
        <List>
          {CSV_KINDS.map(([k, label]) => (
            <Row
              key={k}
              icon={<Download size={18} />}
              title={label}
              onClick={async () => {
                const csv = await exportCSV(k);
                downloadText(`brote-entreno-${k}-${today()}.csv`, csv, 'text/csv;charset=utf-8');
              }}
            />
          ))}
        </List>
      </Section>

      <Section title="Importar copia" footer="Se valida el archivo antes de importar. No se borra nada: los registros nuevos se añaden y los existentes sólo se actualizan si la copia es más reciente.">
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            fileText.current = await f.text();
            await analyze(fileText.current, includeSettings);
          }}
        />
        <Button block icon={<Upload size={18} />} onClick={() => fileRef.current?.click()}>
          Seleccionar archivo JSON
        </Button>
        {errors.length > 0 && (
          <div className="panel mt">
            <strong className="text-danger">No se puede importar</strong>
            <ul className="bullets small">
              {errors.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Borrar datos de entreno" footer="Solo borra lo de Entreno. Tu peso, tus comidas y el resto de Brote se mantienen.">
        <Button
          variant="danger"
          block
          onClick={async () => {
            if (!(await confirm({ title: '¿Borrar todos los datos?', message: 'Se eliminarán rutinas, entrenamientos, medidas, fotos, revisiones y ajustes de Entreno de este dispositivo. Tu peso y el resto de Brote no se tocan. No se puede deshacer. Exporta una copia antes si la necesitas.', confirmLabel: 'Continuar', destructive: true }))) return;
            if (!(await confirm({ title: 'Confirmación final', message: 'Esta acción es definitiva.', confirmLabel: 'Borrar todo', destructive: true }))) return;
            await wipeAllData();
            toast('Datos eliminados');
            navigate('/', { replace: true });
          }}
        >
          Borrar datos de entreno
        </Button>
      </Section>

      <Sheet
        open={!!plan}
        onClose={() => setPlan(null)}
        title="Revisar importación"
        footer={
          <>
            <Button onClick={() => setPlan(null)}>Cancelar</Button>
            <Button
              variant="primary"
              disabled={!plan?.total || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await applyImport(plan!, { includeSettings });
                  const moved = await absorbImportedWeights();
                  toast(`Importación completada: ${plan!.total} registros${moved ? ` (${moved} de peso pasan a tu registro de Brote)` : ''}`);
                  setPlan(null);
                } catch (e) {
                  toast(`La importación falló y no se ha modificado nada: ${(e as Error).message}`, { tone: 'error', duration: 8000 });
                } finally {
                  setBusy(false);
                }
              }}
            >
              Importar {plan?.total ?? 0}
            </Button>
          </>
        }
      >
        {plan && (
          <>
            <p className="small muted">Copia exportada el {new Date(plan.file.exportedAt).toLocaleString('es-ES')}.</p>
            <List className="mt">
              <Toggle
                checked={includeSettings}
                onChange={async (v) => {
                  setIncludeSettings(v);
                  await analyze(fileText.current, v);
                }}
                label="Importar también la configuración"
              />
            </List>
            <List className="mt">
              {Object.entries(plan.counts)
                .filter(([, c]) => c.add + c.update + c.skip > 0)
                .map(([k, c]) => (
                  <Row key={k} title={STORE_LABELS[k] ?? k} value={`${c.add} nuevos · ${c.update} act. · ${c.skip} omitidos`} />
                ))}
            </List>
            {!plan.total && <p className="small muted mt">No hay datos nuevos que importar.</p>}
          </>
        )}
      </Sheet>
    </Page>
  );
}

export function AboutScreen() {
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    storageEstimate().then(setEst);
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);
  const mb = (b: number) => `${(b / 1024 / 1024).toFixed(b > 100 * 1024 * 1024 ? 0 : 1)} MB`;
  return (
    <Page title="Privacidad" back="/profile" backLabel="Perfil">
      <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
        <LogoMark size={64} />
        <h2 style={{ marginTop: 10, letterSpacing: '0.14em', fontSize: 18 }}>BROTE · ENTRENO</h2>
        <p className="small muted">Antes DRAXIVO 2.0</p>
      </div>
      <Section title="Privacidad">
        <div className="panel stack small">
          <p>Brote funciona sin cuenta. Todos tus datos —incluidas las fotos y las medidas corporales— se guardan sólo en este dispositivo, dentro del almacenamiento del navegador (IndexedDB).</p>
          <p>La aplicación no usa analítica, publicidad ni rastreadores. Sólo salen del dispositivo los archivos que tú exportas, los enlaces de rutinas que decides compartir y, si activas los avisos push del descanso, la dirección de aviso de tu dispositivo y la hora de fin del descanso (el servidor no guarda nada).</p>
          <p>No hay sincronización entre dispositivos. Para pasar tus datos a otro dispositivo, exporta una copia JSON e impórtala allí.</p>
        </div>
      </Section>
      <Section title="Almacenamiento">
        <List>
          <Row title="Espacio usado" value={est ? mb(est.usage) : 'No disponible'} />
          <Row title="Espacio disponible estimado" value={est && est.quota ? mb(est.quota) : 'No disponible'} />
          <Row title="Almacenamiento persistente" value={persisted == null ? 'No disponible' : persisted ? 'Concedido' : 'No concedido'} />
        </List>
        {persisted === false && (
          <Button
            variant="tinted"
            block
            className="mt"
            onClick={async () => {
              setPersisted(await requestPersistentStorage());
            }}
          >
            Solicitar almacenamiento persistente
          </Button>
        )}
        <p className="section-footer">Sin límites artificiales: el único límite es el espacio que el navegador concede a la app en este dispositivo.</p>
      </Section>
      <Section title="Instalar en iPhone o iPad">
        <div className="panel stack small">
          <p>
            <Smartphone size={16} style={{ verticalAlign: '-3px' }} /> {isStandalone() ? 'Estás usando Brote instalada.' : 'En Safari, pulsa Compartir → «Añadir a pantalla de inicio».'}
          </p>
          <p>Limitaciones de iOS: Safari puede borrar los datos de sitios web no instalados que no se usen durante semanas; instalar la app en la pantalla de inicio reduce ese riesgo. Los avisos del descanso sólo suenan con la app abierta en pantalla. El tiempo restante se recalcula siempre al volver a la app.</p>
                  </div>
      </Section>
      <Section title="Aviso">
        <div className="panel small">Entreno es una herramienta de registro. Las estimaciones (como el 1RM) y sugerencias son orientativas y no constituyen consejo médico ni garantizan resultados.</div>
      </Section>
    </Page>
  );
}
