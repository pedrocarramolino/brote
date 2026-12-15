// Convierte los estilos originales de la sección Entreno (procedentes de DRAXIVO)
// en estilos acotados a `.dx`, para que no choquen con los de Brote:
//  - las variables pasan a llamarse --dx-* (Brote ya usa --bg, --surface, --warn…);
//  - cada selector se limita a `.dx …` (las hojas y diálogos se pintan dentro de un `.dx`);
//  - los colores base salen de los tokens de Brote, así siguen su modo claro/oscuro
//    y el color propio de la sección; las ilustraciones conservan su paleta.
// Uso: node scripts/train-css.mjs  (lee src/train/styles.src.css y escribe src/train/styles.css)
import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';

const SRC = 'src/train/styles.src.css';
const OUT = 'src/train/styles.css';
const css = readFileSync(SRC, 'utf8');

// Variables que toman su valor de Brote (se quitan de los bloques originales).
const MAPPED = {
  bg: 'rgb(var(--bg))',
  'bg-outer': 'transparent',
  surface: 'rgb(var(--surface))',
  'surface-2': 'rgb(var(--surface-2))',
  'surface-3': 'rgb(var(--line))',
  'surface-elev': 'rgb(var(--surface))',
  text: 'rgb(var(--ink))',
  'text-2': 'rgb(var(--ink-2))',
  'text-3': 'rgb(var(--ink-3))',
  sep: 'rgb(var(--line))',
  border: 'rgb(var(--line))',
  blue: 'rgb(var(--accent))',
  'blue-soft': 'rgb(var(--accent-soft))',
  'blue-ink': 'rgb(var(--accent-deep))',
  'primary-bg': 'rgb(var(--accent))',
  'primary-text': 'rgb(var(--accent-ink))',
  danger: 'rgb(var(--danger))',
  warn: 'rgb(var(--warn))',
  success: 'rgb(var(--accent-deep))',
  'chart-faint': 'rgb(var(--accent) / 0.28)',
  'chart-area': 'rgb(var(--accent) / 0.12)',
  'logo-tile': 'rgb(var(--accent))',
  'fig-hl': 'rgb(var(--accent))',
  shadow: '0 1px 2px rgb(20 28 22 / 0.04), 0 12px 32px -16px rgb(20 28 22 / 0.16)',
  radius: '22px',
  'radius-sm': '14px',
  'tabbar-h': '76px',
  'app-w': '640px',
  'safe-top': '0px',
  font: 'inherit',
};

const vars = new Set();
postcss.parse(css).walkDecls((d) => {
  if (d.prop.startsWith('--')) vars.add(d.prop.slice(2));
});
const rename = (s) => s.replace(/var\(--([a-z0-9-]+)/g, (m, n) => (vars.has(n) ? `var(--dx-${n}` : m));

const isRootSel = (s) => /^:root/.test(s);
function scope(sel) {
  sel = sel.trim();
  if (/^(html|body)\b/.test(sel) && !/^body\.sheet-open/.test(sel)) return null;
  if (/^body\.sheet-open/.test(sel)) return sel;
  if (isRootSel(sel)) {
    const m = sel.match(/^(:root(?:\[[^\]]+\]|:not\([^)]*\))*)(.*)$/);
    const [, root, rest] = m;
    return root === ':root' ? `.dx${rest}` : `${root} .dx${rest}`;
  }
  return `.dx ${sel}`;
}

const root = postcss.parse(css);
root.walkRules((rule) => {
  if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
  const sels = rule.selectors.map(scope).filter(Boolean);
  if (!sels.length) return rule.remove();
  rule.selectors = sels;
  // quita las variables que ahora vienen de Brote
  rule.walkDecls((d) => {
    if (d.prop.startsWith('--') && MAPPED[d.prop.slice(2)] !== undefined) d.remove();
  });
  if (!rule.nodes.length) rule.remove();
});
root.walkAtRules('media', (at) => {
  if (!at.nodes?.length) at.remove();
});
root.walkDecls((d) => {
  if (d.prop.startsWith('--') && vars.has(d.prop.slice(2))) d.prop = `--dx-${d.prop.slice(2)}`;
  d.value = rename(d.value);
});

const mapped = Object.entries(MAPPED)
  .map(([k, v]) => `  --dx-${k}: ${v};`)
  .join('\n');
const head = `/* GENERADO por scripts/train-css.mjs a partir de styles.src.css: no editar a mano. */
.dx {
${mapped}
  color: var(--dx-text);
  font-size: 16px;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
`;

// Ajustes para convivir con el marco de Brote (cabecera, márgenes y barra flotante).
const tail = `
/* --- Integración en Brote --- */
.dx-root { max-width: 640px; margin: 0 auto; }
.dx .dx-subnav { margin-bottom: 18px; }
.dx .dx-subnav .eyebrow { margin-bottom: 8px; }
.dx .dx-subnav-row { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; margin: 0 -16px; padding: 0 16px 2px; }
.dx .dx-subnav-row::-webkit-scrollbar { display: none; }
.dx .dx-subnav-chip { flex: none; height: 36px; padding: 0 15px; display: inline-flex; align-items: center; border-radius: 999px; font-size: 14px; font-weight: 600; background: rgb(var(--surface) / 0.9); color: rgb(var(--ink-2)); box-shadow: inset 0 0 0 1px rgb(var(--line)); }
.dx .dx-subnav-chip.active { background: rgb(var(--ink)); color: rgb(var(--bg)); box-shadow: none; }
.dx .main.no-tabs { padding-bottom: 0; }
.dx .is-fullscreen .main { padding-bottom: 0; }
.dx-mini .mini-workout { z-index: 35; }
@media (max-width: 639px) { .dx .wk-top { margin-left: -16px; margin-right: -16px; padding-left: 28px; padding-right: 28px; } }
.dx .page { padding: 0; }
.dx .wk-top { top: env(safe-area-inset-top, 0px); }
.dx .page-header { padding-top: 4px; }
.dx .page-title { font-size: 30px; letter-spacing: -0.03em; }
.dx .card, .dx .panel { border-radius: var(--dx-radius); }
.dx .btn-primary { background: linear-gradient(120deg, rgb(var(--accent)) 0%, rgb(var(--accent-2)) 100%); }
`;

writeFileSync(OUT, head + root.toString() + tail);
console.log(`${OUT}: ${vars.size} variables renombradas`);
