import { describe, expect, it } from 'vitest';
import { freeSpot, rimSegments } from '../../services/plate';

describe('Monta tu plato', () => {
  it('reparte el borde en proporción a las kcal', () => {
    const s = rimSegments([{ id: 'a', kcal: 175 }, { id: 'b', kcal: 350 }], 700);
    expect(s).toEqual([
      { id: 'a', start: 0, sweep: 90, over: false },
      { id: 'b', start: 90, sweep: 180, over: false },
    ]);
  });
  it('parte en dos el alimento que cruza el objetivo', () => {
    const s = rimSegments([{ id: 'a', kcal: 600 }, { id: 'b', kcal: 200 }], 600 + 100);
    expect(s).toHaveLength(3);
    expect(s[2]).toMatchObject({ id: 'b', start: 0, over: true });
    expect(s[1].start + s[1].sweep).toBeCloseTo(360);
    expect(s[2].sweep).toBeCloseTo(360 / 7);
  });
  it('no pasa de dos vueltas ni dibuja alimentos sin kcal', () => {
    const s = rimSegments([{ id: 'a', kcal: 5000 }, { id: 'b', kcal: 10 }, { id: 'c', kcal: 0 }], 500);
    expect(s.map((x) => x.id)).toEqual(['a', 'a']);
    expect(s[1].sweep).toBe(360);
  });
  it('un exceso de décimas no cuenta como pasarse', () => {
    expect(rimSegments([{ id: 'a', kcal: 700.4 }], 700).every((x) => !x.over)).toBe(true);
  });
  it('busca un hueco alejado de lo que ya hay', () => {
    const p = freeSpot([{ x: 0.3, y: -0.26 }]);
    expect(Math.hypot(p.x - 0.3, p.y + 0.26)).toBeGreaterThan(0.5);
  });
});
