-- Persist the elevation profile with a saved route so the detail screen can
-- redraw its elevation graph later (previously only stats + geometry were stored).

alter table public.saved_routes
  add column if not exists profile jsonb;
