alter table public.payment_orders
  add column if not exists is_demo boolean not null default false;

create table if not exists public.ghn_tracking_events (
  event_key text primary key check (length(btrim(event_key)) between 1 and 180),
  invoice text not null references public.payment_orders(invoice) on update cascade on delete cascade,
  order_code text not null check (order_code ~ '^[A-Z0-9]{4,40}$'),
  event_type text not null check (length(btrim(event_type)) between 1 and 40),
  status text not null check (length(btrim(status)) between 1 and 80),
  occurred_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists ghn_tracking_events_invoice_time_idx
  on public.ghn_tracking_events(invoice, occurred_at, event_key);

alter table public.ghn_tracking_events enable row level security;
revoke all on public.ghn_tracking_events from public, anon, authenticated;
grant all on public.ghn_tracking_events to service_role;

create or replace function public.record_ghn_tracking_event(
  p_invoice text,
  p_order_code text,
  p_event_key text,
  p_event_type text,
  p_status text,
  p_occurred_at timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.payment_orders%rowtype;
  v_inserted_count integer;
begin
  if p_invoice is null or p_invoice = ''
    or p_order_code !~ '^[A-Z0-9]{4,40}$'
    or p_event_key is null or length(btrim(p_event_key)) not between 1 and 180
    or p_event_type is null or length(btrim(p_event_type)) not between 1 and 40
    or p_status is null or length(btrim(p_status)) not between 1 and 80
    or p_occurred_at is null then
    raise exception 'Invalid GHN tracking event';
  end if;

  select * into v_order
  from public.payment_orders
  where invoice = p_invoice
  for update;

  if not found or v_order.status <> 'paid' or v_order.is_demo then
    return false;
  end if;
  if v_order.ghn_order_code is not null and v_order.ghn_order_code <> p_order_code then
    return false;
  end if;

  insert into public.ghn_tracking_events(event_key, invoice, order_code, event_type, status, occurred_at)
  values (p_event_key, p_invoice, p_order_code, p_event_type, btrim(p_status), p_occurred_at)
  on conflict (event_key) do nothing;
  get diagnostics v_inserted_count = row_count;

  if v_order.ghn_status_updated_at is null or p_occurred_at >= v_order.ghn_status_updated_at then
    update public.payment_orders
    set ghn_order_code = p_order_code,
        ghn_status = btrim(p_status),
        ghn_status_updated_at = p_occurred_at,
        ghn_webhook_event_key = p_event_key
    where invoice = p_invoice;
  end if;

  return v_inserted_count > 0;
end;
$$;

revoke all on function public.record_ghn_tracking_event(text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_ghn_tracking_event(text, text, text, text, text, timestamptz)
  to service_role;
