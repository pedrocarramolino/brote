import { AppShell } from './components/layout/AppShell';
import { lazy, Suspense, useEffect } from 'react';
import { hideSplash } from './lib/splash';
import { useStore } from './store/AppStore';
import { useHashRouter } from './lib/router';
import { TodayPage } from './pages/Today';
import { Onboarding } from './pages/Onboarding';
import { trainUsed } from './train/usage';

// Las secciones se cargan aparte (Inicio va en el paquete principal) y se precargan en cuanto el
// navegador queda libre, así la primera carga es más ligera y cambiar de pestaña sigue siendo inmediato.
const loaders = {
  plan: () => import('./pages/Plan'),
  recetas: () => import('./pages/Recipes'),
  progreso: () => import('./pages/Progress'),
  compra: () => import('./pages/Shopping'),
  perfil: () => import('./pages/Profile'),
  actividad: () => import('./pages/Activity'),
};
const PlanPage = lazy(() => loaders.plan().then((m) => ({ default: m.PlanPage })));
const RecipesPage = lazy(() => loaders.recetas().then((m) => ({ default: m.RecipesPage })));
const ProgressPage = lazy(() => loaders.progreso().then((m) => ({ default: m.ProgressPage })));
const ShoppingPage = lazy(() => loaders.compra().then((m) => ({ default: m.ShoppingPage })));
const ProfilePage = lazy(() => loaders.perfil().then((m) => ({ default: m.ProfilePage })));
const ActivityPage = lazy(() => loaders.actividad().then((m) => ({ default: m.ActivityPage })));

function preloadSections() {
  const idle = (cb: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200));
  idle(() => {
    for (const load of Object.values(loaders)) load().catch(() => {});
  });
}

// Entreno (antes DRAXIVO) se carga solo cuando se abre o hay un entrenamiento que mostrar
const EntrenoRoot = lazy(() => import('./train/EntrenoRoot'));
const TrainMini = lazy(() => import('./train/TrainMini'));

export default function App() {
  const { data, ready, saveError, storageAvailable } = useStore();
  const { route, params } = useHashRouter();

  // la pantalla de carga (index.html) se retira cuando los datos están listos
  useEffect(() => {
    if (ready) {
      hideSplash();
      preloadSections();
    }
  }, [ready]);

  // mientras carga, la pantalla de carga del index.html queda por encima
  if (!ready) return <div className="min-h-dvh" aria-busy="true" />;

  if (!data) return <Onboarding />;

  return (
    <AppShell route={route}>
      {(saveError || !storageAvailable) && (
        <div role="alert" className="mb-4 rounded-[14px] bg-danger/10 px-4 py-2.5 text-[14px] text-danger">
          {saveError ?? 'Este navegador no permite guardar datos (modo privado o almacenamiento bloqueado). Los cambios se perderán al cerrar la página.'}
        </div>
      )}
      {route === 'hoy' && <TodayPage dateParam={params.get('d')} />}
      <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
      {route === 'plan' && <PlanPage dateParam={params.get('d')} />}
      {route === 'progreso' && <ProgressPage />}
      {route === 'compra' && <ShoppingPage weekParam={params.get('w')} />}
      {route === 'perfil' && <ProfilePage section={params.get('s')} />}
      {route === 'actividad' && <ActivityPage weekParam={params.get('w')} />}
      {route === 'recetas' && <RecipesPage params={params} />}
      </Suspense>
      {route === 'entreno' && (
        <Suspense fallback={<div className="min-h-[60vh]" aria-busy="true" />}>
          <EntrenoRoot profile={{ name: data.profile.name ?? '', activeDays: data.activityPlan.filter((d) => d.type !== 'descanso').length }} />
        </Suspense>
      )}
      {route !== 'entreno' && trainUsed() && (
        <Suspense fallback={null}>
          <TrainMini />
        </Suspense>
      )}
    </AppShell>
  );
}
