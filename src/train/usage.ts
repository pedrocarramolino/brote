// Marca ligera (sin abrir IndexedDB) para saber si la persona ya ha usado Entreno.
// Así el resto de Brote solo carga el código de entrenamiento cuando hace falta
// (p. ej. para mostrar el entrenamiento en curso desde otras secciones).
const KEY = 'brote-entreno-usado';

export function markTrainUsed() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* almacenamiento no disponible */
  }
}

export function trainUsed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function forgetTrainUsed() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* almacenamiento no disponible */
  }
}
