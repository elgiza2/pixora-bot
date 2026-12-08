-- Pixora — Supabase schema. Run in the Supabase SQL editor (free project).
-- Writes go through the SERVICE_ROLE key only; the anon key is never used for writes.

create table if not exists public.users (
  telegram_id bigint primary key,
  first_name text not null default '',
  credits integer not null default 0,
  free_used boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.generations (
  id bigint generated always as identity primary key,
  telegram_id bigint not null references public.users (telegram_id),
  prompt text not null,
  style text not null default 'none',
  image_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists generations_user_idx on public.generations (telegram_id, created_at desc);

create table if not exists public.payments (
  id bigint generated always as identity primary key,
  telegram_id bigint not null references public.users (telegram_id),
  stars integer not null,
  credits integer not null,
  charge_id text not null default '',
  payload text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments (telegram_id, created_at desc);

-- Row Level Security: keep it ON and add NO public policies.
-- The server uses the service-role key (bypasses RLS); the anon key can read nothing.
alter table public.users enable row level security;
alter table public.generations enable row level security;
alter table public.payments enable row level security;
