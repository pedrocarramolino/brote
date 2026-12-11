import { AppShell } from './components/layout/AppShell';
import { lazy, Suspense, useEffect } from 'react';
import { hideSplash } from './lib/splash';
import { useStore } from './store/AppStore';
import { useHashRouter } from './lib/router';
import { TodayPage } from './pages/Today';
import { PlanPage } from './pages/Plan';
import { RecipesPage } from './pages/Recipes';
import { ProgressPage } from './pages/Progress';
import { ShoppingPage } from './pages/Shopping';
import { ProfilePage } from './pages/Profile';
import { ActivityPage } from './pages/Activity';
import { Onboarding } from './pages/Onboarding';
import { trainUsed } from './train/usage';

// Entreno (antes DRAXIVO) se carga solo cuando se abre o hay un entrenamiento que mostrar
const EntrenoRoot = lazy(() => import('./train/EntrenoRoot'));
const TrainMini = lazy(() => import('./train/TrainMini'));

export default function App() {
  const { data, ready, saveError, storageAvailable } = useStore();
  const { route, params } = useHashRouter();

  // la pantalla de carga (index.html) se retira cuando los datos están listos
  useEffect(() => {
    if (ready) hideSplash();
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
      {route === 'plan' && <PlanPage dateParam={params.get('d')} />}
      {route === 'progreso' && <ProgressPage />}
      {route === 'compra' && <ShoppingPage weekParam={params.get('w')} />}
      {route === 'perfil' && <ProfilePage section={params.get('s')} />}
      {route === 'actividad' && <ActivityPage weekParam={params.get('w')} />}
      {route === 'recetas' && <RecipesPage params={params} />}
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
