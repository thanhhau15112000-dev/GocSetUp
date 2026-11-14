create table if not exists public.customer_return_requests (
  id uuid primary key default gen_random_uuid(),
  invoice text not null unique references public.payment_orders(invoice) on update cascade on delete cascade,
  account_email text not null references public.accounts(email) on update cascade on delete cascade,
  reason text not null check (reason in ('damaged', 'wrong_item', 'not_as_described', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'received', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_return_requests_account_created_idx
  on public.customer_return_requests(account_email, created_at desc);

alter table public.customer_return_requests enable row level security;
revoke all on public.customer_return_requests from public, anon, authenticated;
grant all on public.customer_return_requests to service_role;
