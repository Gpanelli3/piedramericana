-- Conciliación: una plancha compartida por varias OTs.
-- Es opcional: las OTs que no pasan por acá siguen con su reserva de siempre
-- (chapas_inventario.ot_reserva_id). En una compartida, esa columna apunta a una de las OTs
-- y el resto sale de cortes_compartidos_ots.

create table public.cortes_compartidos (
  id uuid primary key default gen_random_uuid(),
  -- Cortes aprobados juntos: se deshacen juntos.
  aprobacion_id uuid not null,
  chapa_id uuid not null references public.chapas_inventario (id) on delete cascade,
  material_label text not null default '',
  -- Dibujo del corte (piezas ubicadas y sobrantes).
  plancha jsonb not null,
  -- De qué OT y cliente es cada pieza.
  piezas jsonb not null default '[]'::jsonb,
  estado text not null default 'aprobado' check (estado in ('aprobado', 'cortado', 'anulado')),
  motivo_anulacion text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index cortes_compartidos_chapa_aprobada_idx
  on public.cortes_compartidos (chapa_id) where estado = 'aprobado';
create index cortes_compartidos_aprobacion_idx on public.cortes_compartidos (aprobacion_id);

create table public.cortes_compartidos_ots (
  corte_id uuid not null references public.cortes_compartidos (id) on delete cascade,
  ot_id uuid not null references public.ordenes_trabajo (id) on delete cascade,
  -- Lo que la OT tenía antes de aprobar, para poder deshacer.
  chapas_previas uuid[] not null default '{}',
  plan_previo jsonb,
  primary key (corte_id, ot_id)
);

create index cortes_compartidos_ots_ot_idx on public.cortes_compartidos_ots (ot_id);

alter table public.cortes_compartidos enable row level security;
alter table public.cortes_compartidos_ots enable row level security;

revoke all on public.cortes_compartidos, public.cortes_compartidos_ots from anon, public;
grant select, insert, update, delete on public.cortes_compartidos, public.cortes_compartidos_ots
  to authenticated;

create policy cortes_compartidos_auth on public.cortes_compartidos
  for all to authenticated using (true) with check (true);
create policy solo_usuarios_activos on public.cortes_compartidos
  as restrictive for all to authenticated
  using ((select public.es_usuario_activo()))
  with check ((select public.es_usuario_activo()));

create policy cortes_compartidos_ots_auth on public.cortes_compartidos_ots
  for all to authenticated using (true) with check (true);
create policy solo_usuarios_activos on public.cortes_compartidos_ots
  as restrictive for all to authenticated
  using ((select public.es_usuario_activo()))
  with check ((select public.es_usuario_activo()));

-- ─── Aprobar ─────────────────────────────────────────────────────────────────────────────────
-- p_cortes:  [{ chapa_id, material_label, plancha, piezas, ot_ids }]
-- p_liberar: planchas que esas OTs tenían reservadas y dejan de usar
-- p_planes:  { ot_id: plan de corte de la OT }
create function public.aprobar_cortes_compartidos(p_cortes jsonb, p_liberar uuid[], p_planes jsonb)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_aprobacion uuid := gen_random_uuid();
  v_ots uuid[];
  v_chapas uuid[];
  v_liberar uuid[] := coalesce(p_liberar, '{}');
  v_corte jsonb;
  v_corte_id uuid;
  v_ot uuid;
  v_n integer;
begin
  select array_agg(distinct o::uuid) into v_ots
  from jsonb_array_elements(p_cortes) c, jsonb_array_elements_text(c -> 'ot_ids') o;
  select array_agg((c ->> 'chapa_id')::uuid) into v_chapas from jsonb_array_elements(p_cortes) c;
  if v_ots is null or v_chapas is null then
    raise exception 'No hay cortes para aprobar.';
  end if;
  if v_chapas && v_liberar then
    raise exception 'Una plancha no se puede usar y liberar a la vez.';
  end if;

  perform 1 from ordenes_trabajo where id = any (v_ots) order by id for update;
  perform 1 from chapas_inventario where id = any (v_chapas || v_liberar) order by id for update;

  select count(*) into v_n from ordenes_trabajo
  where id = any (v_ots) and medidas_confirmadas and not bloqueada
    and etapa in ('medicion', 'corte') and estado not in ('cancelled', 'done');
  if v_n <> cardinality(v_ots) then
    raise exception 'Alguna orden ya no está lista para cortar. Actualizá la pantalla.';
  end if;

  if exists (
    select 1 from cortes_compartidos_ots co join cortes_compartidos c on c.id = co.corte_id
    where co.ot_id = any (v_ots) and c.estado <> 'anulado'
  ) then
    raise exception 'Alguna orden ya tiene un corte aprobado. Actualizá la pantalla.';
  end if;

  select count(*) into v_n from chapas_inventario
  where id = any (v_chapas)
    and (estado = 'Disponible' or (estado = 'Reservada' and ot_reserva_id = any (v_ots)));
  if v_n <> cardinality(v_chapas) then
    raise exception 'Alguna plancha ya no está disponible. Actualizá la pantalla.';
  end if;

  select count(*) into v_n from chapas_inventario
  where id = any (v_liberar) and estado = 'Reservada' and ot_reserva_id = any (v_ots);
  if v_n <> cardinality(v_liberar) then
    raise exception 'Cambió la reserva de alguna plancha. Actualizá la pantalla.';
  end if;

  -- Guarda el corte y lo que cada OT tenía antes de tocar las planchas.
  for v_corte in select * from jsonb_array_elements(p_cortes) loop
    insert into cortes_compartidos (aprobacion_id, chapa_id, material_label, plancha, piezas)
    values (
      v_aprobacion, (v_corte ->> 'chapa_id')::uuid, coalesce(v_corte ->> 'material_label', ''),
      v_corte -> 'plancha', coalesce(v_corte -> 'piezas', '[]'::jsonb)
    )
    returning id into v_corte_id;

    insert into cortes_compartidos_ots (corte_id, ot_id, chapas_previas, plan_previo)
    select v_corte_id, o.id,
      coalesce((
        select array_agg(ch.id) from chapas_inventario ch
        where ch.id = any (v_chapas || v_liberar) and ch.estado = 'Reservada' and ch.ot_reserva_id = o.id
      ), '{}'),
      o.plan_corte
    from ordenes_trabajo o
    where o.id in (select x::uuid from jsonb_array_elements_text(v_corte -> 'ot_ids') x);
  end loop;

  -- Los sobrantes previstos de los planes anteriores ya no corresponden.
  delete from chapas_inventario
  where estado = 'Prevista' and ot_reserva_id = any (v_ots) and chapa_origen_id = any (v_chapas || v_liberar);

  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
  select id, ot_reserva_id, 'liberacion', 'Liberada ' || bulto || ' por corte compartido', auth.uid()
  from chapas_inventario where id = any (v_liberar);

  update chapas_inventario
  set estado = 'Disponible', ot_reserva_id = null, updated_at = now()
  where id = any (v_liberar);

  for v_corte in select * from jsonb_array_elements(p_cortes) loop
    update chapas_inventario
    set estado = 'Reservada', ot_reserva_id = (v_corte -> 'ot_ids' ->> 0)::uuid, updated_at = now()
    where id = (v_corte ->> 'chapa_id')::uuid;

    insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
    select ch.id, x::uuid, 'reserva', 'Reservada ' || ch.bulto || ' en corte compartido', auth.uid()
    from chapas_inventario ch, jsonb_array_elements_text(v_corte -> 'ot_ids') x
    where ch.id = (v_corte ->> 'chapa_id')::uuid;
  end loop;

  foreach v_ot in array v_ots loop
    update ordenes_trabajo
    set plan_corte = p_planes -> v_ot::text, requiere_reserva_stock = false, actualizado_en = now()
    where id = v_ot;
  end loop;

  return v_aprobacion;
end;
$$;

-- ─── Deshacer ────────────────────────────────────────────────────────────────────────────────
-- Suelta las planchas compartidas y le devuelve a cada OT la que tenía, si sigue libre.
create function public.anular_aprobacion_corte(p_aprobacion_id uuid, p_motivo text)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_chapas uuid[];
  v_fila record;
begin
  -- Primero el corte y después las planchas: así el aviso de abajo no lo vuelve a anular.
  with a as (
    update cortes_compartidos
    set estado = 'anulado', motivo_anulacion = p_motivo, updated_at = now()
    where aprobacion_id = p_aprobacion_id and estado = 'aprobado'
    returning id, chapa_id
  )
  select array_agg(chapa_id) into v_chapas from a;
  if v_chapas is null then
    return;
  end if;

  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
  select id, ot_reserva_id, 'liberacion', 'Liberada ' || bulto || ' · ' || p_motivo, auth.uid()
  from chapas_inventario where id = any (v_chapas) and estado = 'Reservada';

  update chapas_inventario
  set estado = 'Disponible', ot_reserva_id = null, updated_at = now()
  where id = any (v_chapas) and estado = 'Reservada';

  for v_fila in
    select distinct on (co.ot_id) co.ot_id, co.chapas_previas, co.plan_previo
    from cortes_compartidos_ots co
    join cortes_compartidos c on c.id = co.corte_id
    join ordenes_trabajo o on o.id = co.ot_id
    where c.aprobacion_id = p_aprobacion_id and c.chapa_id = any (v_chapas)
      and o.estado not in ('cancelled', 'done')
    order by co.ot_id
  loop
    insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
    select id, v_fila.ot_id, 'reserva', 'Reservada ' || bulto, auth.uid()
    from chapas_inventario where id = any (v_fila.chapas_previas) and estado = 'Disponible';

    update chapas_inventario
    set estado = 'Reservada', ot_reserva_id = v_fila.ot_id, updated_at = now()
    where id = any (v_fila.chapas_previas) and estado = 'Disponible';

    update ordenes_trabajo
    set plan_corte = v_fila.plan_previo,
        requiere_reserva_stock = not exists (
          select 1 from chapas_inventario where ot_reserva_id = v_fila.ot_id and estado = 'Reservada'
        ),
        actualizado_en = now()
    where id = v_fila.ot_id;
  end loop;
end;
$$;

-- ─── Cortar ──────────────────────────────────────────────────────────────────────────────────
-- La primera OT que sale de Corte da de baja la plancha y carga los sobrantes; las demás no
-- repiten nada. Devuelve las planchas compartidas de la OT (vacío si no comparte ninguna).
create function public.cortar_compartidos_de_ot(p_ot_id uuid)
returns uuid[]
language plpgsql
set search_path = public
as $$
declare
  v_corte record;
  v_chapa chapas_inventario%rowtype;
  v_sob jsonb;
  v_largo numeric;
  v_ancho numeric;
  v_idx integer;
  v_bulto text;
  v_nueva uuid;
begin
  for v_corte in
    select c.* from cortes_compartidos c
    where c.estado = 'aprobado'
      and exists (select 1 from cortes_compartidos_ots co where co.corte_id = c.id and co.ot_id = p_ot_id)
    order by c.id
    for update of c
  loop
    select * into v_chapa from chapas_inventario where id = v_corte.chapa_id for update;
    if v_chapa.estado <> 'Reservada' then
      raise exception 'La plancha % ya no está reservada.', v_chapa.bulto;
    end if;

    update cortes_compartidos set estado = 'cortado', updated_at = now() where id = v_corte.id;
    update chapas_inventario
    set estado = 'Usada', motivo_estado = 'Consumida en corte', updated_at = now()
    where id = v_chapa.id;
    insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
    values (v_chapa.id, p_ot_id, 'consumo', 'Consumida ' || v_chapa.bulto || ' en corte compartido', auth.uid());

    v_idx := 1;
    for v_sob in select * from jsonb_array_elements(coalesce(v_corte.plancha -> 'sobrantes', '[]'::jsonb)) loop
      v_largo := (v_sob ->> 'largoCm')::numeric;
      v_ancho := (v_sob ->> 'anchoCm')::numeric;
      continue when v_largo is null or v_ancho is null or v_largo <= 0 or v_ancho <= 0;
      loop
        v_bulto := v_chapa.bulto || '-R' || v_idx;
        v_idx := v_idx + 1;
        exit when not exists (select 1 from chapas_inventario where bulto = v_bulto);
      end loop;

      insert into chapas_inventario (
        bulto, material_id, material_label, largo_cm, ancho_cm, espesor_cm, estado, lote_codigo,
        remito_line_id, chapa_origen_id, origen_placa, precio_m2, motivo_estado
      ) values (
        v_bulto, v_chapa.material_id, v_chapa.material_label, v_largo, v_ancho, v_chapa.espesor_cm,
        'Disponible', v_chapa.lote_codigo, v_chapa.remito_line_id, v_chapa.id, v_chapa.origen_placa,
        v_chapa.precio_m2, 'Retazo de ' || v_chapa.bulto
      ) returning id into v_nueva;

      insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_by)
      values (v_nueva, p_ot_id, 'retazo_alta',
        'Retazo ' || v_bulto || ' ' || v_largo || '×' || v_ancho || ' cm (origen ' || v_chapa.bulto || ')',
        auth.uid());
      insert into stock_scraps (
        accion, ingreso_tipo, material_id, material_label, cantidad, n_chapa, observacion, created_by
      ) values (
        'Reingresar', 'Recorte de corte', v_chapa.material_id, v_chapa.material_label, 1, v_bulto,
        v_largo || '×' || v_ancho || ' cm · OT', auth.uid()
      );
    end loop;
  end loop;

  return coalesce((
    select array_agg(distinct c.chapa_id)
    from cortes_compartidos c join cortes_compartidos_ots co on co.corte_id = c.id
    where co.ot_id = p_ot_id and c.estado = 'cortado'
  ), '{}');
