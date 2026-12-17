-- =====================================================================
-- Completa los datos DEMO para mostrar el sistema (cargado el 17/12/2026).
-- Se apoya en lo que ya hay en la base y agrega:
--   · Fechas reales a los presupuestos, ventas y señas (antes todos decían 14/12).
--   · Presupuestos pendientes, dormidos, aprobados sin seña y rechazados, con seguimiento.
--   · Planificación con horarios, equipo asignado y tareas en las dos semanas.
--   · Entradas y salidas de dinero de noviembre y diciembre.
-- Todo queda marcado como DEMO: lo borra scripts/demo/borrar-datos-demo.sql.
-- =====================================================================

create or replace function pg_temp.demo_clonar(plantilla text, nuevo text, contacto text, tel text, email text,
  dir text, numero text, estado presupuesto_estado, creado timestamptz)
returns uuid language plpgsql as $$
declare p presupuestos%rowtype; cli uuid; nuevo_id uuid; pl jsonb;
begin
  select * into p from presupuestos where cliente = plantilla;
  if not found then raise exception 'No está la plantilla %', plantilla; end if;

  insert into clients (name, contact_name, email, phone, address, notes, created_at)
  values (nuevo, contacto, email, tel, dir, 'DEMO', creado) returning id into cli;

  pl := p.payload || jsonb_build_object('clienteNombre', nuevo, 'clienteId', cli, 'tel', tel, 'email', email,
    'contacto', contacto, 'direccion', dir);
  pl := jsonb_set(pl, '{ordenes}', (
    select jsonb_agg(o || jsonb_build_object('key', gen_random_uuid(), 'direccionObra', dir,
      'obraFormattedAddress', dir, 'planCorte', null, 'chapaSugeridaId', null))
    from jsonb_array_elements(p.payload -> 'ordenes') o));

  insert into presupuestos (numero, cliente, telefono_cliente, email_cliente, origen_cliente, lista_precio_id, moneda,
    cotizacion_usd, total, status, payload, created_by, created_at, updated_at, client_id, nro_version)
  values (numero, nuevo, tel, email, p.origen_cliente, p.lista_precio_id, p.moneda, p.cotizacion_usd, p.total, estado,
    pl, p.created_by, creado, creado, cli, 1)
  returning id into nuevo_id;

  if estado = 'aprobado' then
    insert into presupuesto_versiones (presupuesto_id, nro, total, m2, payload, created_at)
    values (nuevo_id, 1, p.total, coalesce((pl ->> 'materialM2Presupuesto')::numeric, 0), pl, creado);
  end if;
  return nuevo_id;
end $$;

create or replace function pg_temp.demo_mov(cuenta uuid, tipo text, monto numeric, fecha date, descripcion text,
  concepto text, metodo text)
returns void language sql as $$
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, concepto, metodo, acreditacion,
    created_by, created_at)
  values (cuenta, tipo, monto, 'ars', fecha, descripcion || ' (DEMO)', concepto, metodo, 'no_aplica',
    'b0925012-24f9-483c-8f63-a41fa6034851', fecha + time '10:00');
$$;

create or replace function pg_temp.demo_tarea(titulo text, fecha date, desde time, hasta time, estado text,
  emps uuid[], notas text default null)
returns void language plpgsql as $$
declare ev uuid;
begin
  insert into planificacion_eventos (tipo, titulo, fecha, hora_desde, hora_hasta, notas, estado, hecho_en, created_by)
  values ('tarea', titulo, fecha, desde, hasta, notas, estado,
    case when estado = 'hecho' then fecha + hasta end, 'b0925012-24f9-483c-8f63-a41fa6034851')
  returning id into ev;
  insert into planificacion_evento_empleados (evento_id, empleado_id) select ev, unnest(emps);
end $$;

-- Equipo asignado a un evento (reemplaza el que tenía)
create or replace function pg_temp.demo_equipo(ev uuid, emps uuid[]) returns void language sql as $$
  delete from planificacion_evento_empleados where evento_id = ev;
  insert into planificacion_evento_empleados (evento_id, empleado_id) select ev, unnest(emps);
