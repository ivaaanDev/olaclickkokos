-- Los proyectos nuevos de Supabase ya no otorgan privilegios automáticos al rol
-- service_role sobre las tablas creadas mediante SQL. La Edge Function
-- order-submit lee public.app_config (menú publicado) para recalcular importes,
-- por lo que necesita permiso de lectura explícito.
grant select on public.app_config to service_role;
