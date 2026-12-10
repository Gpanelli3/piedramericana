-- =====================================================================
-- Datos DEMO (ficticios) para ver el sistema en movimiento.
-- Todo lo cargado acá se reconoce por:
--   · clientes:            nombre que empieza con "DEMO - "
--   · materiales/empleados/bachas: notas = 'DEMO'
--   · planchas:            bulto que empieza con "DEMO-"
--   · gastos/tareas:       texto que incluye "DEMO"
-- Para sacarlo todo: scripts/demo/borrar-datos-demo.sql
-- Fecha de referencia: semana del 7 al 19 de diciembre de 2026.
-- =====================================================================

-- ---------- Ayudas (solo viven durante esta ejecución) ----------
create or replace function pg_temp.demo_item(alto numeric, ancho numeric, cant int, precio numeric,
  articulo uuid default 'ce49dedc-b712-4ca3-9f83-b87765fdd127')
returns jsonb language sql as $$
  select jsonb_build_object('key', gen_random_uuid(), 'altoM', alto::text, 'anchoM', ancho::text,
    'cantidad', cant::text, 'articuloId', articulo, 'modoIngreso', 'dimensiones',
    'desperdicioPct', '0', 'precioUnitario', precio::text);
$$;

-- Bacha (mano de obra) y Mano de obra/colocación, por unidad
create or replace function pg_temp.demo_bacha_mo(precio numeric) returns jsonb language sql as $$
  select pg_temp.demo_item(0, 0, 1, precio, 'ff8aeaae-495f-481b-b510-feaf042a7966');
$$;
create or replace function pg_temp.demo_colocacion(precio numeric) returns jsonb language sql as $$
  select pg_temp.demo_item(0, 0, 1, precio, 'f438b116-e7a8-4b89-ba5c-84832024d378');
$$;

create or replace function pg_temp.demo_orden(k uuid, titulo text, mat_id uuid, mat_label text,
  dir text, items jsonb, lleva_bacha boolean, bacha_origen text, fecha_entrega text, fecha_medicion text)
returns jsonb language sql as $$
  select jsonb_build_object(
    'key', k, 'nafe', '', 'fecha', '', 'items', items, 'obsMec', '', 'titulo', titulo,
    'bachaId', '', 'obraLat', null, 'obraLng', null, 'mEntrega', true, 'totalMec', '1',
    'mMedicion', true, 'planCorte', null, 'tecnicoId', '', 'excluirMec', false,
    'llevaBacha', lleva_bacha, 'materialId', mat_id, 'bachaOrigen', coalesce(bacha_origen, 'propia'),
    'mColocacion', true, 'fechaEntrega', coalesce(fecha_entrega, ''), 'planoAdjunto', null,
    'direccionObra', dir, 'fechaMedicion', coalesce(fecha_medicion, ''), 'materialLibre', '',
    'panelExpandido', true, 'referenciaObra', '', 'tipoColocacion', 'bajo',
    'chapaSugeridaId', null, 'piedraDelCliente', false, 'chapaSugeridaBulto', '',
    'chapaSugeridaLabel', '', 'obraFormattedAddress', dir);
$$;

-- Total de una lista de órdenes: piezas por m² (alto x ancho x cant x precio), el resto por unidad
create or replace function pg_temp.demo_total(ordenes jsonb) returns numeric language sql as $$
  select coalesce(sum(
    case when (i->>'articuloId') = 'ce49dedc-b712-4ca3-9f83-b87765fdd127'
      then (i->>'altoM')::numeric * (i->>'anchoM')::numeric * (i->>'cantidad')::numeric * (i->>'precioUnitario')::numeric
      else (i->>'cantidad')::numeric * (i->>'precioUnitario')::numeric end), 0)
  from jsonb_array_elements(ordenes) o, jsonb_array_elements(o->'items') i;
$$;
create or replace function pg_temp.demo_m2(ordenes jsonb) returns numeric language sql as $$
  select round(coalesce(sum((i->>'altoM')::numeric * (i->>'anchoM')::numeric * (i->>'cantidad')::numeric), 0), 3)
  from jsonb_array_elements(ordenes) o, jsonb_array_elements(o->'items') i
  where (i->>'articuloId') = 'ce49dedc-b712-4ca3-9f83-b87765fdd127';
$$;

-- Crea cliente + presupuesto (la medición se crea sola por trigger). Devuelve el id del presupuesto.
create or replace function pg_temp.demo_presupuesto(cliente text, contacto text, tel text, email text,
  dir text, numero text, moneda text, status presupuesto_estado, creado timestamptz, ordenes jsonb,
  obs text, origen text, fecha_entrega text default '', fecha_medicion text default '',
  agente_ret boolean default false, ret_pct numeric default null)
returns uuid language plpgsql as $$
declare
  cli uuid; pres uuid; tot numeric := pg_temp.demo_total(ordenes); m2 numeric := pg_temp.demo_m2(ordenes);
  vend uuid := 'b0925012-24f9-483c-8f63-a41fa6034851';
  lista uuid := 'dfff6a8c-2ac0-4be7-93b1-871e3fe89fec';
  dolar numeric := 1600;
