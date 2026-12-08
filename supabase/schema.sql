-- =====================================================================
-- Kanto 3D · Esquema de base de datos para Supabase
-- Cómo usarlo: Supabase → tu proyecto → SQL Editor → New query →
-- pega todo este archivo → Run. Se puede ejecutar más de una vez.
-- =====================================================================

-- ---------- Perfiles (taller, precios y plan de cada carpintero) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  workshop jsonb not null default '{}'::jsonb,
  catalog jsonb,
  plan text not null default 'basico' check (plan in ('basico', 'pro')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "perfil: ver el propio" on public.profiles;
create policy "perfil: ver el propio" on public.profiles for select using (auth.uid() = id);
drop policy if exists "perfil: crear el propio" on public.profiles;
create policy "perfil: crear el propio" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "perfil: editar el propio" on public.profiles;
create policy "perfil: editar el propio" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- El carpintero no puede cambiarse el plan a sí mismo (solo el sistema de pagos)
create or replace function public.protect_plan() returns trigger
language plpgsql as $$
begin
  if new.plan is distinct from old.plan and coalesce(auth.role(), '') <> 'service_role' then
    new.plan := old.plan;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists protect_plan on public.profiles;
create trigger protect_plan before update on public.profiles for each row execute function public.protect_plan();

-- Crear el perfil automáticamente al registrarse
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Proyectos ----------
create table if not exists public.projects (
  id text primary key,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default '',
  status text not null default 'borrador',
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  share_token text unique,
  shared_snapshot jsonb,
  shared_at timestamptz,
  client_response jsonb,
  approved_at timestamptz
);
create index if not exists projects_owner_idx on public.projects (owner, updated_at desc);

alter table public.projects enable row level security;

drop policy if exists "proyectos: solo el dueño" on public.projects;
create policy "proyectos: solo el dueño" on public.projects for all
  using (owner = auth.uid()) with check (owner = auth.uid());

-- Si el cliente ya aprobó, una copia vieja del carpintero no puede devolver el estado a borrador/enviado
create or replace function public.keep_approval() returns trigger
language plpgsql as $$
begin
  if old.approved_at is not null and new.approved_at is not null and new.status in ('borrador', 'enviado') then
    new.status := old.status;
  end if;
  return new;
end $$;
drop trigger if exists keep_approval on public.projects;
create trigger keep_approval before update on public.projects for each row execute function public.keep_approval();

-- ---------- Enlace público para el cliente ----------
-- El cliente NO tiene cuenta: solo puede leer la copia compartida (sin costos)
-- y dejar su respuesta, siempre a través de estas dos funciones.

create or replace function public.get_shared_project(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'snapshot', shared_snapshot,
    'response', client_response,
    'approved_at', approved_at
  )
  from public.projects
  where share_token = p_token and not deleted and shared_snapshot is not null
  limit 1;
$$;

create or replace function public.respond_shared_project(p_token text, p_response jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_action text := p_response->>'action';
begin
  if p_token is null or length(p_token) < 16 then return false; end if;
  if v_action not in ('aprobar', 'cambios') then return false; end if;
  if pg_column_size(p_response) > 4000 then return false; end if;

  update public.projects set
    client_response = p_response || jsonb_build_object('at', now()),
    approved_at = case when v_action = 'aprobar' then now() else approved_at end,
    status = case when v_action = 'aprobar' then 'aprobado' else status end,
    updated_at = now()
  where share_token = p_token and not deleted and shared_snapshot is not null and approved_at is null;

  return found;
end $$;

revoke all on function public.get_shared_project(text) from public;
revoke all on function public.respond_shared_project(text, jsonb) from public;
grant execute on function public.get_shared_project(text) to anon, authenticated;
grant execute on function public.respond_shared_project(text, jsonb) to anon, authenticated;

-- ---------- Asistente de IA: conteo de uso diario ----------
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
-- sin políticas: solo la función del servidor (service_role) puede tocar esta tabla

create or replace function public.ai_use(p_user uuid, p_day date) returns int
language sql security definer set search_path = public as $$
  insert into public.ai_usage (user_id, day, count) values (p_user, p_day, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count;
$$;
revoke all on function public.ai_use(uuid, date) from public, anon, authenticated;
grant execute on function public.ai_use(uuid, date) to service_role;
