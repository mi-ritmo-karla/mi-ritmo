-- =========================================================
-- Mi Ritmo · Cuenta: respaldo de todos los datos de cada persona
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez sin problema.
-- =========================================================

-- Una fila por persona con todos sus datos de la app
create table if not exists public.user_data (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Cada persona solo puede ver y cambiar su propia fila
alter table public.user_data enable row level security;
drop policy if exists "mis datos" on public.user_data;
create policy "mis datos" on public.user_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_data from anon, authenticated;
grant select, insert, update, delete on public.user_data to authenticated;

-- Guardar: solo si nadie más guardó entremedio (por ejemplo, desde otro aparato).
-- Si alguien guardó antes, devuelve ok=false y la app junta ambos cambios.
create or replace function public.save_data(p_data jsonb, p_base timestamptz)
returns json language plpgsql security invoker set search_path = '' as $$
declare v_cur timestamptz; v_now timestamptz := clock_timestamp();
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  if pg_column_size(p_data) > 3000000 then raise exception 'muy_grande'; end if;
  select updated_at into v_cur from public.user_data where user_id = auth.uid() for update;
  if found and p_base is distinct from v_cur then
    return json_build_object('ok', false, 'updated_at', v_cur);
  end if;
  insert into public.user_data (user_id, data, updated_at) values (auth.uid(), p_data, v_now)
    on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at;
  return json_build_object('ok', true, 'updated_at', v_now);
end $$;

revoke all on function public.save_data(jsonb, timestamptz) from public, anon;
grant execute on function public.save_data(jsonb, timestamptz) to authenticated;

-- Al borrar la cuenta (delete_my_account), esta fila se borra sola (on delete cascade).