begin
  insert into clients (name, contact_name, email, phone, address, notes, created_at, es_agente_retencion, retencion_porcentaje)
  values (cliente, contacto, email, tel, dir, 'DEMO', creado, agente_ret, ret_pct)
  returning id into cli;

  insert into presupuestos (numero, cliente, telefono_cliente, email_cliente, origen_cliente, lista_precio_id,
    moneda, cotizacion_usd, total, status, payload, notas, created_by, created_at, updated_at, client_id, nro_version)
  values (numero, cliente, tel, email, origen, lista, moneda, dolar, tot, status,
    jsonb_build_object(
      'tel', tel, 'email', email, 'ordenes', ordenes, 'version', 1, 'contacto', contacto,
      'dolarHoy', dolar, 'clienteId', cli, 'direccion', dir,
      'logistica', jsonb_build_object('fechaCoord', '', 'observacion', '', 'fechaEntrega', coalesce(fecha_entrega, ''),
                                      'fechaMedicion', coalesce(fecha_medicion, '')),
      'vendedorId', vend, 'comisionPct', '', 'monedaFinal', case when moneda = 'usd' then 'dolares' else 'pesos' end,
      'obsCabecera', obs, 'origenVentas', origen, 'clienteNombre', cliente,
      'lineasResumen', jsonb_build_array(
        jsonb_build_object('id', 'piedra', 'label', 'Piedra / chapa del material', 'monto', tot::text, 'moneda', moneda),
        jsonb_build_object('id', 'mo', 'label', 'Mano de obra y pulido', 'monto', '0', 'moneda', moneda),
        jsonb_build_object('id', 'perf', 'label', 'Perforaciones (trasforos)', 'monto', '0', 'moneda', moneda),
        jsonb_build_object('id', 'flete', 'label', 'Fletes e insumos', 'monto', '0', 'moneda', moneda)),
      'listaPrecioId', lista, 'mEntregaGlobal', false, 'totalMecGlobal', '0', 'vendedorNombre', 'Gonzalo Panelli',
      'mMedicionGlobal', false, 'obsServiciosMec', '', 'totalPresupuesto', tot, 'mColocacionGlobal', false,
      'monedaPresupuesto', moneda, 'descuentoGlobalPct', '',
      'totalArsEquivalente', case when moneda = 'usd' then tot * dolar else tot end,
      'totalUsdEquivalente', case when moneda = 'usd' then tot else round(tot / dolar, 2) end,
      'cotizacionMixtaActiva', true, 'materialM2Presupuesto', m2, 'materialTonEstimadoPresupuesto', null),
    null, vend, creado, creado, cli, 1)
  returning id into pres;

  insert into presupuesto_versiones (presupuesto_id, nro, total, m2, payload, created_at)
  select pres, 1, tot, m2, p.payload, creado from presupuestos p where p.id = pres;

  return pres;
end $$;

-- Cobro de una venta + su movimiento en Finanzas
create or replace function pg_temp.demo_pago(venta uuid, numero text, monto numeric, moneda text, fecha date,
  metodo text, cuenta uuid, es_sena boolean, ret_pct numeric default null)
returns void language plpgsql as $$
declare pago uuid; ret numeric := 0; neto numeric;
begin
  if ret_pct is not null then ret := round(monto * ret_pct / 100, 2); end if;
  neto := monto - ret;
  insert into ventas_pagos (venta_id, monto, moneda, fecha, metodo, es_sena, nota, cuenta_id, retencion_porcentaje, retencion_monto, created_at)
  values (venta, monto, moneda, fecha, metodo, es_sena, case when es_sena then 'Seña' end, cuenta, ret_pct, ret, fecha + time '11:00')
  returning id into pago;
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, referencia_tipo, referencia_id,
    concepto, metodo, acreditacion, created_at)
  values (cuenta, 'ingreso', neto, moneda, fecha, 'Cobro ' || numero || ' · ' || metodo, 'venta_pago', pago,
    'trabajo', metodo, case when metodo = 'tarjeta' then 'pendiente' else 'no_aplica' end, fecha + time '11:00');
end $$;

-- Gasto manual en Finanzas
create or replace function pg_temp.demo_gasto(cuenta uuid, monto numeric, moneda text, fecha date, descripcion text,
  concepto text, metodo text)
returns void language sql as $$
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, concepto, metodo, acreditacion,
    created_by, created_at)
  values (cuenta, 'egreso', monto, moneda, fecha, descripcion || ' (DEMO)', concepto, metodo, 'no_aplica',
    'b0925012-24f9-483c-8f63-a41fa6034851', fecha + time '10:00');
$$;

-- Plancha en stock
create or replace function pg_temp.demo_chapa(bulto text, mat uuid, label text, largo numeric, ancho numeric,
  lote text, estado inventory_slab_estado, origen origen_placa, precio numeric, ot uuid default null,
  motivo text default null, origen_chapa uuid default null)
returns uuid language sql as $$
  insert into chapas_inventario (bulto, material_id, material_label, largo_cm, ancho_cm, lote_codigo, estado,
    ot_reserva_id, motivo_estado, chapa_origen_id, origen_placa, espesor_cm, precio_m2, created_at, updated_at)
  values (bulto, mat, label, largo, ancho, lote, estado, ot, motivo, origen_chapa, origen, 2, precio,
    timestamptz '2026-11-05 10:00-03', now())
  returning id;
$$;

-- ---------- Carga ----------
do $$
declare
  -- cuentas existentes
  c_ef_ars uuid := 'e2b5c168-d164-4791-9a46-a7ee73d785eb';
  c_ef_usd uuid := 'c6f8842f-d077-4673-9898-40062027dc3a';
  c_tr_ars uuid := 'e71645b7-3405-4320-aeb3-647c397bb43f';
  c_tr_usd uuid := '799101fe-7bb0-4ab5-b826-e6760e0b6334';
  c_tj_ars uuid := '9b4264c5-5985-41eb-bb8f-8e67d0b3e643';
  c_ch_ars uuid := 'eee8bae4-274f-49df-8d80-55bcf22d1373';
  yo uuid := 'b0925012-24f9-483c-8f63-a41fa6034851';

  m_gris uuid; m_negro uuid; m_sile uuid; m_carr uuid; m_dek uuid;
  e_med uuid; e_cor uuid; e_pro uuid; e_ins uuid;
  p uuid; v uuid; ot uuid; ot2 uuid; ch uuid; med uuid; ev uuid; b uuid; k uuid; k2 uuid; o jsonb;