$$;

do $$
declare
  yo uuid := 'b0925012-24f9-483c-8f63-a41fa6034851';
  c_ef uuid := 'e2b5c168-d164-4791-9a46-a7ee73d785eb';
  c_tr uuid := 'e71645b7-3405-4320-aeb3-647c397bb43f';
  c_tj uuid := '9b4264c5-5985-41eb-bb8f-8e67d0b3e643';
  martin uuid := 'a6a760e3-8208-4b93-a183-53cd10184a61';
  diego uuid := '2bd4727b-aee1-425e-b752-1f7d80b49384';
  lucas uuid := 'aa5efdda-895f-4a7b-983c-ee981053a7b2';
  ramon uuid := 'c806e650-34b5-4703-9575-0c59a25d9022';
  r record; p uuid; pago uuid;
begin
  -- ---------- 1. Fechas reales: presupuesto, venta y seña ----------
  for r in select * from (values
      ('DEMO - Estudio Morales Arquitectura', date '2026-11-20'),
      ('DEMO - Familia Benítez',              date '2026-11-24'),
      ('DEMO - Gabriel Torres',               date '2026-11-27'),
      ('DEMO - Familia Rinaldi',              date '2026-11-28'),
      ('DEMO - Carlos Ferreyra',              date '2026-12-01'),
      ('DEMO - Hernán Vidal',                 date '2026-12-02'),
      ('DEMO - Laura Giménez',                date '2026-12-03'),
      ('DEMO - Familia Ortiz',                date '2026-12-04'),
      ('DEMO - Familia Castro',               date '2026-12-09'),
      ('DEMO - Valeria Domínguez',            date '2026-12-10'),
      ('DEMO - Sofía Martínez',               date '2026-12-13'),
      ('DEMO - Restó La Bodeguita',           date '2026-12-15')) t(cliente, dia)
  loop
    update presupuestos set created_at = r.dia + time '11:30', updated_at = r.dia + time '11:30'
     where cliente = r.cliente returning id into p;
    update ventas set created_at = r.dia + 2 + time '10:00' where presupuesto_id = p;
    select vp.id into pago from ventas_pagos vp join ventas v on v.id = vp.venta_id
     where v.presupuesto_id = p order by vp.created_at, vp.id limit 1;
    if pago is not null then
      update ventas_pagos set fecha = r.dia + 2, created_at = r.dia + 2 + time '10:00', es_sena = true, nota = 'Seña'
       where id = pago;
      update movimientos_caja set fecha = r.dia + 2, created_at = r.dia + 2 + time '10:00'
       where referencia_tipo = 'venta_pago' and referencia_id = pago;
    end if;
    pago := null;
  end loop;

  -- ---------- 2. Presupuestos nuevos ----------
  -- Pendientes recientes
  perform pg_temp.demo_clonar('DEMO - Familia Rinaldi', 'DEMO - Marcela Ibáñez', 'Marcela Ibáñez', '2604 555-221',
    'demo.ibanez@example.com', 'Belgrano 980, San Rafael', 'PR-2026-3121', 'pendiente', '2026-12-16 17:40-03');
  perform pg_temp.demo_clonar('DEMO - Restó La Bodeguita', 'DEMO - Hotel Termas del Atuel', 'Gabriela Funes', '2604 555-222',
    'demo.termas@example.com', 'Ruta 173 km 22, Valle Grande', 'PR-2026-3122', 'pendiente', '2026-12-17 09:15-03');

  -- Dormidos (más de 7 días sin respuesta)
  p := pg_temp.demo_clonar('DEMO - Patricia Luna', 'DEMO - Jorge Pereyra', 'Jorge Pereyra', '2604 555-223',
    'demo.pereyra@example.com', 'Chacabuco 215, San Rafael', 'PR-2026-3123', 'pendiente', '2026-12-08 12:10-03');
  insert into seguimiento_presupuestos (presupuesto_id, fecha_contacto, canal, resultado, notas, proxima_accion, created_by)
  values (p, '2026-12-12', 'whatsapp', 'Lo está pensando', 'Quiere comparar con otra marmolería.', '2026-12-18', yo);

  p := pg_temp.demo_clonar('DEMO - Sofía Martínez', 'DEMO - Inmobiliaria Del Sur', 'Matías Carrizo', '2604 555-224',
    'demo.delsur@example.com', 'Av. Rivadavia 330, San Rafael', 'PR-2026-3124', 'pendiente', '2026-12-03 10:00-03');
  insert into seguimiento_presupuestos (presupuesto_id, fecha_contacto, canal, resultado, notas, proxima_accion, created_by)
  values (p, '2026-12-09', 'telefono', 'Pidió otra opción', 'Le pasamos precio en Granito Gris Mara, más económico.', '2026-12-19', yo);

  perform pg_temp.demo_clonar('DEMO - Familia Rinaldi', 'DEMO - Andrea Molina', 'Andrea Molina', '2604 555-225',
    'demo.molina@example.com', 'Barrio Bombal, casa 40, San Rafael', 'PR-2026-3125', 'pendiente', '2026-11-25 18:30-03');
  perform pg_temp.demo_clonar('DEMO - Restó La Bodeguita', 'DEMO - Bodega Los Cerros', 'Ignacio Bustos', '2604 555-226',
    'demo.loscerros@example.com', 'Carril Las Paredes s/n, Las Paredes', 'PR-2026-3126', 'pendiente', '2026-11-18 11:00-03');

  -- Aprobados, esperando la seña
  perform pg_temp.demo_clonar('DEMO - Sofía Martínez', 'DEMO - Natalia Correa', 'Natalia Correa', '2604 555-227',
    'demo.correa@example.com', 'Pellegrini 1120, San Rafael', 'PR-2026-3127', 'aprobado', '2026-12-15 16:20-03');
  perform pg_temp.demo_clonar('DEMO - Patricia Luna', 'DEMO - Esteban Ruiz', 'Esteban Ruiz', '2604 555-228',
    'demo.ruiz@example.com', 'Maipú 77, San Rafael', 'PR-2026-3128', 'aprobado', '2026-12-16 11:05-03');

  -- Rechazado
  p := pg_temp.demo_clonar('DEMO - Familia Rinaldi', 'DEMO - Mariano Godoy', 'Mariano Godoy', '2604 555-229',
    'demo.godoy@example.com', 'Independencia 450, San Rafael', 'PR-2026-3129', 'rechazado', '2026-11-21 09:40-03');
  insert into seguimiento_presupuestos (presupuesto_id, fecha_contacto, canal, resultado, notas, created_by)
  values (p, '2026-11-26', 'telefono', 'Rechazado', 'Eligió otra marmolería por precio.', yo);

  -- ---------- 3. Planificación ----------
  -- Queda un solo atrasado (la entrega de Benítez) para mostrar el aviso.
  update planificacion_eventos set estado = 'hecho', hecho_en = '2026-12-12 17:00-03', hecho_por = yo
   where id = '9f123e9c-e53d-4c1d-919b-8f12cd03149d';
  update planificacion_eventos set estado = 'hecho', hecho_en = '2026-12-16 12:00-03', hecho_por = yo
   where id = 'a78eff2e-8afa-4940-963e-81047931efa2';
  -- La medición de Castro pasa a mañana.
  update planificacion_eventos set fecha = '2026-12-18', hora_desde = '10:00', hora_hasta = '11:00'
   where id = 'af3e0685-cb06-47a5-a46e-ea672e21c8c3';
  update presupuesto_mediciones set fecha_programada = '2026-12-18' where id = '1f4f6e53-5fb7-42d7-9430-e507ab61a532';
  perform pg_temp.demo_equipo('af3e0685-cb06-47a5-a46e-ea672e21c8c3', array[martin]);

  -- Entregas con horario y equipo
  for r in select * from (values
      ('2f8deabb-6c83-4b21-b717-05162f259ae5'::uuid, time '09:00', time '10:00', array[lucas]),         -- Rinaldi, retira
      ('c4563936-0d09-489a-bd4e-54f04e4805e5'::uuid, time '16:00', time '17:00', array[lucas]),         -- Giménez, retira
      ('f9c4f136-8da7-40b0-9efb-22e99e2721c2'::uuid, time '09:00', time '10:00', array[lucas]),         -- Ferreyra, retira
      ('519f1d55-69ab-4171-9031-9acbcf6f35b5'::uuid, time '10:00', time '13:00', array[ramon, lucas]),  -- Ortiz, colocación
      ('12357b76-52ce-43bf-a938-34c0779c7301'::uuid, time '15:00', time '16:00', array[lucas]),         -- Vidal, retira
      ('57ebdf53-d98f-48ec-93db-39d52a500b71'::uuid, time '09:00', time '12:00', array[ramon, diego]),  -- Castro, colocación
      ('f1c81e0b-419d-4abe-b84f-b49044623229'::uuid, time '10:00', time '12:00', array[ramon])) t(ev, desde, hasta, emps)
  loop
    update planificacion_eventos set hora_desde = r.desde, hora_hasta = r.hasta where id = r.ev;
    perform pg_temp.demo_equipo(r.ev, r.emps);
  end loop;
  perform pg_temp.demo_equipo('8573911e-0da5-4799-bd53-fd83eb3e608e', array[ramon, lucas]);  -- Benítez

  -- Tareas del taller
  perform pg_temp.demo_tarea('DEMO · Limpieza y orden del taller', '2026-12-14', '08:00', '09:30', 'hecho', array[lucas, diego]);
  perform pg_temp.demo_tarea('DEMO · Recibir camión de placas Dekton', '2026-12-17', '08:00', '10:00', 'hecho', array[diego, lucas],
    'Contar placas contra el remito antes de firmar.');
  perform pg_temp.demo_tarea('DEMO · Calibrar puente de corte', '2026-12-17', '15:00', '16:30', 'pendiente', array[diego]);
  perform pg_temp.demo_tarea('DEMO · Retirar bachas en el proveedor', '2026-12-18', '14:00', '15:00', 'pendiente', array[ramon]);
  perform pg_temp.demo_tarea('DEMO · Mantenimiento de la pulidora', '2026-12-22', '08:00', '12:00', 'pendiente', array[diego]);
  perform pg_temp.demo_tarea('DEMO · Relevamiento obra Constructora Andes', '2026-12-23', '09:00', '10:30', 'pendiente', array[martin],
    'Llevar cinta y plantillas. Preguntar por Ing. Paez.');
  perform pg_temp.demo_tarea('DEMO · Inventario de fin de año', '2026-12-24', '08:00', '11:00', 'pendiente',
    array[martin, diego, lucas, ramon]);

  -- ---------- 4. Entradas y salidas de dinero ----------
  -- Noviembre
  perform pg_temp.demo_mov(c_tr, 'egreso', 1200000, '2026-11-01', 'Alquiler galpón noviembre', 'alquiler', 'transferencia');
  perform pg_temp.demo_mov(c_tr, 'egreso', 342000, '2026-11-04', 'Luz taller (factura octubre)', 'luz', 'transferencia');
  perform pg_temp.demo_mov(c_ef, 'egreso', 54000, '2026-11-04', 'Gas taller', 'gas', 'efectivo');
  perform pg_temp.demo_mov(c_tr, 'egreso', 288000, '2026-11-10', 'Ingresos Brutos octubre', 'impuestos', 'transferencia');
  perform pg_temp.demo_mov(c_ef, 'egreso', 198000, '2026-11-12', 'Discos y lijas de pulido', 'insumos', 'efectivo');
  perform pg_temp.demo_mov(c_ef, 'ingreso', 120000, '2026-11-15', 'Venta de retazos de granito', 'otro', 'efectivo');
  perform pg_temp.demo_mov(c_tr, 'egreso', 160000, '2026-11-18', 'Flete placas desde Mendoza', 'prestadores', 'transferencia');
  perform pg_temp.demo_mov(c_tr, 'egreso', 175000, '2026-11-28', 'Honorarios contador', 'prestadores', 'transferencia');
  -- Diciembre (se suma a lo que ya había hasta el 9)
  perform pg_temp.demo_mov(c_tr, 'egreso', 180000, '2026-12-10', 'Honorarios contador', 'prestadores', 'transferencia');
  perform pg_temp.demo_mov(c_ef, 'egreso', 96000, '2026-12-11', 'Combustible camioneta', 'gastos', 'efectivo');
  perform pg_temp.demo_mov(c_ef, 'ingreso', 185000, '2026-12-11', 'Venta de retazos de mármol', 'otro', 'efectivo');
  perform pg_temp.demo_mov(c_ef, 'egreso', 132000, '2026-12-12', 'Adhesivo epoxi y silicona', 'insumos', 'efectivo');
  perform pg_temp.demo_mov(c_tr, 'egreso', 220000, '2026-12-15', 'Flete placas Dekton', 'prestadores', 'transferencia');
  perform pg_temp.demo_mov(c_ef, 'egreso', 145000, '2026-12-16', 'Reparación de la pulidora', 'gastos', 'efectivo');

  -- Cobro del saldo de Benítez y una cuota con tarjeta de Vidal (pendiente de acreditar)
  insert into ventas_pagos (venta_id, monto, moneda, fecha, metodo, es_sena, nota, cuenta_id, created_by, created_at)
  values ('cda36ecb-a385-4fbe-9096-1cd8243d9915', 400000, 'ars', '2026-12-16', 'transferencia', false, 'Pago a cuenta',
    c_tr, yo, '2026-12-16 12:00-03') returning id into pago;
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, referencia_tipo, referencia_id,
    concepto, metodo, acreditacion, created_by, created_at)
  values (c_tr, 'ingreso', 400000, 'ars', '2026-12-16', 'Cobro PR-2026-7597 · transferencia', 'venta_pago', pago,
    'trabajo', 'transferencia', 'no_aplica', yo, '2026-12-16 12:00-03');

  insert into ventas_pagos (venta_id, monto, moneda, fecha, metodo, es_sena, nota, cuenta_id, created_by, created_at)
  values ('861eb055-48ce-45d3-942a-510196dc6d9c', 100000, 'ars', '2026-12-15', 'tarjeta', false, 'Pago a cuenta',
    c_tj, yo, '2026-12-15 17:30-03') returning id into pago;
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, referencia_tipo, referencia_id,
    concepto, metodo, acreditacion, created_by, created_at)
  values (c_tj, 'ingreso', 100000, 'ars', '2026-12-15', 'Cobro PR-2026-9223 · tarjeta', 'venta_pago', pago,
    'trabajo', 'tarjeta', 'no_aplica', yo, '2026-12-15 17:30-03');
