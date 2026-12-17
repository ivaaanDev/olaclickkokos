-- Métricas agregadas para el dashboard de ventas (/dashboard).
-- Solo administradores (admin_users) pueden ejecutarla; la agregación ocurre en la
-- base de datos para no descargar pedidos individuales al navegador.
--
-- p_from / p_to: fechas locales inclusivas (YYYY-MM-DD) en la zona horaria p_tz.
-- Devuelve:
--   { range: {from, to, tz},
--     current:  {sales, orders, avg_ticket},
--     previous: {sales, orders, avg_ticket},   -- periodo inmediato anterior de igual duración
--     daily: [{day, sales, orders}, ...] }      -- un registro por día, días sin pedidos = 0

create or replace function public.dashboard_metrics(
  p_from date,
  p_to date,
  p_tz text default 'America/Mexico_City'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  span_days integer;
  prev_from date;
  prev_to date;
  result jsonb;
begin
  if not public.is_kokos_admin() then
    raise exception 'Acceso denegado' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Rango de fechas inválido' using errcode = '22023';
  end if;
  span_days := (p_to - p_from) + 1;
  if span_days > 366 then
    raise exception 'El rango máximo es de 366 días' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    raise exception 'Zona horaria inválida' using errcode = '22023';
  end if;

  prev_to := p_from - 1;
  prev_from := prev_to - (span_days - 1);

  with
  bounds as (
    select
      (prev_from::timestamp at time zone p_tz) as prev_start,
      (p_from::timestamp at time zone p_tz) as cur_start,
      ((p_to + 1)::timestamp at time zone p_tz) as cur_end
  ),
  scoped as (
    select
      o.total,
      (o.created_at at time zone p_tz)::date as local_day,
      o.created_at >= b.cur_start as is_current
    from public.orders o, bounds b
    where o.created_at >= b.prev_start and o.created_at < b.cur_end
  ),
  days as (
    select d::date as day
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as d
  ),
  daily as (
    select
      days.day,
      coalesce(sum(s.total), 0) as sales,
      count(s.total) as orders
    from days
    left join scoped s on s.is_current and s.local_day = days.day
    group by days.day
  ),
  totals as (
    select
      coalesce(sum(total) filter (where is_current), 0) as cur_sales,
      count(*) filter (where is_current) as cur_orders,
      coalesce(sum(total) filter (where not is_current), 0) as prev_sales,
      count(*) filter (where not is_current) as prev_orders
    from scoped
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'tz', p_tz),
    'current', jsonb_build_object(
      'sales', t.cur_sales,
      'orders', t.cur_orders,
      'avg_ticket', case when t.cur_orders > 0 then round(t.cur_sales / t.cur_orders, 2) else 0 end
    ),
    'previous', jsonb_build_object(
      'from', prev_from,
      'to', prev_to,
      'sales', t.prev_sales,
      'orders', t.prev_orders,
      'avg_ticket', case when t.prev_orders > 0 then round(t.prev_sales / t.prev_orders, 2) else 0 end
    ),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'sales', sales, 'orders', orders) order by day)
      from daily
    ), '[]'::jsonb)
  )
  into result
  from totals t;

  return result;
end;
$$;

revoke all on function public.dashboard_metrics(date, date, text) from public, anon, authenticated;
grant execute on function public.dashboard_metrics(date, date, text) to authenticated;
