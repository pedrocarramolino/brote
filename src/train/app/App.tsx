import { useEffect } from 'react';
import { Dumbbell } from 'lucide-react';
import type { Settings } from '../db/types';
import { ConfirmProvider, cx } from '../ui/kit';
import { SettingsProvider, ToastProvider } from './context';
import { hrefOf, navigate, useRoute } from './router';
import { useQuery, useTick } from './hooks';
import { getActiveWorkout } from '../db/repo';
import { workoutDurationMs } from '../domain/metrics';
import { fmtDuration } from '../lib/dates';
import { Home } from '../screens/Home';
import { Train } from '../screens/Train';
import { WorkoutScreen } from '../screens/Workout';
import { WorkoutSummary } from '../screens/WorkoutSummary';
import { Routines } from '../screens/Routines';
import { RoutineDetail } from '../screens/RoutineDetail';
import { RoutineEditor } from '../screens/RoutineEditor';
import { Exercises, ExerciseDetail } from '../screens/Exercises';
import { Progress } from '../screens/Progress';
import { History, WorkoutDetail } from '../screens/History';
import { BodyWeightScreen } from '../screens/BodyWeight';
import { MeasurementsScreen } from '../screens/Measurements';
import { PhotosScreen } from '../screens/Photos';
import { Reviews, ReviewDetail, ReviewCompare } from '../screens/Reviews';
import { ReviewFlow } from '../screens/ReviewFlow';
import { Planner } from '../screens/Planner';
import { Profile, DataScreen, AboutScreen } from '../screens/Profile';
import { Generator } from '../screens/Generator';
import { ProgramDetail } from '../screens/Programs';
import { GuidedScreen } from '../screens/Guided';
import { ShareImportScreen } from '../screens/Share';

/** Subsecciones de Entreno (sustituyen a la barra inferior propia de DRAXIVO). */
const TABS = [
  { id: 'home', label: 'Resumen', path: '/' },
  { id: 'train', label: 'Entrenar', path: '/train' },
  { id: 'routines', label: 'Rutinas', path: '/routines' },
  { id: 'progress', label: 'Progreso', path: '/progress' },
  { id: 'profile', label: 'Ajustes', path: '/profile' },
] as const;

function tabFor(seg: string | undefined): string {
  switch (seg) {
    case undefined:
      return 'home';
    case 'train':
    case 'workout':
    case 'plan':
    case 'programs':
    case 'guided':
      return 'train';
    case 'routines':
    case 'exercises':
    case 'share':
      return 'routines';
    case 'progress':
    case 'history':
    case 'body':
    case 'reviews':
      return 'progress';
    case 'profile':
      return 'profile';
    default:
      return 'home';
  }
}

function Screen() {
  const { segments: s } = useRoute();
  const [a, b, c] = s;
  switch (a) {
    case undefined:
      return <Home />;
    case 'train':
      return <Train />;
    case 'workout':
      if (b && c === 'summary') return <WorkoutSummary id={b} />;
      return <WorkoutScreen />;
    case 'plan':
      return <Planner />;
    case 'programs':
      return <ProgramDetail id={b ?? ''} />;
    case 'share':
      return <ShareImportScreen />;
    case 'guided':
      return <GuidedScreen kind={b ?? ''} id={c ?? ''} />;
    case 'routines':
      if (!b) return <Routines />;
      if (b === 'new') return <RoutineEditor id={null} />;
      if (b === 'generate') return <Generator />;
      if (c === 'edit') return <RoutineEditor id={b} />;
      return <RoutineDetail id={b} />;
    case 'exercises':
      if (!b) return <Exercises />;
      return <ExerciseDetail id={b} />;
    case 'progress':
      return <Progress />;
    case 'history':
      if (!b) return <History />;
      if (c === 'edit') return <WorkoutScreen editId={b} />;
      return <WorkoutDetail id={b} />;
    case 'body':
      if (b === 'measurements') return <MeasurementsScreen />;
      if (b === 'photos') return <PhotosScreen />;
      return <BodyWeightScreen />;
    case 'reviews':
      if (!b) return <Reviews />;
      if (b === 'new') return <ReviewFlow id={null} />;
      if (b === 'compare') return <ReviewCompare />;
      if (c === 'edit') return <ReviewFlow id={b} />;
      return <ReviewDetail id={b} />;
    case 'profile':
      if (b === 'data') return <DataScreen />;
      if (b === 'about') return <AboutScreen />;
      return <Profile />;
    default:
      return <Home />;
  }
}

export function MiniWorkout({ onOpen }: { onOpen?: () => void }) {
  const active = useQuery(getActiveWorkout, ['workouts']);
  useTick(1000, !!active);
  if (!active) return null;
  return (
    <button
      className="mini-workout"
      data-mini-workout
      onClick={() => {
        onOpen?.();
        navigate('/workout');
      }}
      aria-label="Volver al entrenamiento en curso"
    >
      <Dumbbell size={20} />
      <span className="grow">
        <strong>{active.name}</strong>
        <small>{active.pausedAt ? 'En pausa · ' : 'En curso · '}{fmtDuration(workoutDurationMs(active))}</small>
      </span>
      <span className="strong">Continuar</span>
    </button>
  );
}

/** Pantallas a pantalla completa (sin pestañas): entrenamiento activo, sesión guiada y edición de una sesión. */
export function isFullscreen(segments: string[]): boolean {
  return segments[0] === 'workout' || segments[0] === 'guided' || (segments[0] === 'history' && segments[2] === 'edit');
}

function Shell() {
  const { segments, path } = useRoute();
  const tab = tabFor(segments[0]);
  const fullscreen = isFullscreen(segments);
  // Brote oculta su barra de pestañas mientras se entrena
  useEffect(() => {
    const root = document.documentElement;
    if (fullscreen) root.dataset.fullscreen = '1';
    else delete root.dataset.fullscreen;
    return () => {
      delete root.dataset.fullscreen;
    };
  }, [fullscreen]);
  return (
    <div className={cx('dx-shell', fullscreen && 'is-fullscreen')}>
      {!fullscreen && (
        <nav className="dx-subnav island page-island" aria-label="Secciones de Entreno" data-train-nav>
          <p className="eyebrow">Entreno</p>
          <div className="dx-subnav-row">
            {TABS.map((t) => (
              <a
                key={t.id}
                href={hrefOf(t.path)}
                className={cx('dx-subnav-chip', tab === t.id && 'active')}
                aria-current={tab === t.id ? 'page' : undefined}
                data-train-tab={t.id}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(t.path);
                }}
              >
                {t.label}
              </a>
            ))}
            <a className="dx-subnav-chip" href="#/actividad" data-train-tab="actividad">
              Actividad
            </a>
          </div>
        </nav>
      )}
      <div className="main no-tabs">
        <Screen key={path} />
      </div>
      {!fullscreen && <MiniWorkout />}
    </div>
  );
}

export function App({ initialSettings }: { initialSettings: Settings }) {
  return (
    <SettingsProvider initial={initialSettings}>
      <ToastProvider>
        <ConfirmProvider>
          <Shell />
        </ConfirmProvider>
      </ToastProvider>
    </SettingsProvider>
  );
}
