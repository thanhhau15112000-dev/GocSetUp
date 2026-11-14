do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles where rolname = 'admin_ai_readonly'
  ) then
    create role admin_ai_readonly
      nologin nosuperuser nocreatedb nocreaterole noinherit noreplication nobypassrls;
  end if;
end;
$$;

revoke all on schema public from admin_ai_readonly;
grant usage on schema public to admin_ai_readonly;
revoke all on all tables in schema public from admin_ai_readonly;
revoke all on all sequences in schema public from admin_ai_readonly;
revoke all on all functions in schema public from admin_ai_readonly;

create or replace view public.admin_ai_products_v
with (security_barrier = true)
as
select
  p.id,
  p.slug,
  coalesce(p.record->>'name', '') as name,
  p.category_id,
  coalesce(c.record->>'name', p.record->>'category', '') as category_name,
  p.record - 'reviews' - 'processedPaymentInvoices' - 'image' as details,
  p.stock_quantity,
  case when coalesce(p.record->>'sold', '') ~ '^[0-9]{1,9}$'
    then (p.record->>'sold')::integer else null end as sold_count,
  p.record->'price' as price,
  nullif(p.record->>'saleId', '') as sale_id
from public.products p
left join public.categories c on c.id = p.category_id;

create or replace view public.admin_ai_categories_v
with (security_barrier = true)
as
select
  c.id,
  coalesce(c.record->>'name', '') as name,
  c.record - 'image' as details
from public.categories c;

create or replace view public.admin_ai_promotions_v
with (security_barrier = true)
as
select
  s.id,
  coalesce(s.record->>'type', '') as type,
  coalesce(s.record->>'name', '') as name,
  (lower(coalesce(s.record->>'enabled', 'false')) = 'true') as enabled,
  s.record as details
from public.sales s;

create or replace view public.admin_ai_orders_v
with (security_barrier = true)
as
with source_orders as (
  select
    p.invoice,
    p.status,
    p.created_at,
    p.paid_at,
    p.amount,
    p.currency,
    p.items as raw_items,
    p.is_demo,
    p.ghn_order_code,
    p.ghn_status,
    p.ghn_shipping_fee,
    p.ghn_expected_delivery_at
  from public.payment_orders p

  union all

  select
    l.invoice,
    l.status,
    l.created_at,
    l.paid_at,
    l.amount,
    l.currency,
    l.items as raw_items,
    false as is_demo,
    null::text as ghn_order_code,
    null::text as ghn_status,
    null::bigint as ghn_shipping_fee,
    null::timestamptz as ghn_expected_delivery_at
  from public.legacy_purchase_history l
  where not exists (
    select 1 from public.payment_orders p where p.invoice = l.invoice
  )
)
select
  o.invoice,
  o.status,
  o.created_at,
  o.paid_at,
  o.amount,
  o.currency,
  coalesce(safe_items.items, '[]'::jsonb) as items,
  o.is_demo,
  o.ghn_order_code,
  o.ghn_status,
  o.ghn_shipping_fee,
  o.ghn_expected_delivery_at
from source_orders o
cross join lateral (
  select jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'productId', nullif(left(coalesce(item.value->>'productId', ''), 80), ''),
      'slug', nullif(left(coalesce(item.value->>'slug', ''), 120), ''),
      'name', nullif(left(coalesce(item.value->>'name', ''), 120), ''),
      'quantity', case when coalesce(item.value->>'quantity', '') ~ '^[0-9]{1,9}$'
        then (item.value->>'quantity')::integer else null end,
      'unitAmount', case when coalesce(item.value->>'unitAmount', '') ~ '^[0-9]{1,12}$'
        then (item.value->>'unitAmount')::bigint else null end
    )) order by item.ordinality
  ) as items
  from jsonb_array_elements(o.raw_items) with ordinality as item(value, ordinality)
) safe_items;

create or replace view public.admin_ai_tracking_v
with (security_barrier = true)
as
select
  e.invoice,
  e.order_code as ghn_order_code,
  e.event_type,
  e.status,
  e.occurred_at,
  p.is_demo
from public.ghn_tracking_events e
join public.payment_orders p on p.invoice = e.invoice;

create or replace view public.admin_ai_account_counts_v
with (security_barrier = true)
as
select a.role, count(*)::bigint as account_count
from public.accounts a
group by a.role;

grant select on public.admin_ai_products_v,
  public.admin_ai_categories_v,
  public.admin_ai_promotions_v,
  public.admin_ai_orders_v,
  public.admin_ai_tracking_v,
  public.admin_ai_account_counts_v
