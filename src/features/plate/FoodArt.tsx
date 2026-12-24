import { memo, type ReactNode } from 'react';
import type { Food } from '../../types';

/**
 * Ilustraciones propias de alimentos vistos desde arriba, en SVG (sin fotos ni recursos de terceros).
 * Los alimentos frecuentes tienen dibujo propio; el resto usa uno genérico según su grupo.
 */

/** Pseudoaleatorio estable: el mismo alimento se dibuja siempre igual. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917);
    s >>>= 0;
    return s / 4294967296;
  };
}
/** Puntos repartidos por un disco (girasol) con un poco de desorden. */
function scatter(n: number, r: number, seed: number, jitter = 2) {
  const f = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const d = r * Math.sqrt((i + 0.5) / n);
    const a = i * 2.39996;
    return { x: 50 + Math.cos(a) * d + (f() - 0.5) * jitter, y: 50 + Math.sin(a) * d + (f() - 0.5) * jitter, a: f() * 180, k: f() };
  });
}

/** Gradientes compartidos: se montan una vez (ver FoodDefs). */
const G: [id: string, a: string, b: string, c: string][] = [
  ['salmon', '#ffab7e', '#f47e4c', '#d95d2f'], ['rice', '#fffdf6', '#f1ebdc', '#d2c8b0'], ['brown', '#e9d3ab', '#cfae78', '#a5814c'],
  ['avo', '#f6f0a9', '#dbe07c', '#9dbb48'], ['pit', '#b67a48', '#8a5229', '#5d3417'], ['broc', '#79b356', '#4c8a38', '#2c5f25'],
  ['white', '#ffffff', '#f7f5ef', '#dcd8cc'], ['yolk', '#ffd257', '#fbab22', '#e2830c'], ['tom', '#ff7d5c', '#e53d26', '#ab2013'],
  ['crust', '#c98f50', '#a96d33', '#7d4c1f'], ['crumb', '#ecd0a0', '#ddb87f', '#c69a5c'], ['banana', '#fff6cf', '#fbe7a0', '#e9c964'],
  ['straw', '#ff6f6b', '#e3293a', '#a81126'], ['blue', '#7a8fd0', '#46579f', '#27305f'], ['nut', '#dcae76', '#b98348', '#83562a'],
  ['chick', '#f6dfa6', '#e5bf74', '#bd8f46'], ['meat', '#f6d7a8', '#e2ac6a', '#b67839'], ['beef', '#b9795a', '#8f5038', '#5f3122'],
  ['pot', '#fbe6a4', '#f0cd70', '#c99b3e'], ['tofu', '#fffaf0', '#f3e8d0', '#d9c7a1'], ['carrot', '#ffb05a', '#f58724', '#cc5f0c'],
  ['leaf', '#b7dc74', '#83bd45', '#4c8a2b'], ['apple', '#ff8a6d', '#da3b35', '#9c1a22'], ['kiwi', '#cbe37a', '#93c13d', '#5f8f22'],
  ['lentil', '#b98a56', '#8f6233', '#62401d'], ['bowl', '#ffffff', '#ececea', '#c9c9c4'], ['oil', '#f8e58a', '#e5c33a', '#b98f14'],
  ['fish', '#ffffff', '#f3ede4', '#d3c6b4'], ['choco', '#8a5a3c', '#5e3823', '#3a2013'], ['coffee', '#8d6243', '#5a3a24', '#372113'],
];
export function FoodDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="fa-shade" cx="42%" cy="36%" r="66%">
          <stop offset=".45" stopColor="#6b5a34" stopOpacity="0" />
          <stop offset="1" stopColor="#6b5a34" stopOpacity=".38" />
        </radialGradient>
        {G.map(([id, a, b, c]) => (
          <radialGradient key={id} id={`fa-${id}`} cx="38%" cy="30%" r="80%">
            <stop offset="0" stopColor={a} />
            <stop offset=".55" stopColor={b} />
            <stop offset="1" stopColor={c} />
          </radialGradient>
        ))}
      </defs>
    </svg>
  );
}
const g = (id: string) => `url(#fa-${id})`;

