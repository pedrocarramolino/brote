// Entrenamiento en curso visible desde cualquier sección de Brote (encima de la barra de pestañas).
import './styles.css';
import { useEffect, useRef } from 'react';
import { MiniWorkout } from './app/App';
import { startSync } from './sync';
import { useStore } from '../store/AppStore';
import type { AppData } from '../types';

export default function TrainMini() {
  const { data, mutate } = useStore();
  const dataRef = useRef<AppData | null>(data);
  dataRef.current = data;
  useEffect(() => startSync(() => dataRef.current!, mutate), [mutate]);
  return (
    <div className="dx dx-mini">
      <MiniWorkout />
    </div>
  );
}