end;
$$;

-- ─── Anulación automática ────────────────────────────────────────────────────────────────────
-- Si la plancha se rompe o se libera por otro lado, o se cancela una OT, la aprobación no vale.
create function public.trg_anular_corte_por_chapa()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_aprobacion uuid;
begin
  select aprobacion_id into v_aprobacion from cortes_compartidos
  where chapa_id = new.id and estado = 'aprobado';
  if found then
    perform anular_aprobacion_corte(v_aprobacion, 'La plancha dejó de estar reservada');
  end if;
  return null;
end;
$$;

create trigger anular_corte_por_chapa
  after update of estado on public.chapas_inventario
  for each row when (old.estado = 'Reservada' and new.estado <> 'Reservada')
  execute function public.trg_anular_corte_por_chapa();

create function public.trg_anular_corte_por_ot()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_aprobacion uuid;
begin
  for v_aprobacion in
    select distinct c.aprobacion_id
    from cortes_compartidos c join cortes_compartidos_ots co on co.corte_id = c.id
    where co.ot_id = new.id and c.estado = 'aprobado'
  loop
    perform anular_aprobacion_corte(v_aprobacion, 'Se canceló una orden');
  end loop;
  return null;
end;
$$;

create trigger anular_corte_por_ot
  after update of estado on public.ordenes_trabajo
  for each row when (old.estado <> 'cancelled' and new.estado = 'cancelled')
  execute function public.trg_anular_corte_por_ot();

revoke execute on function public.aprobar_cortes_compartidos(jsonb, uuid[], jsonb) from public, anon;
revoke execute on function public.anular_aprobacion_corte(uuid, text) from public, anon;
revoke execute on function public.cortar_compartidos_de_ot(uuid) from public, anon;
revoke execute on function public.trg_anular_corte_por_chapa() from public, anon;
revoke execute on function public.trg_anular_corte_por_ot() from public, anon;
grant execute on function public.aprobar_cortes_compartidos(jsonb, uuid[], jsonb) to authenticated;
grant execute on function public.anular_aprobacion_corte(uuid, text) to authenticated;
grant execute on function public.cortar_compartidos_de_ot(uuid) to authenticated;
