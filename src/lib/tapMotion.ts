/**
 * Movimiento al tocar, igual en toda la app: el icono del botón pulsado da un pequeño rebote y las
 * opciones que se marcan (días, filtros, hábitos, series…) «saltan» al quedar marcadas.
 * Usa la propiedad `scale`, que se suma a `transform` sin pisar giros ni posiciones.
 */
const BOUNCE = 'cubic-bezier(.3,1.3,.5,1)';

export function startTapMotion() {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const isOn = (el: Element) => el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-checked') === 'true';
  const onClick = (e: MouseEvent) => {
    if (reduced?.matches || !(e.target instanceof Element)) return;
    const el = e.target.closest<HTMLElement>('button, a[href], [role="button"]');
    // la barra de pestañas y los grupos con lente ya tienen su propio movimiento
    if (!el?.animate || el.closest('[data-tabbar]') || el.matches('[data-lens-item]')) return;
    const icon = el.querySelector<SVGElement>('svg');
    if (icon && icon.clientWidth <= 32 && !icon.closest('.animate-spin')) {
      icon.animate([{ scale: 1 }, { scale: 0.78, offset: 0.25 }, { scale: 1.14, offset: 0.6 }, { scale: 1 }], { duration: 300, easing: 'ease-out' });
    }
    if (!el.hasAttribute('aria-pressed') && !el.hasAttribute('aria-checked')) return;
    const was = isOn(el);
    requestAnimationFrame(() => {
      if (!was && el.isConnected && isOn(el)) el.animate([{ scale: 0.94 }, { scale: 1.05, offset: 0.55 }, { scale: 1 }], { duration: 280, easing: BOUNCE });
    });
  };
  // en captura: antes de que React cambie el estado
  document.addEventListener('click', onClick, true);
  return () => document.removeEventListener('click', onClick, true);
}
