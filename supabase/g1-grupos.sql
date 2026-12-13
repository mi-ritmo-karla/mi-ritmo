-- =========================================================
-- Mi Ritmo · Etapa G1: grupos de entrenamiento
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez sin problema.
-- =========================================================

-- Grupos (hasta 5 personas)
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null check (char_length(name) between 1 and 40),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Integrantes: cada persona está en un solo grupo a la vez.
-- Solo se guarda lo que se comparte: nombre visible, y desde G2 días y ejercicios.
-- Nunca salud, peso, ánimo ni molestias.
create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  share jsonb not null default '{}'::jsonb,
  trained_on date,
  joined_at timestamptz not null default now()
);
create index if not exists members_group_idx on public.members(group_id);

-- Grupo de la persona que pregunta (se usa en las reglas de privacidad)
create or replace function public.my_group() returns uuid
language sql stable security definer set search_path = '' as $$
  select group_id from public.members where user_id = auth.uid()
$$;

-- Reglas de privacidad: cada persona solo ve su propio grupo
alter table public.groups enable row level security;
alter table public.members enable row level security;

drop policy if exists "ver mi grupo" on public.groups;
create policy "ver mi grupo" on public.groups for select to authenticated
  using (id = public.my_group());

drop policy if exists "ver integrantes de mi grupo" on public.members;
create policy "ver integrantes de mi grupo" on public.members for select to authenticated
  using (group_id = public.my_group());

drop policy if exists "editar mis datos" on public.members;
create policy "editar mis datos" on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Nadie sin cuenta puede tocar las tablas; con cuenta solo se puede leer
-- y cambiar el propio nombre, lo compartido y el día que entrenó.
revoke all on public.groups, public.members from anon, authenticated;
grant select on public.groups, public.members to authenticated;
grant update (name, share, trained_on) on public.members to authenticated;

-- Crear un grupo: devuelve el código para invitar
create or replace function public.create_group(p_group_name text, p_member_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_code text; v_id uuid;
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'ya_en_grupo'; end if;
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.groups where code = v_code);
  end loop;
  insert into public.groups (code, name, created_by) values (v_code, trim(p_group_name), auth.uid()) returning id into v_id;
  insert into public.members (user_id, group_id, name) values (auth.uid(), v_id, trim(p_member_name));
  return json_build_object('id', v_id, 'code', v_code);
end $$;

-- Unirse con un código (máximo 5 personas)
create or replace function public.join_group(p_code text, p_member_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare v_group public.groups; v_current uuid;
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  select * into v_group from public.groups where code = upper(trim(p_code)) for update;
  if not found then raise exception 'codigo_invalido'; end if;
  select group_id into v_current from public.members where user_id = auth.uid();
  if v_current = v_group.id then return json_build_object('id', v_group.id, 'code', v_group.code); end if;
  if v_current is not null then raise exception 'ya_en_grupo'; end if;
  if (select count(*) from public.members where group_id = v_group.id) >= 5 then raise exception 'grupo_lleno'; end if;
  insert into public.members (user_id, group_id, name) values (auth.uid(), v_group.id, trim(p_member_name));
  return json_build_object('id', v_group.id, 'code', v_group.code);
end $$;

-- Salir del grupo: borra lo que la persona compartía. Si el grupo queda vacío, se borra.
create or replace function public.leave_group()
returns void language plpgsql security definer set search_path = '' as $$
declare v_group uuid;
begin
  delete from public.members where user_id = auth.uid() returning group_id into v_group;
  if v_group is not null and not exists (select 1 from public.members where group_id = v_group) then
    delete from public.groups where id = v_group;
  end if;
end $$;

-- Borrar mi cuenta: sale del grupo y borra el correo del servidor
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sin_sesion'; end if;
  perform public.leave_group();
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.my_group(), public.create_group(text, text), public.join_group(text, text),
  public.leave_group(), public.delete_my_account() from public, anon;
grant execute on function public.my_group(), public.create_group(text, text), public.join_group(text, text),
  public.leave_group(), public.delete_my_account() to authenticated;