end $$;

-- Equipo y horario de la entrega ya hecha de Estudio Morales
insert into planificacion_evento_empleados (evento_id, empleado_id)
values ('0fc1daa5-ce44-4c66-a8f8-a51b95b16dc9', 'c806e650-34b5-4703-9575-0c59a25d9022'),
       ('0fc1daa5-ce44-4c66-a8f8-a51b95b16dc9', 'aa5efdda-895f-4a7b-983c-ee981053a7b2')
on conflict do nothing;
update planificacion_eventos set hora_desde = '14:00', hora_hasta = '17:00'
 where id = '0fc1daa5-ce44-4c66-a8f8-a51b95b16dc9' and hora_desde is null;

-- ---------- 5. Caja en positivo ----------
-- (Usa pg_temp.demo_mov de más arriba: correr el archivo entero.)
-- Saldo de apertura, cobros de saldo y certificados de obra, para que la disponibilidad no dé negativa.
create or replace function pg_temp.demo_cobro(venta uuid, numero text, monto numeric, fecha date, metodo text, cuenta uuid)
returns void language plpgsql as $$
declare pago uuid;
begin
  insert into ventas_pagos (venta_id, monto, moneda, fecha, metodo, es_sena, nota, cuenta_id, created_by, created_at)
  values (venta, monto, 'ars', fecha, metodo, false, 'Pago a cuenta', cuenta,
    'b0925012-24f9-483c-8f63-a41fa6034851', fecha + time '12:00') returning id into pago;
  insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, referencia_tipo, referencia_id,
    concepto, metodo, acreditacion, created_by, created_at)
  values (cuenta, 'ingreso', monto, 'ars', fecha, 'Cobro ' || numero || ' · ' || metodo, 'venta_pago', pago,
    'trabajo', metodo, 'no_aplica', 'b0925012-24f9-483c-8f63-a41fa6034851', fecha + time '12:00');
