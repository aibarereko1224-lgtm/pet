-- 在 Supabase SQL Editor 执行一次。重复执行会保留已导入的码和使用次数。
begin;

create table if not exists public.activation_codes (
  code text primary key,
  max_uses integer not null default 2 check (max_uses >= 0),
  used_count integer not null default 0 check (used_count >= 0),
  created_at timestamptz not null default now()
);

alter table public.activation_codes enable row level security;
revoke all on table public.activation_codes from public, anon, authenticated;

create or replace function public.verify_and_use_code(p_code text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with redeemed as (
    update public.activation_codes
    set used_count = used_count + 1
    where code = pg_catalog.upper(pg_catalog.btrim(p_code))
      and used_count < max_uses
    returning 1
  )
  select exists (select 1 from redeemed);
$$;

revoke all on function public.verify_and_use_code(text) from public, anon, authenticated;
grant execute on function public.verify_and_use_code(text) to anon, authenticated;

commit;