to admin_ai_readonly;

create or replace function public.admin_ai_read(
  p_topic text,
  p_query text default null,
  p_invoice text default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 12,
  p_include_demo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_topic text := lower(coalesce(p_topic, ''));
  v_query text := left(pg_catalog.btrim(coalesce(p_query, '')), 160);
  v_invoice text := left(pg_catalog.upper(pg_catalog.btrim(coalesce(p_invoice, ''))), 64);
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 30);
  v_result jsonb;
begin
  if v_topic not in ('overview', 'products', 'categories', 'promotions', 'orders', 'sales', 'tracking') then
    raise exception 'Unsupported admin AI data topic' using errcode = '22023';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'Invalid admin AI date range' using errcode = '22023';
  end if;

  if v_topic = 'products' then
    select coalesce(jsonb_agg(to_jsonb(result_row)), '[]'::jsonb) into v_result
    from (
      select id, slug, name, category_id, category_name, details, stock_quantity, sold_count, price, sale_id
      from public.admin_ai_products_v
      where v_query = ''
        or id ilike '%' || v_query || '%'
        or slug ilike '%' || v_query || '%'
        or name ilike '%' || v_query || '%'
        or category_name ilike '%' || v_query || '%'
        or details::text ilike '%' || v_query || '%'
      order by name, id
      limit v_limit
    ) result_row;
    return v_result;
  end if;

  if v_topic = 'categories' then
    select coalesce(jsonb_agg(to_jsonb(result_row)), '[]'::jsonb) into v_result
    from (
      select id, name, details
      from public.admin_ai_categories_v
      where v_query = '' or id ilike '%' || v_query || '%'
        or name ilike '%' || v_query || '%' or details::text ilike '%' || v_query || '%'
      order by name, id
      limit v_limit
    ) result_row;
    return v_result;
  end if;

  if v_topic = 'promotions' then
    select coalesce(jsonb_agg(to_jsonb(result_row)), '[]'::jsonb) into v_result
    from (
      select id, type, name, enabled, details
      from public.admin_ai_promotions_v
      where v_query = '' or id ilike '%' || v_query || '%'
        or name ilike '%' || v_query || '%' or details::text ilike '%' || v_query || '%'
      order by name, id
      limit v_limit
    ) result_row;
    return v_result;
  end if;

  if v_topic = 'orders' then
    select coalesce(jsonb_agg(to_jsonb(result_row) order by result_row.created_at desc), '[]'::jsonb) into v_result
    from (
      select invoice, status, created_at, paid_at, amount, currency, items,
        ghn_order_code, ghn_status, ghn_shipping_fee, ghn_expected_delivery_at, is_demo
      from public.admin_ai_orders_v
      where (p_include_demo or not is_demo)
        and (v_invoice = '' or invoice = v_invoice)
        and (v_invoice <> '' or v_query = '' or invoice ilike '%' || v_query || '%'
          or status ilike '%' || v_query || '%' or coalesce(ghn_status, '') ilike '%' || v_query || '%'
          or items::text ilike '%' || v_query || '%')
        and (p_from is null or ((coalesce(paid_at, created_at) at time zone 'Asia/Ho_Chi_Minh')::date >= p_from))
        and (p_to is null or ((coalesce(paid_at, created_at) at time zone 'Asia/Ho_Chi_Minh')::date <= p_to))
      order by created_at desc, invoice
      limit v_limit
    ) result_row;
    return v_result;
  end if;

  if v_topic = 'tracking' then
    select coalesce(jsonb_agg(to_jsonb(result_row) order by result_row.occurred_at desc), '[]'::jsonb) into v_result
    from (
      select invoice, ghn_order_code, event_type, status, occurred_at, is_demo
      from public.admin_ai_tracking_v
      where (p_include_demo or not is_demo)
        and (v_invoice = '' or invoice = v_invoice)
        and (v_invoice <> '' or v_query = '' or invoice ilike '%' || v_query || '%'
          or status ilike '%' || v_query || '%' or event_type ilike '%' || v_query || '%'
          or ghn_order_code ilike '%' || v_query || '%')
        and (p_from is null or (occurred_at at time zone 'Asia/Ho_Chi_Minh')::date >= p_from)
        and (p_to is null or (occurred_at at time zone 'Asia/Ho_Chi_Minh')::date <= p_to)
      order by occurred_at desc, invoice
      limit v_limit
    ) result_row;
    return v_result;
  end if;

  if v_topic = 'sales' then
    with filtered as (
      select *
      from public.admin_ai_orders_v
      where (p_include_demo or not is_demo)
        and status in ('paid', 'paid_stock_issue')
        and currency = 'VND'
        and paid_at is not null
        and (p_from is null or paid_at >= (p_from::timestamp at time zone 'Asia/Ho_Chi_Minh'))
        and (p_to is null or paid_at < ((p_to + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh'))
    )
    select jsonb_build_object(
      'from', p_from,
      'to', p_to,
      'timezone', 'Asia/Ho_Chi_Minh',
      'paidOrderCount', count(*),
      'revenue', coalesce(sum(amount), 0),
      'averageOrderValue', coalesce(round(sum(amount)::numeric / nullif(count(*), 0)), 0),
      'units', coalesce((
        select sum((item.value->>'quantity')::bigint)
        from filtered f cross join lateral jsonb_array_elements(f.items) as item(value)
        where coalesce(item.value->>'name', '') <> ''
          and coalesce(item.value->>'quantity', '') ~ '^[0-9]{1,9}$'
          and coalesce(item.value->>'unitAmount', '') ~ '^[0-9]{1,12}$'
      ), 0),
      'ordersByPaymentStatus', coalesce((
        select jsonb_object_agg(status, order_count)
        from (select status, count(*) as order_count from filtered group by status) status_rows
      ), '{}'::jsonb),
      'topProductsByUnits', coalesce((
        select jsonb_agg(to_jsonb(product_row) order by product_row.units desc, product_row.name)
        from (
          select
            coalesce(nullif(item.value->>'productId', ''), item.value->>'name', '') as product_id,
            coalesce(item.value->>'name', '') as name,
            sum((item.value->>'quantity')::bigint) as units,
            sum(coalesce((item.value->>'unitAmount')::numeric, 0) * (item.value->>'quantity')::numeric) as item_revenue
          from filtered f cross join lateral jsonb_array_elements(f.items) as item(value)
          where coalesce(item.value->>'name', '') <> ''
            and coalesce(item.value->>'quantity', '') ~ '^[0-9]{1,9}$'
            and coalesce(item.value->>'unitAmount', '') ~ '^[0-9]{1,12}$'
          group by coalesce(nullif(item.value->>'productId', ''), item.value->>'name', ''), coalesce(item.value->>'name', '')
          order by units desc, name
          limit v_limit
        ) product_row
      ), '[]'::jsonb)
    ) into v_result
    from filtered;
    return v_result;
  end if;

  select jsonb_build_object(
    'productCount', (select count(*) from public.admin_ai_products_v),
    'categoryCount', (select count(*) from public.admin_ai_categories_v),
    'promotionCount', (select count(*) from public.admin_ai_promotions_v),
    'inventory', (
      select jsonb_build_object(
        'unitsInStock', coalesce(sum(stock_quantity), 0),
        'outOfStockProducts', count(*) filter (where stock_quantity = 0),
        'lowStockProducts', count(*) filter (where stock_quantity between 1 and 3)
      )
      from public.admin_ai_products_v
    ),
    'accountsByRole', coalesce((
      select jsonb_object_agg(role, account_count) from public.admin_ai_account_counts_v
    ), '{}'::jsonb),
    'ordersByPaymentStatus', coalesce((
      select jsonb_object_agg(status, order_count)
      from (
        select status, count(*) as order_count
        from public.admin_ai_orders_v
        where p_include_demo or not is_demo
        group by status
      ) status_rows
    ), '{}'::jsonb),
    'ordersByDeliveryStatus', coalesce((
      select jsonb_object_agg(delivery_status, order_count)
      from (
        select coalesce(nullif(ghn_status, ''), 'not_created') as delivery_status, count(*) as order_count
        from public.admin_ai_orders_v
        where (p_include_demo or not is_demo)
        group by coalesce(nullif(ghn_status, ''), 'not_created')
      ) delivery_rows
    ), '{}'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

grant create on schema public to admin_ai_readonly;
grant admin_ai_readonly to postgres;
alter function public.admin_ai_read(text, text, text, date, date, integer, boolean)
  owner to admin_ai_readonly;
revoke create on schema public from admin_ai_readonly;
revoke all on function public.admin_ai_read(text, text, text, date, date, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_ai_read(text, text, text, date, date, integer, boolean)
  to service_role;
