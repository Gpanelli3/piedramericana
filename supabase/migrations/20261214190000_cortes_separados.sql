-- Conciliación: trabajos que se decidió cortar cada uno con su plancha.
-- Solo guarda la decisión: no toca reservas ni planchas. Si entra otro trabajo de la misma
-- piedra, deja de estar cubierto por la decisión y la propuesta vuelve a aparecer.
create table public.cortes_separados (
  id uuid primary key default gen_random_uuid(),
  ot_ids uuid[] not null check (cardinality(ot_ids) > 0),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create index cortes_separados_ot_ids_idx on public.cortes_separados using gin (ot_ids);

alter table public.cortes_separados enable row level security;
revoke all on public.cortes_separados from anon, public;
grant select, insert, delete on public.cortes_separados to authenticated;

create policy cortes_separados_auth on public.cortes_separados
  for all to authenticated using (true) with check (true);
create policy solo_usuarios_activos on public.cortes_separados
  as restrictive for all to authenticated
  using ((select public.es_usuario_activo()))
  with check ((select public.es_usuario_activo()));
