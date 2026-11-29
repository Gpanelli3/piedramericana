-- Borrador automático del presupuesto nuevo, guardado en el servidor para retomarlo
-- desde cualquier computadora. Uno por usuario; solo lo ve y lo toca su dueño.

create table public.presupuesto_borradores (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  borrador jsonb not null,
  guardado_en timestamptz not null default now()
);

comment on table public.presupuesto_borradores is
  'Presupuesto nuevo a medio cargar (autoguardado del formulario). Se borra al guardarlo o descartarlo.';

alter table public.presupuesto_borradores enable row level security;

revoke all on public.presupuesto_borradores from anon, public;
grant select, insert, update, delete on public.presupuesto_borradores to authenticated;

create policy borrador_propio on public.presupuesto_borradores
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Mismo candado que el resto de las tablas (ver 20261129200000_seguridad_accesos.sql).
create policy solo_usuarios_activos on public.presupuesto_borradores
  as restrictive for all to authenticated
  using ((select public.es_usuario_activo()))
  with check ((select public.es_usuario_activo()));
