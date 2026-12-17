create extension if not exists pgcrypto;

create table if not exists public.app_config (
  id text primary key check (id = 'main'),
  config jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone_normalized text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  customer_id uuid references public.customers (id) on delete set null,
  folio text not null unique,
  order_mode text not null check (order_mode in ('envio', 'recoger', 'local')),
  zone_name text,
  details jsonb not null default '{}'::jsonb,
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  delivery_fee numeric(10, 2) not null check (delivery_fee >= 0),
  total numeric(10, 2) not null check (total >= 0),
  payment_method text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  snapshot jsonb not null,
  quantity integer not null check (quantity between 1 and 50),
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  line_total numeric(10, 2) not null check (line_total >= 0)
);

create index if not exists orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_folio_idx on public.orders (folio);
create index if not exists customers_name_idx on public.customers (lower(name));

create or replace function public.is_kokos_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = (select auth.uid())
  );
$$;

alter table public.app_config enable row level security;
alter table public.admin_users enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Public can read published config" on public.app_config;
create policy "Public can read published config"
  on public.app_config for select to anon, authenticated using (true);
drop policy if exists "Admins can update published config" on public.app_config;
create policy "Admins can update published config"
  on public.app_config for all to authenticated
  using (public.is_kokos_admin()) with check (public.is_kokos_admin());

drop policy if exists "Admins can read own admin marker" on public.admin_users;
create policy "Admins can read own admin marker"
  on public.admin_users for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Admins can read customers" on public.customers;
create policy "Admins can read customers"
  on public.customers for select to authenticated using (public.is_kokos_admin());
drop policy if exists "Admins can read orders" on public.orders;
create policy "Admins can read orders"
  on public.orders for select to authenticated using (public.is_kokos_admin());
drop policy if exists "Admins can read order items" on public.order_items;
create policy "Admins can read order items"
  on public.order_items for select to authenticated using (public.is_kokos_admin());

revoke all on public.app_config, public.admin_users, public.customers, public.orders, public.order_items
  from anon, authenticated;
grant select on public.app_config to anon, authenticated;
grant insert, update, delete on public.app_config to authenticated;
grant select on public.admin_users, public.customers, public.orders, public.order_items to authenticated;
revoke all on function public.is_kokos_admin() from public, anon, authenticated;
grant execute on function public.is_kokos_admin() to authenticated;

create or replace function public.submit_customer_order(payload jsonb, items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  customer_id uuid;
  saved_order public.orders%rowtype;
  item jsonb;
begin
  if nullif(payload #>> '{customer,phone}', '') is not null then
    insert into public.customers (name, phone_normalized, updated_at)
    values (
      payload #>> '{customer,name}',
      payload #>> '{customer,phone}',
      now()
    )
    on conflict (phone_normalized)
    do update set name = excluded.name, updated_at = now()
    returning id into customer_id;
  end if;

  insert into public.orders (
    idempotency_key, customer_id, folio, order_mode, zone_name, details,
    subtotal, delivery_fee, total, payment_method
  )
  values (
    (payload ->> 'idempotency_key')::uuid,
    customer_id,
    payload ->> 'folio',
    payload ->> 'order_mode',
    nullif(payload ->> 'zone_name', ''),
    payload -> 'details',
    (payload ->> 'subtotal')::numeric,
    (payload ->> 'delivery_fee')::numeric,
    (payload ->> 'total')::numeric,
    payload ->> 'payment_method'
  )
  on conflict (idempotency_key) do nothing
  returning * into saved_order;

  if saved_order.id is null then
    select * into saved_order
    from public.orders
    where idempotency_key = (payload ->> 'idempotency_key')::uuid;
    return jsonb_build_object('id', saved_order.id, 'folio', saved_order.folio, 'duplicate', true);
  end if;

  for item in select value from jsonb_array_elements(items)
  loop
    insert into public.order_items (order_id, snapshot, quantity, unit_price, line_total)
    values (
      saved_order.id,
      item -> 'snapshot',
      (item ->> 'quantity')::integer,
      (item ->> 'unit_price')::numeric,
      (item ->> 'line_total')::numeric
    );
  end loop;

  return jsonb_build_object('id', saved_order.id, 'folio', saved_order.folio, 'duplicate', false);
end;
$$;

revoke all on function public.submit_customer_order(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.submit_customer_order(jsonb, jsonb) to service_role;

insert into public.app_config (id, config)
values ('main', '{}'::jsonb)
on conflict (id) do nothing;
