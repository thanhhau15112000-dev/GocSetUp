alter table public.payment_orders
  add column if not exists shipping_address_snapshot jsonb,
  add column if not exists ghn_order_code text unique,
  add column if not exists ghn_status text,
  add column if not exists ghn_status_updated_at timestamptz,
  add column if not exists ghn_webhook_event_key text,
  add column if not exists ghn_shipping_fee bigint check (ghn_shipping_fee is null or ghn_shipping_fee >= 0),
  add column if not exists ghn_expected_delivery_at timestamptz,
  add column if not exists ghn_parcel jsonb;

create table if not exists public.delivery_addresses (
  account_email text primary key references public.accounts(email) on update cascade on delete cascade,
  recipient_name text not null check (length(btrim(recipient_name)) between 2 and 120),
  recipient_phone text not null check (recipient_phone ~ '^[0-9]{9,15}$'),
  address_line text not null check (length(btrim(address_line)) between 5 and 300),
  province_id integer not null check (province_id > 0),
  province_name text not null check (length(btrim(province_name)) between 2 and 120),
  ward_id integer not null check (ward_id > 0),
  ward_name text not null check (length(btrim(ward_name)) between 2 and 120),
  updated_at timestamptz not null default now()
);

alter table public.delivery_addresses enable row level security;
revoke all on public.delivery_addresses from public, anon, authenticated;
grant all on public.delivery_addresses to service_role;