begin
  -- Materiales
  insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
  values ('Granito Gris Mara', 'm2', 'otra_piedra', 20, 'Granito', 'GR-GM', 95, 'piedra', 'DEMO') returning id into m_gris;
  insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
  values ('Granito Negro Brasil', 'm2', 'otra_piedra', 20, 'Granito', 'GR-NB', 140, 'piedra', 'DEMO') returning id into m_negro;
  insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
  values ('Silestone Blanco Norte', 'm2', 'agglomerado_otro', 20, 'Cuarzo', 'SI-BN', 260, 'piedra', 'DEMO') returning id into m_sile;
  insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
  values ('Mármol Blanco Carrara', 'm2', 'marmol', 20, 'Mármol', 'MA-CA', 210, 'piedra', 'DEMO') returning id into m_carr;
  insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
  values ('Dekton Laurent', 'm2', 'agglomerado_otro', 12, 'Ultracompacto', 'DK-LA', 380, 'piedra', 'DEMO') returning id into m_dek;

  -- Empleados
  insert into empleados (nombre, apellido, telefono, fecha_ingreso, puesto, sueldo_base, activo, notas)
  values ('Martín', 'Sosa', '2604 555-101', '2023-03-01', 'medidor', 1050000, true, 'DEMO') returning id into e_med;
  insert into empleados (nombre, apellido, telefono, fecha_ingreso, puesto, sueldo_base, activo, notas)
  values ('Diego', 'Fernández', '2604 555-102', '2021-08-16', 'cortador', 1150000, true, 'DEMO') returning id into e_cor;
  insert into empleados (nombre, apellido, telefono, fecha_ingreso, puesto, sueldo_base, activo, notas)
  values ('Lucas', 'Herrera', '2604 555-103', '2024-02-05', 'produccion', 980000, true, 'DEMO') returning id into e_pro;
  insert into empleados (nombre, apellido, telefono, fecha_ingreso, puesto, sueldo_base, activo, notas)
  values ('Ramón', 'Quiroga', '2604 555-104', '2019-11-11', 'instalador', 1200000, true, 'DEMO') returning id into e_ins;

  -- Stock libre (planchas enteras y retazos)
  perform pg_temp.demo_chapa('DEMO-GM-001', m_gris, 'Granito Gris Mara', 280, 170, 'L-2611', 'Disponible', 'nacional', 95);
  perform pg_temp.demo_chapa('DEMO-GM-002', m_gris, 'Granito Gris Mara', 280, 170, 'L-2611', 'Disponible', 'nacional', 95);
  perform pg_temp.demo_chapa('DEMO-GM-003', m_gris, 'Granito Gris Mara', 275, 165, 'L-2611', 'Disponible', 'nacional', 95);
  perform pg_temp.demo_chapa('DEMO-GM-004', m_gris, 'Granito Gris Mara', 290, 175, 'L-2612', 'Disponible', 'nacional', 98);
  perform pg_temp.demo_chapa('DEMO-NB-001', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Disponible', 'importado', 140);
  perform pg_temp.demo_chapa('DEMO-NB-002', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Disponible', 'importado', 140);
  perform pg_temp.demo_chapa('DEMO-NB-003', m_negro, 'Granito Negro Brasil', 295, 178, 'L-2608', 'Bloqueada', 'importado', 140,
    null, 'Fisura en una esquina, revisar con proveedor');
  perform pg_temp.demo_chapa('DEMO-SI-001', m_sile, 'Silestone Blanco Norte', 306, 140, 'SB-0921', 'Disponible', 'importado', 260);
  perform pg_temp.demo_chapa('DEMO-SI-002', m_sile, 'Silestone Blanco Norte', 306, 140, 'SB-0921', 'Disponible', 'importado', 260);
  perform pg_temp.demo_chapa('DEMO-CA-001', m_carr, 'Mármol Blanco Carrara', 270, 160, 'IT-4410', 'Disponible', 'importado', 210);
  perform pg_temp.demo_chapa('DEMO-CA-002', m_carr, 'Mármol Blanco Carrara', 265, 158, 'IT-4410', 'Disponible', 'importado', 210);
  perform pg_temp.demo_chapa('DEMO-DK-001', m_dek, 'Dekton Laurent', 320, 144, 'DK-7702', 'Disponible', 'importado', 380);
  ch := pg_temp.demo_chapa('DEMO-GM-090', m_gris, 'Granito Gris Mara', 280, 170, 'L-2605', 'Usada', 'nacional', 95);
  perform pg_temp.demo_chapa('DEMO-GM-090-R1', m_gris, 'Granito Gris Mara', 120, 62, 'L-2605', 'Disponible', 'nacional', 95, null, null, ch);
  perform pg_temp.demo_chapa('DEMO-GM-090-R2', m_gris, 'Granito Gris Mara', 85, 45, 'L-2605', 'Disponible', 'nacional', 95, null, null, ch);

  -- Bachas propias en depósito
  insert into bachas_inventario (origen, modelo, medidas, ubicacion, estado, notas, precio_venta, moneda) values
    ('propia', 'Johnson Luxor E50', '50 x 34 cm', 'Estantería A1', 'disponible', 'DEMO', 185000, 'ars'),
    ('propia', 'Johnson Luxor E50', '50 x 34 cm', 'Estantería A1', 'disponible', 'DEMO', 185000, 'ars'),
    ('propia', 'Johnson Quadra Q71', '71 x 44 cm (doble)', 'Estantería A2', 'disponible', 'DEMO', 340000, 'ars'),
    ('propia', 'Mi Pileta 4401', '44 x 37 cm', 'Estantería B1', 'disponible', 'DEMO', 98000, 'ars');

  -- ================= PRESUPUESTOS SIN VENTA =================
  -- 1) Pendiente, recién enviado
  o := jsonb_build_array(pg_temp.demo_orden(gen_random_uuid(), 'Mesada cocina en L', m_gris, 'Granito Gris Mara',
        'Av. Hipólito Yrigoyen 1450, San Rafael', jsonb_build_array(pg_temp.demo_item(2.40, 0.62, 1, 290000),
        pg_temp.demo_item(1.35, 0.62, 1, 290000), pg_temp.demo_bacha_mo(65000), pg_temp.demo_colocacion(180000)),
        true, 'propia', '', ''));
  p := pg_temp.demo_presupuesto('DEMO - Familia Rinaldi', 'Silvina Rinaldi', '2604 555-201', 'demo.rinaldi@example.com',
        'Av. Hipólito Yrigoyen 1450, San Rafael', 'PR-2026-7101', 'ars', 'pendiente', '2026-12-08 17:20-03', o,
        'Cliente compara con otra marmolería. Llamar el viernes.', 'Instagram');
  insert into seguimiento_presupuestos (presupuesto_id, fecha_contacto, canal, resultado, notas, proxima_accion, created_by)
  values (p, '2026-12-09', 'whatsapp', 'pensando', 'Le parece caro el Gris Mara, consultar opción Negro Brasil.', '2026-12-11', yo);

  -- 2) Pendiente, estudio de arquitectura (baño en mármol)
  o := jsonb_build_array(pg_temp.demo_orden(gen_random_uuid(), 'Vanitory baño principal', m_carr, 'Mármol Blanco Carrara',
        'Barrio Los Álamos, lote 34, San Rafael', jsonb_build_array(pg_temp.demo_item(1.60, 0.55, 1, 480000),
        pg_temp.demo_item(1.60, 0.10, 1, 480000), pg_temp.demo_colocacion(120000)), false, 'propia', '', ''));
  p := pg_temp.demo_presupuesto('DEMO - Estudio Morales Arquitectura', 'Arq. Paula Morales', '2604 555-202', 'demo.morales@example.com',
        'Barrio Los Álamos, lote 34, San Rafael', 'PR-2026-7102', 'ars', 'pendiente', '2026-12-03 11:05-03', o,
        'Obra de casa nueva; si aprueban, después vienen la cocina y la escalera.', 'Referido');
  insert into seguimiento_presupuestos (presupuesto_id, fecha_contacto, canal, resultado, notas, proxima_accion, created_by)
  values (p, '2026-12-05', 'telefono', 'interesado', 'Esperan muestra física del Carrara.', '2026-12-12', yo);

  -- 3) Rechazado
  o := jsonb_build_array(pg_temp.demo_orden(gen_random_uuid(), 'Isla cocina', m_sile, 'Silestone Blanco Norte',
        'Calle Chile 820, San Rafael', jsonb_build_array(pg_temp.demo_item(2.20, 1.00, 1, 620000), pg_temp.demo_colocacion(150000)),
        false, 'propia', '', ''));
  p := pg_temp.demo_presupuesto('DEMO - Laura Giménez', 'Laura Giménez', '2604 555-203', 'demo.gimenez@example.com',
        'Calle Chile 820, San Rafael', 'PR-2026-7103', 'ars', 'rechazado', '2026-11-18 09:40-03', o,
        'Rechazado: eligió madera para la isla.', 'Web');

  -- 4) Aprobado, a la espera de la seña
  o := jsonb_build_array(pg_temp.demo_orden(gen_random_uuid(), 'Mesada lavadero', m_negro, 'Granito Negro Brasil',
        'Av. Mitre 2215, San Rafael', jsonb_build_array(pg_temp.demo_item(1.80, 0.60, 1, 360000), pg_temp.demo_bacha_mo(65000)),
        true, 'cliente', '', ''));
  p := pg_temp.demo_presupuesto('DEMO - Carlos Ferreyra', 'Carlos Ferreyra', '2604 555-204', 'demo.ferreyra@example.com',
        'Av. Mitre 2215, San Rafael', 'PR-2026-7104', 'ars', 'aprobado', '2026-12-04 15:30-03', o,
        'Aprobó por WhatsApp, pasa a señar la semana que viene.', 'Local');

  -- ================= VENTAS EN MEDICIÓN =================
  -- 5) Medición mañana
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada cocina y desayunador', m_gris, 'Granito Gris Mara',
        'Barrio Pueblo Diamante, casa 12, San Rafael', jsonb_build_array(pg_temp.demo_item(3.10, 0.62, 1, 290000),
        pg_temp.demo_item(1.20, 0.45, 1, 290000), pg_temp.demo_bacha_mo(65000), pg_temp.demo_colocacion(180000)),
        true, 'propia', '2026-12-28', '2026-12-11'));
  p := pg_temp.demo_presupuesto('DEMO - Familia Ortiz', 'Javier Ortiz', '2604 555-205', 'demo.ortiz@example.com',
        'Barrio Pueblo Diamante, casa 12, San Rafael', 'PR-2026-7105', 'ars', 'aprobado', '2026-12-01 10:15-03', o,
        '', 'Facebook', '2026-12-28', '2026-12-11');
  insert into ventas (presupuesto_id, estado, created_at, updated_at) values (p, 'en_medicion', '2026-12-02 12:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7105', 600000, 'ars', '2026-12-02', 'transferencia', c_tr_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, id_cliente, fecha_programada, notas,
    creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen, bacha_colocacion, tipo_entrega)
  select v, 'Mesada cocina y desayunador', 'pending', 'medicion', false, false, client_id, '2026-12-28 12:00+00',
    'OT desde venta (PR-2026-7105).', '2026-12-02 12:00-03', now(), true, false, k::text, 'normal', true, 'propia', 'bajo', 'colocacion'
  from presupuestos where id = p;
  update presupuesto_mediciones set estado = 'listo_para_medir', solicitado_por = yo, solicitado_en = '2026-12-02 12:05-03',
    fecha_programada = '2026-12-11' where presupuesto_id = p returning id into med;
  insert into planificacion_eventos (tipo, medicion_id, venta_id, fecha, hora_desde, hora_hasta, direccion, notas, estado, created_by)
  values ('medicion', med, v, '2026-12-11', '10:00', '11:00', 'Barrio Pueblo Diamante, casa 12, San Rafael',
    'Llevar plantilla para el desayunador.', 'pendiente', yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_med);

  -- 6) Medición la semana que viene
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada baño de servicio', m_carr, 'Mármol Blanco Carrara',
        'Las Heras 455, San Rafael', jsonb_build_array(pg_temp.demo_item(1.20, 0.50, 1, 480000), pg_temp.demo_bacha_mo(65000),
        pg_temp.demo_colocacion(90000)), true, 'cliente', '2026-12-30', '2026-12-15'));
  p := pg_temp.demo_presupuesto('DEMO - Valeria Domínguez', 'Valeria Domínguez', '2604 555-206', 'demo.dominguez@example.com',
        'Las Heras 455, San Rafael', 'PR-2026-7106', 'ars', 'aprobado', '2026-12-05 18:00-03', o,
        'La bacha la trae la clienta.', 'Instagram', '2026-12-30', '2026-12-15');
  insert into ventas (presupuesto_id, estado, created_at, updated_at) values (p, 'en_medicion', '2026-12-07 10:30-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7106', 250000, 'ars', '2026-12-07', 'efectivo', c_ef_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, id_cliente, fecha_programada, notas,
    creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen, bacha_colocacion, tipo_entrega)
  select v, 'Mesada baño de servicio', 'pending', 'medicion', false, false, client_id, '2026-12-30 12:00+00',
    'OT desde venta (PR-2026-7106).', '2026-12-07 10:30-03', now(), true, false, k::text, 'normal', true, 'cliente', 'bajo', 'colocacion'
  from presupuestos where id = p;
  update presupuesto_mediciones set estado = 'listo_para_medir', solicitado_por = yo, solicitado_en = '2026-12-07 10:35-03',
    fecha_programada = '2026-12-15' where presupuesto_id = p returning id into med;
  insert into planificacion_eventos (tipo, medicion_id, venta_id, fecha, hora_desde, hora_hasta, direccion, estado, created_by)
  values ('medicion', med, v, '2026-12-15', '16:00', '17:00', 'Las Heras 455, San Rafael', 'pendiente', yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_med);

  -- ================= VENTAS EN PRODUCCIÓN =================
  -- 7) Constructora (agente de retención), dos OTs en corte, planchas reservadas
  k := gen_random_uuid(); k2 := gen_random_uuid();
  o := jsonb_build_array(
        pg_temp.demo_orden(k, 'Depto 3B · Mesada cocina', m_negro, 'Granito Negro Brasil', 'Edificio Torre Andes, Av. San Martín 1180, San Rafael',
          jsonb_build_array(pg_temp.demo_item(2.80, 0.60, 1, 360000), pg_temp.demo_bacha_mo(65000)), true, 'cliente', '2026-12-18', ''),
        pg_temp.demo_orden(k2, 'Depto 3B · Barra desayunador', m_negro, 'Granito Negro Brasil', 'Edificio Torre Andes, Av. San Martín 1180, San Rafael',
          jsonb_build_array(pg_temp.demo_item(1.90, 0.45, 1, 360000)), false, 'propia', '2026-12-18', ''));
  p := pg_temp.demo_presupuesto('DEMO - Constructora Andes SRL', 'Ing. Rubén Paez', '2604 555-207', 'demo.andes@example.com',
        'Av. San Martín 1180, San Rafael', 'PR-2026-7107', 'ars', 'aprobado', '2026-11-12 09:00-03', o,
        'Primer departamento de 8. Facturar a la constructora.', 'Referido', '2026-12-18', '', true, 3);
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-20 16:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-20 16:00-03', '2026-11-14 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7107', 450000, 'ars', '2026-11-14', 'transferencia', c_tr_ars, true, 3);
  perform pg_temp.demo_pago(v, 'PR-2026-7107', 300000, 'ars', '2026-12-04', 'cheque', c_ch_ars, false, 3);
  select client_id into b from presupuestos where id = p;
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen,
    bacha_colocacion, tipo_entrega)
  values (v, 'Depto 3B · Mesada cocina', 'in_progress', 'corte', false, true, '2026-11-20 16:00-03', b, '2026-12-18 12:00+00',
    'OT desde venta (PR-2026-7107).', '2026-11-14 10:00-03', now(), false, false, k::text, 'normal', true, 'cliente', 'bajo', 'colocacion')
  returning id into ot;
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, tipo_entrega)
  values (v, 'Depto 3B · Barra desayunador', 'in_progress', 'corte', false, true, '2026-11-20 16:00-03', b, '2026-12-18 12:00+00',
    'OT desde venta (PR-2026-7107).', '2026-11-14 10:00-03', now(), false, false, k2::text, 'normal', false, 'colocacion')
  returning id into ot2;
  insert into bachas_inventario (origen, cliente_nombre, cliente_id, modelo, medidas, ubicacion, estado, ot_id, notas)
  values ('cliente', 'DEMO - Constructora Andes SRL', b, 'Johnson Luxor E50 (provista por la obra)', '50 x 34 cm', 'Estantería C1',
    'asignada', ot, 'DEMO') returning id into b;
  update ordenes_trabajo set bacha_id = b where id = ot;
  ch := pg_temp.demo_chapa('DEMO-NB-010', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Reservada', 'importado', 140, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values (ch, ot, 'reserva', 'Reservada DEMO-NB-010 · lote L-2608', '2026-11-20 16:10-03');
  ch := pg_temp.demo_chapa('DEMO-NB-011', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Reservada', 'importado', 140, ot2);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values (ch, ot2, 'reserva', 'Reservada DEMO-NB-011 · lote L-2608', '2026-11-20 16:10-03');
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, direccion, estado, created_by)
  values ('entrega', ot, v, '2026-12-18', '09:00', '12:00', 'Edificio Torre Andes, Av. San Martín 1180, San Rafael', 'pendiente', yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins), (ev, e_pro);
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, direccion, estado, created_by)
  values ('entrega', ot2, v, '2026-12-18', '09:00', '12:00', 'Edificio Torre Andes, Av. San Martín 1180, San Rafael', 'pendiente', yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins), (ev, e_pro);

  -- 8) En corte, lleva bacha propia pero todavía no se asignó → "Falta bacha"
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada cocina con bacha doble', m_sile, 'Silestone Blanco Norte',
        'Pasaje Los Olivos 77, Rama Caída', jsonb_build_array(pg_temp.demo_item(2.60, 0.62, 1, 620000), pg_temp.demo_bacha_mo(65000),
        pg_temp.demo_colocacion(180000)), true, 'propia', '2026-12-21', ''));
  p := pg_temp.demo_presupuesto('DEMO - Hernán Vidal', 'Hernán Vidal', '2604 555-208', 'demo.vidal@example.com',
        'Pasaje Los Olivos 77, Rama Caída', 'PR-2026-7108', 'ars', 'aprobado', '2026-11-20 12:00-03', o,
        'Quiere bacha doble Johnson; confirmar modelo.', 'Local', '2026-12-21', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-27 11:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-27 11:00-03', '2026-11-22 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7108', 800000, 'ars', '2026-11-22', 'tarjeta', c_tj_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen,
    bacha_colocacion, tipo_entrega)
  select v, 'Mesada cocina con bacha doble', 'in_progress', 'corte', false, true, '2026-11-27 11:00-03', client_id, '2026-12-21 12:00+00',
    'OT desde venta (PR-2026-7108).', '2026-11-22 10:00-03', now(), false, false, k::text, 'normal', true, 'propia', 'bajo', 'colocacion'
  from presupuestos where id = p returning id into ot;
  ch := pg_temp.demo_chapa('DEMO-SI-010', m_sile, 'Silestone Blanco Norte', 306, 140, 'SB-0921', 'Reservada', 'importado', 260, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values (ch, ot, 'reserva', 'Reservada DEMO-SI-010 · lote SB-0921', '2026-11-27 11:20-03');

  -- 9) En producción (pulido), plancha ya cortada
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada cocina recta', m_gris, 'Granito Gris Mara',
        'Comandante Salas 1630, San Rafael', jsonb_build_array(pg_temp.demo_item(2.90, 0.62, 1, 185), pg_temp.demo_bacha_mo(40),
        pg_temp.demo_colocacion(110)), true, 'propia', '2026-12-17', ''));
  p := pg_temp.demo_presupuesto('DEMO - Sofía Martínez', 'Sofía Martínez', '2604 555-209', 'demo.martinez@example.com',
        'Comandante Salas 1630, San Rafael', 'PR-2026-7109', 'usd', 'aprobado', '2026-11-10 16:45-03', o,
        '', 'Instagram', '2026-12-17', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-18 10:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-18 10:00-03', '2026-11-12 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7109', 250, 'usd', '2026-11-12', 'efectivo', c_ef_usd, true);
  perform pg_temp.demo_pago(v, 'PR-2026-7109', 150, 'usd', '2026-12-03', 'transferencia', c_tr_usd, false);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen,
    bacha_colocacion, tipo_entrega)
  select v, 'Mesada cocina recta', 'in_progress', 'produccion', false, true, '2026-11-18 10:00-03', client_id, '2026-12-17 12:00+00',
    'OT desde venta (PR-2026-7109).', '2026-11-12 10:00-03', now(), false, false, k::text, 'normal', true, 'propia', 'bajo', 'colocacion'
  from presupuestos where id = p returning id into ot;
  insert into bachas_inventario (origen, modelo, medidas, ubicacion, estado, ot_id, notas, precio_venta, moneda)
  values ('propia', 'Johnson Luxor E37', '37 x 34 cm', 'Taller', 'asignada', ot, 'DEMO', 165000, 'ars') returning id into b;
  update ordenes_trabajo set bacha_id = b where id = ot;
  ch := pg_temp.demo_chapa('DEMO-GM-011', m_gris, 'Granito Gris Mara', 280, 170, 'L-2611', 'Usada', 'nacional', 95, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values
    (ch, ot, 'reserva', 'Reservada DEMO-GM-011 · lote L-2611', '2026-11-18 10:20-03'),
    (ch, ot, 'consumo', 'Cortada DEMO-GM-011 · lote L-2611', '2026-12-04 09:30-03');
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, direccion, estado, created_by)
  values ('entrega', ot, v, '2026-12-17', 'Comandante Salas 1630, San Rafael', 'pendiente', yo);

  -- 10) Venta retenida (pausada a pedido del cliente)
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesadas cocina y lavadero', m_negro, 'Granito Negro Brasil',
        'Ruta 143 km 4, Cuadro Nacional', jsonb_build_array(pg_temp.demo_item(3.40, 0.62, 1, 360000), pg_temp.demo_item(1.50, 0.60, 1, 360000),
        pg_temp.demo_bacha_mo(65000), pg_temp.demo_bacha_mo(65000), pg_temp.demo_colocacion(220000)), true, 'cliente', '', ''));
  p := pg_temp.demo_presupuesto('DEMO - Familia Castro', 'Roberto Castro', '2604 555-210', 'demo.castro@example.com',
        'Ruta 143 km 4, Cuadro Nacional', 'PR-2026-7110', 'ars', 'aprobado', '2026-11-05 10:00-03', o,
        '', 'Referido', '', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-14 15:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-14 15:00-03', '2026-11-07 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7110', 900000, 'ars', '2026-11-07', 'transferencia', c_tr_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen, bacha_colocacion, tipo_entrega)
  select v, 'Mesadas cocina y lavadero', 'in_progress', 'corte', true, true, '2026-11-14 15:00-03', client_id,
    'Cliente pidió frenar hasta que terminen los muebles (aprox. enero).', '2026-11-07 10:00-03', now(), false, false, k::text,
    'normal', true, 'cliente', 'bajo', 'colocacion'
  from presupuestos where id = p returning id into ot;
  ch := pg_temp.demo_chapa('DEMO-NB-012', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Reservada', 'importado', 140, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values (ch, ot, 'reserva', 'Reservada DEMO-NB-012 · lote L-2608', '2026-11-14 15:20-03');

  -- 11) En logística: entrega mañana (retira con flete propio)
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Barra y mesada de cocina del restó', m_dek, 'Dekton Laurent',
        'Av. Bartolomé Mitre 640, San Rafael', jsonb_build_array(pg_temp.demo_item(3.20, 0.70, 1, 520), pg_temp.demo_item(2.10, 0.60, 1, 520),
        pg_temp.demo_colocacion(150)), false, 'propia', '2026-12-11', ''));
  p := pg_temp.demo_presupuesto('DEMO - Restó La Bodeguita', 'Federico Lucero', '2604 555-211', 'demo.bodeguita@example.com',
        'Av. Bartolomé Mitre 640, San Rafael', 'PR-2026-7111', 'usd', 'aprobado', '2026-10-28 13:00-03', o,
        'Colocar antes de las 11, abren al mediodía.', 'Web', '2026-12-11', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-06 09:30-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-06 09:30-03', '2026-10-30 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7111', 1000, 'usd', '2026-11-02', 'transferencia', c_tr_usd, true);
  perform pg_temp.demo_pago(v, 'PR-2026-7111', 800, 'usd', '2026-12-01', 'efectivo', c_ef_usd, false);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, tipo_entrega)
  select v, 'Barra y mesada de cocina del restó', 'in_progress', 'despacho', false, true, '2026-11-06 09:30-03', client_id, '2026-12-11 12:00+00',
    'OT desde venta (PR-2026-7111).', '2026-10-30 10:00-03', now(), false, false, k::text, 'normal', false, 'colocacion'
  from presupuestos where id = p returning id into ot;
  ch := pg_temp.demo_chapa('DEMO-DK-010', m_dek, 'Dekton Laurent', 320, 144, 'DK-7702', 'Usada', 'importado', 380, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values
    (ch, ot, 'reserva', 'Reservada DEMO-DK-010 · lote DK-7702', '2026-11-06 09:40-03'),
    (ch, ot, 'consumo', 'Cortada DEMO-DK-010 · lote DK-7702', '2026-11-25 10:00-03');
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, direccion, notas, estado, created_by)
  values ('entrega', ot, v, '2026-12-11', '08:00', '11:00', 'Av. Bartolomé Mitre 640, San Rafael', 'Entrar por la cochera de atrás.', 'pendiente', yo)
  returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins), (ev, e_pro);

  -- 12) En logística: colocación el lunes
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada cocina en U', m_gris, 'Granito Gris Mara',
        'Barrio Municipal, manzana F casa 8, Monte Comán', jsonb_build_array(pg_temp.demo_item(2.50, 0.62, 1, 290000),
        pg_temp.demo_item(1.80, 0.62, 1, 290000), pg_temp.demo_item(1.20, 0.62, 1, 290000), pg_temp.demo_bacha_mo(65000),
        pg_temp.demo_colocacion(250000)), true, 'cliente', '2026-12-14', ''));
  p := pg_temp.demo_presupuesto('DEMO - Gabriel Torres', 'Gabriel Torres', '2604 555-212', 'demo.torres@example.com',
        'Barrio Municipal, manzana F casa 8, Monte Comán', 'PR-2026-7112', 'ars', 'aprobado', '2026-11-03 17:00-03', o,
        'Zona rural: sumar viático.', 'Facebook', '2026-12-14', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-11-11 10:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'en_produccion', '2026-11-11 10:00-03', '2026-11-04 10:00-03', now()) returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7112', 1000000, 'ars', '2026-11-04', 'efectivo', c_ef_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen,
    bacha_colocacion, tipo_entrega)
  select v, 'Mesada cocina en U', 'in_progress', 'despacho', false, true, '2026-11-11 10:00-03', client_id, '2026-12-14 12:00+00',
    'OT desde venta (PR-2026-7112).', '2026-11-04 10:00-03', now(), false, false, k::text, 'normal', true, 'cliente', 'bajo', 'colocacion'
  from presupuestos where id = p returning id into ot;
  select client_id into b from presupuestos where id = p;
  insert into bachas_inventario (origen, cliente_nombre, cliente_id, modelo, medidas, ubicacion, estado, ot_id, notas)
  values ('cliente', 'DEMO - Gabriel Torres', b, 'Mi Pileta 5002 (del cliente)', '50 x 40 cm', 'Taller', 'asignada', ot, 'DEMO') returning id into b;
  update ordenes_trabajo set bacha_id = b where id = ot;
  ch := pg_temp.demo_chapa('DEMO-GM-012', m_gris, 'Granito Gris Mara', 280, 170, 'L-2611', 'Usada', 'nacional', 95, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values
    (ch, ot, 'reserva', 'Reservada DEMO-GM-012 · lote L-2611', '2026-11-11 10:15-03'),
    (ch, ot, 'consumo', 'Cortada DEMO-GM-012 · lote L-2611', '2026-11-28 09:00-03');
  perform pg_temp.demo_chapa('DEMO-GM-012-R1', m_gris, 'Granito Gris Mara', 140, 55, 'L-2611', 'Disponible', 'nacional', 95, null, null, ch);
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, direccion, estado, created_by)
  values ('entrega', ot, v, '2026-12-14', '14:00', '17:00', 'Barrio Municipal, manzana F casa 8, Monte Comán', 'pendiente', yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins), (ev, e_cor);

  -- ================= VENTAS ENTREGADAS =================
  -- 13) Entregada la semana pasada, pagada completa
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada baño y zócalos', m_carr, 'Mármol Blanco Carrara',
        'Godoy Cruz 345, San Rafael', jsonb_build_array(pg_temp.demo_item(1.40, 0.55, 1, 480000), pg_temp.demo_item(2.40, 0.10, 1, 480000),
        pg_temp.demo_bacha_mo(65000), pg_temp.demo_colocacion(90000)), true, 'cliente', '2026-12-04', ''));
  p := pg_temp.demo_presupuesto('DEMO - Patricia Luna', 'Patricia Luna', '2604 555-213', 'demo.luna@example.com',
        'Godoy Cruz 345, San Rafael', 'PR-2026-7113', 'ars', 'aprobado', '2026-10-20 11:00-03', o, '', 'Local', '2026-12-04', '');
  update presupuesto_mediciones set estado = 'medido', medido_por = yo, medido_en = '2026-10-29 10:00-03' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'entregado', '2026-10-29 10:00-03', '2026-10-22 10:00-03', '2026-12-04 13:00-03') returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7113', 300000, 'ars', '2026-10-22', 'efectivo', c_ef_ars, true);
  perform pg_temp.demo_pago(v, 'PR-2026-7113', 339800, 'ars', '2026-12-04', 'transferencia', c_tr_ars, false);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, bacha_origen,
    bacha_colocacion, tipo_entrega, entregada_en)
  select v, 'Mesada baño y zócalos', 'done', 'despacho', false, true, '2026-10-29 10:00-03', client_id, '2026-12-04 12:00+00',
    'OT desde venta (PR-2026-7113).', '2026-10-22 10:00-03', '2026-12-04 13:00-03', false, false, k::text, 'normal', true, 'cliente', 'bajo',
    'colocacion', '2026-12-04 12:30-03'
  from presupuestos where id = p returning id into ot;
  ch := pg_temp.demo_chapa('DEMO-CA-010', m_carr, 'Mármol Blanco Carrara', 270, 160, 'IT-4410', 'Usada', 'importado', 210, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values
    (ch, ot, 'reserva', 'Reservada DEMO-CA-010 · lote IT-4410', '2026-10-29 10:10-03'),
    (ch, ot, 'consumo', 'Cortada DEMO-CA-010 · lote IT-4410', '2026-11-19 09:00-03');
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, direccion, estado, hecho_en, hecho_por, created_by)
  values ('entrega', ot, v, '2026-12-04', '10:00', '12:00', 'Godoy Cruz 345, San Rafael', 'hecho', '2026-12-04 12:30-03', yo, yo) returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins);

  -- 14) Entregada (retiró el cliente)
  k := gen_random_uuid();
  o := jsonb_build_array(pg_temp.demo_orden(k, 'Mesada parrilla quincho', m_negro, 'Granito Negro Brasil',
        'Barrio El Molino, casa 21, San Rafael', jsonb_build_array(pg_temp.demo_item(2.00, 0.60, 1, 360000)), false, 'propia', '2026-12-01', ''));
  p := pg_temp.demo_presupuesto('DEMO - Familia Benítez', 'Marcela Benítez', '2604 555-214', 'demo.benitez@example.com',
        'Barrio El Molino, casa 21, San Rafael', 'PR-2026-7114', 'ars', 'aprobado', '2026-11-06 10:00-03', o,
        'Retira el cliente con su camioneta.', 'Instagram', '2026-12-01', '');
  update presupuesto_mediciones set estado = 'no_requiere', motivo_salto = 'Medidas enviadas por el cliente con plano.' where presupuesto_id = p;
  insert into ventas (presupuesto_id, estado, fecha_confirmacion_medidas, created_at, updated_at)
  values (p, 'entregado', '2026-11-08 10:00-03', '2026-11-08 10:00-03', '2026-12-01 17:00-03') returning id into v;
  perform pg_temp.demo_pago(v, 'PR-2026-7114', 432000, 'ars', '2026-11-08', 'transferencia', c_tr_ars, true);
  insert into ordenes_trabajo (venta_id, titulo, estado, etapa, pausada, medidas_confirmadas, fecha_medidas_confirmadas, id_cliente,
    fecha_programada, notas, creado_en, actualizado_en, requiere_reserva_stock, bloqueada, orden_key, tipo, bacha_requerida, tipo_entrega, entregada_en)
  select v, 'Mesada parrilla quincho', 'done', 'despacho', false, true, '2026-11-08 10:00-03', client_id, '2026-12-01 12:00+00',
    'OT desde venta (PR-2026-7114).', '2026-11-08 10:00-03', '2026-12-01 17:00-03', false, false, k::text, 'normal', false, 'retira',
    '2026-12-01 16:45-03'
  from presupuestos where id = p returning id into ot;
  ch := pg_temp.demo_chapa('DEMO-NB-090', m_negro, 'Granito Negro Brasil', 300, 180, 'L-2608', 'Usada', 'importado', 140, ot);
  insert into stock_movimientos (chapa_id, ot_id, tipo, detalle, created_at) values
    (ch, ot, 'reserva', 'Reservada DEMO-NB-090 · lote L-2608', '2026-11-08 10:10-03'),
    (ch, ot, 'consumo', 'Cortada DEMO-NB-090 · lote L-2608', '2026-11-24 09:00-03');
  perform pg_temp.demo_chapa('DEMO-NB-090-R1', m_negro, 'Granito Negro Brasil', 300, 115, 'L-2608', 'Disponible', 'importado', 140, null, null, ch);
  insert into planificacion_eventos (tipo, ot_id, venta_id, fecha, hora_desde, hora_hasta, estado, hecho_en, hecho_por, created_by)
  values ('entrega', ot, v, '2026-12-01', '16:00', '17:00', 'hecho', '2026-12-01 16:45-03', yo, yo);

  -- ================= PLANIFICACIÓN: tareas internas =================
  insert into planificacion_eventos (tipo, fecha, hora_desde, hora_hasta, titulo, notas, estado, created_by)
  values ('tarea', '2026-12-12', '08:00', '10:00', 'DEMO · Cambiar disco del puente de corte', 'Disco diamantado de 400 mm.', 'pendiente', yo)
  returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_cor);
  insert into planificacion_eventos (tipo, fecha, hora_desde, hora_hasta, titulo, direccion, estado, created_by)
  values ('tarea', '2026-12-16', '09:00', '12:00', 'DEMO · Retirar placas de Silestone en el proveedor', 'Parque industrial, Mendoza', 'pendiente', yo)
  returning id into ev;
  insert into planificacion_evento_empleados values (ev, e_ins), (ev, e_pro);
  insert into planificacion_eventos (tipo, fecha, titulo, estado, hecho_en, hecho_por, created_by)
  values ('tarea', '2026-12-09', 'DEMO · Inventario de bachas en depósito', 'hecho', '2026-12-09 18:00-03', yo, yo);

  -- ================= FINANZAS: gastos del mes y adelanto =================
  perform pg_temp.demo_gasto(c_tr_ars, 1200000, 'ars', '2026-12-01', 'Alquiler galpón diciembre', 'alquiler', 'transferencia');
  perform pg_temp.demo_gasto(c_tr_ars, 385000, 'ars', '2026-12-03', 'Luz taller (factura noviembre)', 'luz', 'transferencia');
  perform pg_temp.demo_gasto(c_ef_ars, 62000, 'ars', '2026-12-03', 'Gas taller', 'gas', 'efectivo');
  perform pg_temp.demo_gasto(c_tr_ars, 240000, 'ars', '2026-12-05', 'Discos diamantados y copas de pulido', 'insumos', 'transferencia');
  perform pg_temp.demo_gasto(c_ef_ars, 95000, 'ars', '2026-12-06', 'Masilla, resina y silicona', 'insumos', 'efectivo');
  perform pg_temp.demo_gasto(c_ef_ars, 180000, 'ars', '2026-12-08', 'Flete placas desde Mendoza', 'prestadores', 'efectivo');
  perform pg_temp.demo_gasto(c_tr_ars, 310000, 'ars', '2026-12-09', 'Ingresos Brutos noviembre', 'impuestos', 'transferencia');
  perform pg_temp.demo_gasto(c_tr_usd, 4200, 'usd', '2026-12-02', 'Compra 10 placas Silestone Blanco Norte', 'insumos', 'transferencia');

  insert into adelantos_empleado (empleado_id, monto, fecha, metodo, notas, created_by, descontar_mes, descontar_anio)
  values (e_cor, 150000, '2026-12-05', 'efectivo', 'DEMO', yo, 12, 2026) returning id into b;
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, referencia_tipo, referencia_id, concepto, metodo,
    acreditacion, created_by, created_at)
  values (c_ef_ars, 'egreso', 150000, 'ars', '2026-12-05', 'Adelanto · Fernández, Diego', 'adelanto', b, 'sueldos', 'efectivo',
    'no_aplica', yo, '2026-12-05 12:00-03');
end $$;
