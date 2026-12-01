-- ---------------------------------------------------------------------------
-- Brote · despensa del usuario para «¿Qué puedo cocinar?» (preparado, NO aplicado).
-- ---------------------------------------------------------------------------

-- Ids de alimentos que el usuario tiene en casa (alimentos de la app o propios).
alter table public.profiles add column if not exists pantry text[] not null default '{}';
