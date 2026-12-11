-- ---------------------------------------------------------------------------
-- Brote · «Hoy he comido…»: comida puntual con varios ingredientes (preparado, NO aplicado).
-- ---------------------------------------------------------------------------

-- Ingredientes de la comida puntual: [{ foodId, quantity, unit, amount, per100 }]
-- (los valores totales van en snapshot; NO se crea ningún plato).
alter table public.food_logs
  add column if not exists items jsonb,
  -- plato de «Mis platos» creado voluntariamente a partir de esta comida
  add column if not exists saved_dish_id text;