const Bowl = ({ fill, children }: { fill: string; children?: ReactNode }) => (
  <>
    <circle cx="50" cy="50" r="42" fill={g('bowl')} />
    <circle cx="50" cy="50" r="42" fill="none" stroke="#000" strokeOpacity=".07" />
    <circle cx="50" cy="51" r="35.5" fill="#000" opacity=".13" />
    <circle cx="50" cy="52" r="34.5" fill={fill} />
    {children}
  </>
);

/** Montón de granos (arroz, cuscús, avena…). */
const Grains = ({ fill, light, dark, n = 150, len = 5.4, seed = 7, r = 38 }: { fill: string; light: string; dark: string; n?: number; len?: number; seed?: number; r?: number }) => (
  <>
    <circle cx="50" cy="50" r={r} fill={fill} />
    {scatter(n, r - 1, seed).map((p, i) => (
      <rect key={i} x={p.x - len / 2} y={p.y - 1.1} width={len} height="2.3" rx="1.15" fill={p.k > 0.42 ? light : dark} opacity={p.k > 0.42 ? 0.95 : 0.55} transform={`rotate(${p.a.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`} />
    ))}
    <circle cx="50" cy="50" r={r} fill="url(#fa-shade)" />
  </>
);
/** Montón de bolitas (legumbres, frutos rojos, frutos secos). */
const Balls = ({ fill, n, size, r = 33, seed = 3, squash = 1, mark }: { fill: string; n: number; size: number; r?: number; seed?: number; squash?: number; mark?: (x: number, y: number, k: number) => ReactNode }) => (
  <>
    <ellipse cx="50" cy="51" rx={r + 2} ry={r + 1} fill="#000" opacity=".16" />
    {scatter(n, r, seed, 4).reverse().map((p, i) => (
      <g key={i} transform={`rotate(${p.a.toFixed(0)} ${p.x.toFixed(1)} ${p.y.toFixed(1)})`}>
        <ellipse cx={p.x} cy={p.y + 1} rx={size + 0.5} ry={(size + 0.5) * squash} fill="#000" opacity=".2" />
        <ellipse cx={p.x} cy={p.y} rx={size} ry={size * squash} fill={fill} />
        {mark?.(p.x, p.y, p.k)}
      </g>
    ))}
  </>
);
const Leaves = ({ fill, vein, seed = 5 }: { fill: string; vein: string; seed?: number }) => (
  <>
    {scatter(15, 27, seed, 8).reverse().map((p, i) => {
      const a = (Math.atan2(p.y - 50, p.x - 50) * 180) / Math.PI + 90 + (p.k - 0.5) * 50;
      return (
        <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${a.toFixed(0)}) scale(${(0.85 + p.k * 0.35).toFixed(2)})`}>
          <path d="M0 13C-9 11-13 3-10-4c1-3 0-5 3-8 2-2 4-1 7-4 3 3 5 2 7 4 3 3 2 5 3 8 3 7-1 15-10 17Z" fill="#000" opacity=".16" transform="translate(0 1.4)" />
          <path d="M0 13C-9 11-13 3-10-4c1-3 0-5 3-8 2-2 4-1 7-4 3 3 5 2 7 4 3 3 2 5 3 8 3 7-1 15-10 17Z" fill={fill} />
          <path d="M0 12V-11M0 5l-6-5M0 5l6-5M0-2l-5-4M0-2l5-4" stroke={vein} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity=".7" />
        </g>
      );
    })}
  </>
);
/** Filete a la plancha con marcas de parrilla. */
const Fillet = ({ fill, mark, lines, edge }: { fill: string; mark: string; lines?: string; edge: string }) => (
  <g transform="rotate(-14 50 50)">
    <path d="M10 37c9-8 30-11 49-10 17 1 29 4 31 11 3 9 1 23-4 30-6 7-27 7-44 6-16-1-29-3-33-10-4-8-4-21 1-27Z" fill={edge} transform="translate(0 3)" />
    <path d="M10 37c9-8 30-11 49-10 17 1 29 4 31 11 3 9 1 23-4 30-6 7-27 7-44 6-16-1-29-3-33-10-4-8-4-21 1-27Z" fill={fill} />
    {lines && [0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${20 + i * 12} ${32 - (i > 1 && i < 5 ? 2 : 0)}q7 18-2 38`} stroke={lines} strokeWidth="1.5" fill="none" opacity=".6" />)}
    {[0, 1, 2, 3].map((i) => <path key={i} d={`M${17 + i * 17} 66L${31 + i * 17} 33`} stroke={mark} strokeWidth="3.4" strokeLinecap="round" opacity=".5" />)}
    <path d="M15 38c12-7 30-8 46-7" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".45" />
  </g>
);
const Chunks = ({ fill, side, seed = 4 }: { fill: string; side: string; seed?: number }) => (
  <>
    {scatter(9, 27, seed, 5).reverse().map((p, i) => (
      <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(p.a / 2 - 45).toFixed(0)})`}>
        <rect x="-10.5" y="-8" width="21" height="19" rx="4" fill={side} />
        <rect x="-10.5" y="-10" width="21" height="18.5" rx="4" fill={fill} />
        <path d="M-6.500-7h9" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity=".6" />
      </g>
    ))}
  </>
);
const Slices = ({ fill, rim, inner }: { fill: string; rim: string; inner?: (i: number) => ReactNode }) => (
  <>
    {[[32, 34], [62, 29], [73, 57], [27, 63], [51, 74], [49, 49]].map(([x, y], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${i * 47})`}>
        <circle r="17.5" cy="1.6" fill="#000" opacity=".16" />
        <circle r="17" fill={rim} />
        <circle r="15" fill={fill} />
        {inner?.(i)}
      </g>
    ))}
  </>
);

