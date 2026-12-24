import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BASE_FOODS, OFFICIAL_FOODS } from '../../data/foods';
import { ART } from '../../features/plate/foodArtKit';
import { drawingFor } from '../../features/plate/foodArtMore';
import { FoodDrawing } from '../../features/plate/foodDrawing';

const all = [...BASE_FOODS, ...OFFICIAL_FOODS];
const html = (name: string) => renderToStaticMarkup(createElement('svg', null, drawingFor(name)?.()));

describe('Dibujos de los alimentos', () => {
  it('todos los alimentos de la base tienen dibujo propio, sin recurrir al de reserva', () => {
    expect(all.filter((f) => !ART[f.id] && !drawingFor(f.name)).map((f) => f.name)).toEqual([]);
  });
  it('todos se pueden pintar sin valores rotos', () => {
    const bad = all.filter((f) => /NaN|undefined|Infinity/.test(renderToStaticMarkup(createElement(FoodDrawing, { food: f }))));
    expect(bad.map((f) => f.name)).toEqual([]);
  });
  it('no confunde alimentos cuyo nombre contiene el de otro', () => {
    const pairs = [['Pipas de calabaza peladas', 'Pipas de girasol peladas'], ['Nectarina', 'Zumo de naranja'], ['Edamame', 'Queso edam'], ['Champiñones', 'Piñones'], ['Tapioca, hervida', 'Oca, sin piel, asada'], ['Crema de chocolate, baja en calorías', 'Refresco, sabor cola, bajo en calorías'], ['Cebollino, crudo', 'Semillas de lino'], ['Espinaca, picada, congelada, cruda', 'Carne picada de vacuno 85/15'], ['Yogur griego 0 % de vainilla', 'Vainilla'], ['Berenjena, frita, en aceite de girasol', 'Aceite de girasol'], ['Setas de cardo', 'Cardo'], ['Caldo de pescado', 'Pescado, genérico']];
    for (const [a, b] of pairs) expect(html(a), `${a} / ${b}`).not.toBe(html(b));
  });
});
