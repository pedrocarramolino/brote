import { useEffect, useRef, type ReactNode } from 'react';
import { Activity, CalendarDays, ChartLine, ChefHat, Dumbbell, House, ShoppingBasket, UserRound, type LucideIcon } from 'lucide-react';
import { navigate, tabOf, type Route } from '../../lib/router';
import { useSwipeTabs } from '../../hooks/useSwipeTabs';
import { cx } from '../ui/primitives';
import { useStore } from '../../store/AppStore';
import { Logo } from './Logo';
import { CompactBar, type CompactDrip } from './CompactBar';

const PRIMARY: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'hoy', label: 'Inicio', icon: House },
  { route: 'recetas', label: 'Cocina', icon: ChefHat },
  { route: 'entreno', label: 'Entreno', icon: Dumbbell },
  { route: 'progreso', label: 'Progreso', icon: ChartLine },
  { route: 'perfil', label: 'Perfil', icon: UserRound },
];

const SECONDARY: { route: Route; label: string; icon: LucideIcon }[] = [
  { route: 'plan', label: 'Menú semanal', icon: CalendarDays },
  { route: 'compra', label: 'Lista de la compra', icon: ShoppingBasket },
  { route: 'actividad', label: 'Actividad física', icon: Activity },
];

/** En móvil, el menú y la compra cuelgan de Cocina y la actividad de Entreno. */
const tabFor = tabOf;

export function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { data } = useStore();
  const mainRef = useRef<HTMLElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useSwipeTabs(mainRef, pageRef, route);
  // color propio de la sección (ver index.css: [data-mode])
  useEffect(() => {
    document.documentElement.dataset.mode = tabFor(route);
  }, [route]);
  // la isla de la hora lleva sombra solo cuando ya hay contenido pasando por debajo
  const capRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cap = capRef.current;
    if (!cap) return;
    let raf = 0;
    let on = false;
    const update = () => {
      raf = 0;
      const head = document.querySelector<HTMLElement>('[data-page-island], .page-island');
      const next = head ? head.getBoundingClientRect().bottom < cap.offsetHeight + 8 : window.scrollY > 4;
      if (next !== on) {
        on = next;
        cap.dataset.on = on ? '1' : '';
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [route]);
  return (
    <div className="min-h-dvh lg:flex">
      {/* Barra lateral (escritorio y iPad horizontal) */}
      <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line/70 bg-surface/60 px-3 pb-4 pt-6 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-3">
          <Logo size={30} />
          <span className="text-[19px] font-bold tracking-tight">Brote</span>
        </div>
        <nav aria-label="Secciones principales" className="flex flex-col gap-0.5">
          {PRIMARY.map((item) => (
            <SideLink key={item.route} {...item} active={route === item.route} />
          ))}
        </nav>
        <p className="mb-1 mt-6 px-3 text-[12px] font-semibold uppercase tracking-wide text-ink3">Más</p>
        <nav aria-label="Secciones secundarias" className="flex flex-col gap-0.5">
          {SECONDARY.map((item) => (
            <SideLink key={item.route} {...item} active={route === item.route} />
          ))}
        </nav>
        <div className="mt-auto px-3 text-[12px] leading-relaxed text-ink3">
          {data?.isDemo ? 'Datos de demostración' : 'Datos guardados en este navegador'}
          <br />
          Brote no sustituye a un dietista-nutricionista.
        </div>
      </aside>

      <main ref={mainRef} id="contenido" className="min-w-0 flex-1 touch-pan-y pb-[calc(100px+env(safe-area-inset-bottom))] lg:pb-10">
        <div ref={pageRef} key={route} className="anim-page mx-auto w-full min-w-0 max-w-[1120px] pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] pt-[max(16px,env(safe-area-inset-top))] sm:pl-[max(24px,env(safe-area-inset-left))] sm:pr-[max(24px,env(safe-area-inset-right))] lg:px-10 lg:pt-8">
          {children}
        </div>
      </main>

      {/* Barra de pestañas (móvil y tableta vertical) */}

      {/* Isla fija detrás de la hora y la isla dinámica: del color de la cabecera, así el contenido
          pasa por debajo limpio al bajar (sin el degradado de iOS sobre el lienzo) */}
      <div ref={capRef} className="status-cap" aria-hidden="true" data-status-cap />
      <nav aria-label="Secciones principales" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pl-[max(12px,env(safe-area-inset-left))] pr-[max(12px,env(safe-area-inset-right))] lg:hidden" data-tabbar>
        <ul className="material-bar relative mx-auto flex max-w-md items-stretch gap-1 overflow-hidden rounded-[30px] p-1.5 shadow-float ring-1 ring-white/[0.08]">
          {PRIMARY.map(({ route: r, label, icon: Icon }) => {
            const active = tabFor(route) === r;
            return (
              <li key={r} className="flex-1">
                <a
                  href={`#/${r}`}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'press flex h-[52px] flex-col items-center justify-center gap-[3px] rounded-[24px] text-[11px] font-semibold tracking-[-0.01em] transition-colors',
                    active ? 'bg-surface text-ink' : 'text-white/60 hover:text-white/80 contrast-more:text-white/90',
                  )}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(r);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  <Icon size={22} strokeWidth={active ? 2.3 : 1.9} />
                  <span>{label}</span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function SideLink({ route, label, icon: Icon, active }: { route: Route; label: string; icon: LucideIcon; active: boolean }) {
  return (
    <a
      href={`#/${route}`}
      aria-current={active ? 'page' : undefined}
      onClick={(e) => {
        e.preventDefault();
        navigate(route);
        window.scrollTo({ top: 0 });
      }}
      className={cx(
        'flex h-10 items-center gap-3 rounded-[10px] px-3 text-[15px] font-medium transition-colors',
        active ? 'bg-accentSoft text-accent-deep' : 'text-ink2 hover:bg-surface2 hover:text-ink',
      )}
    >
      <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
      {label}
    </a>
  );
}

export function PageHeader({ title, accent, subtitle, actions, eyebrow, kicker, children, compact, drip }: { title: string; accent?: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; kicker?: ReactNode; children?: ReactNode; /** controles de la barra compacta al bajar */ compact?: ReactNode; /** dato que «gotea» de la barra compacta */ drip?: CompactDrip | null }) {
  const headRef = useRef<HTMLElement>(null);
  return (
    <header ref={headRef} className="island page-island" data-page-island>
      <div className="head-fade flex items-end justify-between gap-3 pt-1">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-[14px] font-semibold text-ink3">{eyebrow}</div>}
        {kicker && <p className="eyebrow mb-1.5">{kicker}</p>}
        <h1 className="text-balance break-words text-[32px] font-bold leading-[1.08] tracking-[-0.03em] sm:text-[36px] lg:text-[32px]">{title}{accent && <> <span className="serif-accent">{accent}</span></>}</h1>
        {subtitle && <div className="mt-1 text-[15px] text-ink2">{subtitle}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
      <CompactBar headRef={headRef} title={accent ? `${title} ${accent}` : title} drip={drip}>{compact}</CompactBar>
    </header>
  );
}
