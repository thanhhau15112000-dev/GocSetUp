create table public.categories (
  id text primary key,
  position integer not null default 0,
  record jsonb not null check (jsonb_typeof(record) = 'object')
);

create table public.products (
  id text primary key,
  slug text not null unique,
  category_id text not null references public.categories(id) on update cascade on delete restrict,
  stock_quantity integer not null check (stock_quantity >= 0),
  processed_payment_invoices text[] not null default '{}',
  position integer not null default 0,
  record jsonb not null check (jsonb_typeof(record) = 'object')
);

create index products_category_id_idx on public.products(category_id);

create table public.sales (
  id text primary key,
  position integer not null default 0,
  record jsonb not null check (jsonb_typeof(record) = 'object')
);

create table public.accounts (
  email text primary key check (email = lower(email)),
  name text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  password_salt text not null,
  password_hash text not null,
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.payment_orders (
  invoice text primary key,
  account_email text references public.accounts(email) on update cascade on delete set null,
  status text not null check (status in ('pending', 'paid', 'paid_stock_issue')),
  created_at timestamptz not null,
  paid_at timestamptz,
  amount bigint not null check (amount > 0),
  currency text not null check (currency = 'VND'),
  transaction_id text unique,
  items jsonb not null check (jsonb_typeof(items) = 'array')
);

create index payment_orders_account_paid_idx on public.payment_orders(account_email, paid_at desc)
  where status in ('paid', 'paid_stock_issue');
create index payment_orders_paid_at_idx on public.payment_orders(paid_at desc)
  where status in ('paid', 'paid_stock_issue');

create table public.legacy_purchase_history (
  id uuid primary key default gen_random_uuid(),
  account_email text not null references public.accounts(email) on update cascade on delete cascade,
  invoice text not null,
  status text not null check (status in ('paid', 'paid_stock_issue')),
  created_at timestamptz,
  paid_at timestamptz,
  amount bigint not null check (amount > 0),
  currency text not null check (currency = 'VND'),
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  imported_at timestamptz not null default now(),
  unique (account_email, invoice)
);

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.accounts enable row level security;
alter table public.payment_orders enable row level security;
alter table public.legacy_purchase_history enable row level security;

grant usage on schema public to service_role;
revoke all on public.categories, public.products, public.sales, public.accounts,
  public.payment_orders, public.legacy_purchase_history from public, anon, authenticated;
grant all on public.categories, public.products, public.sales, public.accounts,
  public.payment_orders, public.legacy_purchase_history to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.apply_paid_order(
  p_invoice text,
  p_transaction_id text,
  p_amount bigint,
  p_paid_at timestamptz
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_order public.payment_orders%rowtype;
  v_item record;
  v_stock integer;
  v_processed text[];
  v_conflict_invoice text;
begin
  select * into v_order
  from public.payment_orders
  where invoice = p_invoice
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_order.status in ('paid', 'paid_stock_issue') then
    if v_order.transaction_id = p_transaction_id then
      return jsonb_build_object('ok', true, 'duplicate', true, 'status', v_order.status);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'already_paid');
  end if;

  if v_order.status <> 'pending' or v_order.amount <> p_amount then
    return jsonb_build_object('ok', false, 'reason', 'amount_or_status');
  end if;
  if jsonb_array_length(v_order.items) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'amount_or_status');
  end if;

  select invoice into v_conflict_invoice
  from public.payment_orders
  where transaction_id = p_transaction_id and invoice <> p_invoice;
  if found then
    return jsonb_build_object('ok', false, 'reason', 'transaction_reused');
  end if;

  begin
    update public.payment_orders
    set transaction_id = p_transaction_id
    where invoice = p_invoice;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'transaction_reused');
  end;

  for v_item in
    select item->>'productId' as product_id, sum((item->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(v_order.items) as entries(item)
    group by item->>'productId'
    order by item->>'productId'
  loop
    select stock_quantity, processed_payment_invoices into v_stock, v_processed
    from public.products
    where id = v_item.product_id
    for update;

    if not found then
      update public.payment_orders
      set status = 'paid_stock_issue', paid_at = p_paid_at
      where invoice = p_invoice;
      return jsonb_build_object('ok', true, 'status', 'paid_stock_issue');
    end if;
    if p_invoice = any(v_processed) then
      continue;
    end if;
    if v_stock < v_item.quantity then
      update public.payment_orders
      set status = 'paid_stock_issue', paid_at = p_paid_at
      where invoice = p_invoice;
      return jsonb_build_object('ok', true, 'status', 'paid_stock_issue');
    end if;
  end loop;

  for v_item in
    select item->>'productId' as product_id, sum((item->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(v_order.items) as entries(item)
    group by item->>'productId'
    order by item->>'productId'
  loop
    update public.products
    set stock_quantity = stock_quantity - v_item.quantity,
        processed_payment_invoices = case
          when p_invoice = any(processed_payment_invoices) then processed_payment_invoices
          else array_append(processed_payment_invoices, p_invoice)
        end,
        record = jsonb_set(
          jsonb_set(
            jsonb_set(record, '{stockQuantity}', to_jsonb(stock_quantity - v_item.quantity), true),
            '{processedPaymentInvoices}',
            to_jsonb(case
              when p_invoice = any(processed_payment_invoices) then processed_payment_invoices
              else array_append(processed_payment_invoices, p_invoice)
            end),
            true
          ),
          '{sold}',
          to_jsonb(coalesce((record->>'sold')::integer, 0) + v_item.quantity),
          true
        )
    where id = v_item.product_id
      and not (p_invoice = any(processed_payment_invoices));
  end loop;

  update public.payment_orders
  set status = 'paid', paid_at = p_paid_at
  where invoice = p_invoice;

  return jsonb_build_object('ok', true, 'status', 'paid');
end;
$$;

revoke all on function public.apply_paid_order(text, text, bigint, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_paid_order(text, text, bigint, timestamptz) to service_role;
