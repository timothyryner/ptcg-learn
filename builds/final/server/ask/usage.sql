-- Counts the helper's questions per day, so a stuck button or a leaked code cannot run up a bill.
create table if not exists public.ptcg_ask_usage (day date primary key, asked int not null default 0);
alter table public.ptcg_ask_usage enable row level security; -- no policies: only the server may touch it

create or replace function public.ptcg_ask_take(daily int) returns boolean
language sql security definer set search_path = '' as $$
  with counted as (
    insert into public.ptcg_ask_usage as u (day, asked) values (current_date, 1)
    on conflict (day) do update set asked = u.asked + 1 where u.asked < daily
    returning 1
  )
  select exists (select 1 from counted) and daily > 0;
$$;
revoke all on function public.ptcg_ask_take(int) from public, anon, authenticated;
grant execute on function public.ptcg_ask_take(int) to service_role;
