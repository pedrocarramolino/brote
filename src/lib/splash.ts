/**
 * Pantalla de carga (index.html): un brote que crece en el logo. Se ve antes de que llegue el
 * JavaScript y se retira con un fundido cuando la app está lista, esperando a que termine de
 * crecer (≈ 2,6 s desde que se abrió la página) para que no se corte a medias.
 */
const MIN_VISIBLE_MS = 2600;

export function hideSplash(): void {
  const el = document.getElementById('splash');
  if (!el || el.dataset.hiding) return;
  el.dataset.hiding = '1';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wait = Math.max(0, (reduced ? 600 : MIN_VISIBLE_MS) - performance.now());
  window.setTimeout(() => {
    el.classList.add('splash-out');
    // se quita del DOM al acabar el fundido (y por si acaso, aunque no llegue el evento)
    const remove = () => el.remove();
    el.addEventListener('transitionend', remove, { once: true });
    window.setTimeout(remove, 600);
  }, wait);
}