end $$;

do $$
declare
  c_ef uuid := 'e2b5c168-d164-4791-9a46-a7ee73d785eb';
  c_tr uuid := 'e71645b7-3405-4320-aeb3-647c397bb43f';
begin
  perform pg_temp.demo_mov(c_ef, 'ingreso', 1500000, '2026-11-01', 'Saldo de apertura efectivo', 'otro', 'efectivo');
  perform pg_temp.demo_mov(c_tr, 'ingreso', 3500000, '2026-11-01', 'Saldo de apertura banco', 'otro', 'transferencia');
  perform pg_temp.demo_mov(c_tr, 'ingreso', 900000, '2026-12-05', 'Constructora Andes · certificado de obra 1', 'trabajo', 'transferencia');
  perform pg_temp.demo_mov(c_tr, 'ingreso', 650000, '2026-12-15', 'Constructora Andes · certificado de obra 2', 'trabajo', 'transferencia');
  perform pg_temp.demo_cobro('339c8f0a-969d-4ffe-a529-f144602a8b8b', 'PR-2026-7105', 150000, '2026-12-09', 'efectivo', c_ef);       -- Torres
  perform pg_temp.demo_cobro('72dbe082-808c-469c-b6a3-ec62114aae28', 'PR-2026-1368', 113200, '2026-12-12', 'transferencia', c_tr);  -- Ferreyra (cancela)
  perform pg_temp.demo_cobro('48fbcd67-dfd8-48ba-8082-f75fe459bf09', 'PR-2026-2051', 118800, '2026-12-17', 'efectivo', c_ef);       -- Giménez (cancela)
end $$;

-- ---------- 6. Diciembre en positivo por forma de pago ----------
insert into movimientos_caja (cuenta_id, tipo, monto, moneda, fecha, descripcion, concepto, metodo, acreditacion, created_by, created_at) values
('e2b5c168-d164-4791-9a46-a7ee73d785eb','ingreso',420000,'ars','2026-12-13','Venta de mostrador: zócalos y umbrales (DEMO)','trabajo','efectivo','no_aplica','b0925012-24f9-483c-8f63-a41fa6034851','2026-12-13 11:00-03'),
('e2b5c168-d164-4791-9a46-a7ee73d785eb','ingreso',290000,'ars','2026-12-16','Arreglo de mesada a domicilio (DEMO)','trabajo','efectivo','no_aplica','b0925012-24f9-483c-8f63-a41fa6034851','2026-12-16 16:00-03'),
('799101fe-7bb0-4ab5-b826-e6760e0b6334','ingreso',6000,'usd','2026-12-11','Constructora Andes · anticipo en dólares (DEMO)','trabajo','transferencia','no_aplica','b0925012-24f9-483c-8f63-a41fa6034851','2026-12-11 10:00-03');