const Fruit = ({ fill }: { fill: string }) => (
  <>
    <path d="M50 22c11-9 38-6 38 24 0 25-18 43-29 42-5 0-6-2-9-2s-4 2-9 2C30 89 12 71 12 46c0-30 27-33 38-24Z" fill={fill} />
    <path d="M36 27c6-3 9-1 14 2 5-3 8-5 14-2-3 5-9 7-14 7s-11-2-14-7Z" fill="#000" opacity=".22" />
    <path d="M50 31c0-7 1-12 5-17" stroke="#6b4424" strokeWidth="3.6" strokeLinecap="round" fill="none" />
    <path d="M55 20c4-8 12-9 18-7-3 7-10 10-18 7Z" fill="#6fae3f" />
    <ellipse cx="29" cy="45" rx="6" ry="12" fill="#fff" opacity=".35" transform="rotate(18 29 45)" />
  </>
);
const Loaf = () => (
  <>
    {[[-9, -3, -12], [9, 5, 7]].map(([dx, dy, r], i) => (
      <g key={i} transform={`translate(${dx} ${dy}) rotate(${r} 50 50)`}>
        <path d="M24 37c-8-14 8-22 26-22s34 8 26 22c-2 4-2 6-2 10v28c0 5-3 8-8 8H34c-5 0-8-3-8-8V47c0-4 0-6-2-10Z" fill="#000" opacity=".18" transform="translate(0 2.500)" />
        <path d="M24 37c-8-14 8-22 26-22s34 8 26 22c-2 4-2 6-2 10v28c0 5-3 8-8 8H34c-5 0-8-3-8-8V47c0-4 0-6-2-10Z" fill={g('crust')} />
        <path d="M28 36c-6-11 7-17 22-17s28 6 22 17c-2 4-2 6-2 10v27c0 4-2 6-6 6H36c-4 0-6-2-6-6V46c0-4 0-6-2-10Z" fill={g('crumb')} />
        {scatter(26, 21, 11 + i, 6).map((p, j) => <ellipse key={j} cx={p.x} cy={p.y} rx={0.9 + p.k * 1.3} ry={0.8 + p.k * 0.6} fill={p.k > 0.6 ? '#7d4c1f' : '#fff1d0'} opacity=".55" />)}
      </g>
    ))}
  </>
);
const Egg = () => (
  <>
    {[[33, 44, -14], [68, 55, 12]].map(([x, y, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
        <path d="M0-28c12 0 20 17 20 31 0 14-9 22-20 22s-20-8-20-22C-20-11-12-28 0-28Z" fill="#000" opacity=".15" transform="translate(0 2.500)" />
        <path d="M0-28c12 0 20 17 20 31 0 14-9 22-20 22s-20-8-20-22C-20-11-12-28 0-28Z" fill={g('white')} />
        <circle cy="4" r="11.800" fill={g('yolk')} />
        <ellipse cx="-3.500" cy="0" rx="3.600" ry="2.400" fill="#fff" opacity=".55" />
      </g>
    ))}
  </>
);
const Avocado = () => (
  <g transform="rotate(16 50 50)">
    <path d="M50 6c12 0 15 14 20 27 4 10 10 16 10 29 0 19-13 32-30 32S20 81 20 62c0-13 6-19 10-29C35 20 38 6 50 6Z" fill="#35501f" />
    <path d="M50 10c10 0 12 13 17 25 4 10 9 15 9 27 0 17-11 28-26 28S24 79 24 62c0-12 5-17 9-27C38 23 40 10 50 10Z" fill="#86a83a" />
    <path d="M50 13c8 0 11 13 15 24 4 9 8 14 8 25 0 15-10 25-23 25S27 77 27 62c0-11 4-16 8-25C39 26 42 13 50 13Z" fill={g('avo')} />
    <circle cx="50" cy="63" r="15.500" fill="#8a9a3c" opacity=".55" />
    <circle cx="50" cy="62" r="14" fill={g('pit')} />
    <ellipse cx="45" cy="56" rx="4.500" ry="3" fill="#fff" opacity=".4" transform="rotate(-30 45 56)" />
  </g>
);
const Broccoli = () => (
  <>
    <path d="M44 90c-1-14-4-22-14-32l11-6 9 8 9-9 11 6c-10 10-13 19-13 33-4 3-9 3-13 0Z" fill="#a9cd7a" />
    <path d="M47 90c0-14-1-20-6-28M53 90c0-14 2-20 7-28" stroke="#7da553" strokeWidth="1.800" fill="none" />
    {[[24, 47, 15], [76, 46, 15], [37, 30, 17], [64, 30, 17], [50, 47, 18]].map(([x, y, r], i) => (
      <g key={i}>
        {scatter(13, r - 3, 20 + i, 2).map((p, j) => <circle key={j} cx={p.x - 50 + x} cy={p.y - 50 + y} r={r * 0.33} fill={g('broc')} />)}
        {scatter(16, r, 40 + i, 3).map((p, j) => <circle key={j} cx={p.x - 50 + x} cy={p.y - 50 + y} r="1.100" fill="#b6dc84" opacity={0.35 + p.k * 0.5} />)}
      </g>
    ))}
  </>
);
const Cherry = () => (
  <>
    <path d="M30 24c14 10 26 10 42 2M50 30c-2 10-6 16-14 22M52 31c4 8 8 14 14 20M50 30c0 14 0 24-2 36" stroke="#5d8c34" strokeWidth="2.400" fill="none" strokeLinecap="round" />
    {[[28, 36, 15], [70, 36, 15.500], [50, 24, 13], [36, 66, 16.500], [66, 67, 16]].map(([x, y, r], i) => (
      <g key={i}>
        <circle cx={x} cy={y + 1.800} r={r} fill="#000" opacity=".18" />
        <circle cx={x} cy={y} r={r} fill={g('tom')} />
        <ellipse cx={x - r * 0.35} cy={y - r * 0.4} rx={r * 0.26} ry={r * 0.17} fill="#fff" opacity=".75" transform={`rotate(-35 ${x - r * 0.35} ${y - r * 0.4})`} />
        <path d={`M${x} ${y - r * 0.1}l-4.500-3M${x} ${y - r * 0.1}l4.500-3M${x} ${y - r * 0.1}l-2.500 4M${x} ${y - r * 0.1}l3 3.500M${x} ${y - r * 0.1}v-5`} stroke="#4c7d2c" strokeWidth="1.900" strokeLinecap="round" />
      </g>
    ))}
  </>
);
const Strawberries = () => (
  <>
    {[[32, 36, -24], [67, 33, 20], [27, 66, 14], [72, 65, -16], [50, 56, 3]].map(([x, y, r], i) => (
      <g key={i} transform={`translate(${x} ${y}) rotate(${r})`}>
        <path d="M0 20C-8 17-16 3-15-6c1-7 9-9 15-7 6-2 14 0 15 7 1 9-7 23-15 26Z" fill="#000" opacity=".17" transform="translate(0 2)" />
        <path d="M0 20C-8 17-16 3-15-6c1-7 9-9 15-7 6-2 14 0 15 7 1 9-7 23-15 26Z" fill={g('straw')} />
        {[[-8, -3], [0, -4], [8, -3], [-5, 4], [4, 4], [0, 11]].map(([a, b], j) => <ellipse key={j} cx={a} cy={b} rx=".900" ry="1.500" fill="#ffd98a" />)}
        <path d="M0-9l-9-3 5-2-3-5 7 3 7-3-3 5 5 2Z" fill="#5fa13a" />
      </g>
    ))}
  </>
);
const PastaArt = () => (
  <>
    <circle cx="50" cy="51" r="37" fill="#d9a951" />
    {scatter(42, 32, 9, 5).reverse().map((p, i) => (
      <g key={i} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.a.toFixed(0)})`}>
        <rect x="-8.500" y="-3" width="17" height="7" rx="1.500" fill="#a9762a" opacity=".35" />
        <rect x="-8.500" y="-3.800" width="17" height="7" rx="1.500" fill={g('pot')} />
        <path d="M-6-1.600h12M-6 1h12" stroke="#c4933a" strokeWidth=".900" opacity=".7" />
      </g>
    ))}
  </>
);

const kiwiInner = () => (
  <>
    <circle r="5" fill="#f3f4cf" />
    {Array.from({ length: 14 }, (_, j) => <ellipse key={j} cx="0" cy="-7.800" rx=".850" ry="1.700" fill="#20260f" transform={`rotate(${j * 25.7})`} />)}
  </>
);
const bananaInner = () => (
  <>
    <circle r="7" fill="#f3d98a" opacity=".6" />
    {[0, 120, 240].map((a) => <circle key={a} cx="0" cy="-3" r="1.200" fill="#8f6c2a" transform={`rotate(${a})`} />)}
  </>
);

const ART: Record<string, () => ReactNode> = {
  salmon: () => <Fillet fill={g('salmon')} edge="#b9482033" mark="#8f3413" lines="#ffd9c0" />,
  arroz: () => <Grains fill={g('rice')} light="#fffef9" dark="#cfc4aa" />,
  arroz_integral: () => <Grains fill={g('brown')} light="#f0dcb4" dark="#94703d" />,
  aguacate: Avocado,
  brocoli: Broccoli,
  huevo: Egg,
  tomate_cherry: Cherry,
  tomate: () => (
    <Slices fill={g('tom')} rim="#c22a1a" inner={() => [0, 72, 144, 216, 288].map((a) => <path key={a} d="M0-3c3-2 4.500-5 3-8.500-1.800-1.400-4.200-1.400-6 0C-4.500-8-3-5 0-3Z" fill="#ffb27a" opacity=".85" transform={`rotate(${a})`} />)} />
  ),
  pan_integral: Loaf,
  platano: () => <Slices fill={g('banana')} rim="#f3dc92" inner={bananaInner} />,
  kiwi: () => <Slices fill={g('kiwi')} rim="#8a6a3c" inner={kiwiInner} />,
  fresas: Strawberries,
  frutos_rojos: () => <Balls fill={g('blue')} n={24} size={8} mark={(x, y, k) => <><circle cx={x} cy={y} r="2.600" fill="#1d2550" opacity=".7" /><circle cx={x - 3} cy={y - 3 - k} r="1.500" fill="#fff" opacity=".45" /></>} />,
  yogur: () => (
    <Bowl fill={g('white')}>
      <path d="M30 55c4-16 28-19 37-7 6 9-4 20-16 18-9-2-11-11-3-14 5-2 9 1 8 5" stroke="#d6d1c3" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M30 53.500c4-16 28-19 37-7" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
    </Bowl>
  ),
  pollo: () => <Fillet fill={g('meat')} edge="#a4672e55" mark="#7b4317" />,
  patata: () => <Chunks fill={g('pot')} side="#c08a35" />,
  tofu: () => <Chunks fill={g('tofu')} side="#c9b283" seed={8} />,
  queso_fresco: () => <Chunks fill={g('white')} side="#d5cfbf" seed={12} />,
  garbanzos: () => <Balls fill={g('chick')} n={34} size={6.6} mark={(x, y) => <path d={`M${x - 2} ${y - 2}q2 1.500 1 4`} stroke="#a77a35" strokeWidth="1" fill="none" opacity=".6" />} />,
  lentejas: () => <Balls fill={g('lentil')} n={70} size={4.4} seed={6} squash={0.8} r={35} />,
  nueces: () => (
    <Balls fill={g('nut')} n={10} size={12} r={25} seed={15} squash={0.86} mark={(x, y) => <path d={`M${x - 8} ${y}q4-4 8 0t8 0M${x - 6} ${y - 4}q3-3 6 0t6 0M${x - 6} ${y + 4}q3 3 6 0t6 0`} stroke="#7b4d22" strokeWidth="1.500" fill="none" opacity=".75" />} />
  ),
  zanahoria: () => <Slices fill={g('carrot')} rim="#d9690f" inner={() => <circle r="6.500" fill="#ffc37c" opacity=".7" />} />,
  lechuga: () => <Leaves fill={g('leaf')} vein="#e4f3bd" />,
  manzana: () => <Fruit fill={g('apple')} />,
  pasta: PastaArt,
};

/** Dibujo genérico para cualquier otro alimento, según su grupo. */
function generic(f: Food): () => ReactNode {
  const gr = `${f.group ?? ''} ${f.name}`.toLowerCase();
  const t = f.tags ?? [];
  if (f.unit === 'ml') return () => <Bowl fill={g(/café|coffee/.test(gr) ? 'coffee' : /aceite/.test(gr) ? 'oil' : /leche|bebida|yogur|kéfir/.test(gr) ? 'white' : 'brown')} />;
  if (/salm[oó]n|trucha|langostin|gamba/.test(gr)) return ART.salmon;
  if (t.includes('pescado') || f.allergens?.includes('pescado') || /pescado|marisco/.test(gr)) return () => <Fillet fill={g('fish')} edge="#b7a78c66" mark="#b48a55" lines="#d9cdb9" />;
  if (/pollo|pavo|cerdo/.test(gr)) return ART.pollo;
  if (t.includes('carne') || /carne/.test(gr)) return () => <Fillet fill={g('beef')} edge="#3a1b1077" mark="#2f150c" />;
  if (t.includes('huevo')) return ART.huevo;
  if (/queso/.test(gr)) return () => <Chunks fill={g('pot')} side="#cf9f3d" seed={12} />;
  if (/legumbre/.test(gr)) return /lentej/.test(gr) ? ART.lentejas : ART.garbanzos;
  if (/frutos secos|semillas/.test(gr)) return () => <Balls fill={g('nut')} n={26} size={7.4} seed={15} squash={0.6} />;
  if (/aceite/.test(gr)) return () => <Bowl fill={g('oil')} />;
  if (/pan |pan$|boller|tostad/.test(gr)) return Loaf;
  if (/pasta|macarr|espagu|fideo/.test(gr)) return PastaArt;
  if (f.category === 'cereales') return ART.arroz_integral;
  if (/chocolate|cacao/.test(gr)) return () => <Chunks fill={g('choco')} side="#28140b" seed={9} />;
  if (/fruta/.test(gr)) return () => <Fruit fill={g(/pera|melón|uva|lima/.test(gr) ? 'kiwi' : /naranja|mandarina|melocot|albaric|mango|caqui/.test(gr) ? 'carrot' : /limón|piña/.test(gr) ? 'oil' : 'apple')} />;
  if (/patata|boniato|tub[eé]rc/.test(gr)) return ART.patata;
  if (f.category === 'verduras') return ART.lechuga;
  if (f.category === 'lacteos') return ART.yogur;
  return () => <Bowl fill={g('brown')} />;
}

export const FoodArt = memo(function FoodArt({ food, className }: { food: Food; className?: string }) {
  const Draw = ART[food.id] ?? generic(food);
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      {Draw()}
    </svg>
  );
});
