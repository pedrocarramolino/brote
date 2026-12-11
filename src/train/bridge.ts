// Puente entre Entreno (IndexedDB) y el resto de Brote (localStorage).
// - Peso corporal: hay un único registro, el de Brote. Entreno lo lee y escribe a través de
//   este puente; su almacén propio «bodyweights» solo se usa de paso al importar una copia
//   antigua de DRAXIVO, y esos registros se pasan a Brote enseguida (absorbImportedWeights).
// - Entrenamientos terminados: ver sync.ts (cuentan como actividad del día en Brote).
import type { BodyWeight } from './db/types';

export interface BroteBridge {
  listWeights(): BodyWeight[];
  saveWeight(rec: BodyWeight): void;
  deleteWeight(id: string): void;
  /** Añade pesos importados sin duplicar los que ya existen (misma fecha y valor). Devuelve los añadidos. */
  importWeights(recs: BodyWeight[]): number;
}

let bridge: BroteBridge | null = null;

export function setBridge(b: BroteBridge | null) {
  bridge = b;
}

export function getBridge(): BroteBridge | null {
  return bridge;
}
