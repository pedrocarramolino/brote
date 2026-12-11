import type { AppData, ChatMessage } from '../../types';
import type { AssistantContext } from './context';

export interface MealEstimateItem {
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface RecipeRequest {
  foods: { id: string; name: string; unit: 'g' | 'ml' }[];
  basics: { id: string; name: string; unit: 'g' | 'ml' }[];
  slot: 'desayuno' | 'comida' | 'cena' | 'merienda';
  kcal: number | null;
  notes: string;
  /** títulos ya propuestos, para que la siguiente versión sea distinta */
  avoid: string[];
}

export interface AIProvider {
  readonly mode: 'demo' | 'ia';
  chat(input: { messages: Pick<ChatMessage, 'role' | 'content'>[]; context: AssistantContext; data: AppData }, signal?: AbortSignal): Promise<string>;
  /** Escribe una receta con los alimentos dados (respuesta sin validar: la app la comprueba). */
  recipe?(input: RecipeRequest, signal?: AbortSignal): Promise<unknown>;
  analyzeMeal?(input: { text: string; imageDataUrl?: string }, signal?: AbortSignal): Promise<MealEstimateItem[]>;
}

export class AIError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}
