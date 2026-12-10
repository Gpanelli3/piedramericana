-- =====================================================================
-- Datos DEMO, segunda tanda: precio de lista para los materiales DEMO
-- y más mármoles con varias planchas cada uno (todas con precio por m²).
-- Se borra con scripts/demo/borrar-datos-demo.sql (materiales notes='DEMO',
-- planchas con bulto "DEMO-"; los precios de lista se van en cascada).
-- =====================================================================
do $$
declare
  lista uuid := 'dfff6a8c-2ac0-4be7-93b1-871e3fe89fec';  -- Lista General (ARS)
  r record;
  mid uuid;
  i int;
begin
  -- Mármoles nuevos: nombre, código, costo USD/m², precio lista ARS/m², lote, origen, cantidad, largo, ancho
  for r in
    select * from (values
      ('Mármol Travertino Romano', 'MA-TR', 150, 390000, 'TR-2611', 'importado', 5, 280, 165),
      ('Mármol Negro Marquina',    'MA-NM', 230, 520000, 'NM-0412', 'importado', 4, 290, 170),
      ('Mármol Botticino',         'MA-BO', 160, 400000, 'BO-1187', 'importado', 5, 300, 175),
      ('Mármol Calacatta Oro',     'MA-CO', 420, 890000, 'CO-0098', 'importado', 3, 310, 180),
      ('Mármol Emperador Dark',    'MA-ED', 190, 450000, 'ED-3302', 'importado', 4, 285, 168),
      ('Mármol Rosa Portugués',    'MA-RP', 170, 420000, 'RP-0750', 'importado', 4, 275, 160),
      ('Mármol Blanco Ibiza',      'MA-BI', 140, 360000, 'BI-2209', 'nacional',  5, 260, 150)
    ) as t(nombre, codigo, costo, lista_ars, lote, origen, cant, largo, ancho)
  loop
    insert into materials (name, unit, material_kind, espesor_mm, familia, codigo, costo_usd, uso, notes)
    values (r.nombre, 'm2', 'marmol', 20, 'Mármol', r.codigo, r.costo, 'piedra', 'DEMO')
    returning id into mid;

    insert into listas_precio_materiales (lista_precio_id, material_id, precio)
    values (lista, mid, r.lista_ars);

    for i in 1..r.cant loop
      insert into chapas_inventario (bulto, material_id, material_label, largo_cm, ancho_cm, lote_codigo, estado,
        origen_placa, espesor_cm, precio_m2, created_at, updated_at)
      values ('DEMO-' || r.codigo || '-' || lpad(i::text, 3, '0'), mid, r.nombre,
        r.largo - (i % 3) * 5, r.ancho - (i % 2) * 4, r.lote, 'Disponible',
        r.origen::origen_placa, 2, r.costo, timestamptz '2026-11-26 10:00-03', now());
    end loop;
  end loop;

  -- Una plancha del Calacatta bloqueada por mancha.
  update chapas_inventario set estado = 'Bloqueada', motivo_estado = 'Mancha de óxido en el centro, reclamar al importador'
   where bulto = 'DEMO-MA-CO-003';

  -- Más planchas de Carrara (ya existía como material DEMO)
  select id into mid from materials where name = 'Mármol Blanco Carrara' and notes = 'DEMO';
  for i in 3..6 loop
    insert into chapas_inventario (bulto, material_id, material_label, largo_cm, ancho_cm, lote_codigo, estado,
      origen_placa, espesor_cm, precio_m2, created_at, updated_at)
    values ('DEMO-CA-' || lpad(i::text, 3, '0'), mid, 'Mármol Blanco Carrara', 270 - (i % 2) * 5, 160 - (i % 3) * 3,
      'IT-4410', 'Disponible', 'importado', 2, 210, timestamptz '2026-11-26 10:00-03', now());
  end loop;

  -- Precio de lista de los materiales DEMO de la primera tanda (coinciden con los presupuestos DEMO)
  insert into listas_precio_materiales (lista_precio_id, material_id, precio)
  select lista, m.id, v.precio
  from (values ('Granito Gris Mara', 290000), ('Granito Negro Brasil', 360000), ('Silestone Blanco Norte', 620000),
               ('Mármol Blanco Carrara', 480000), ('Dekton Laurent', 832000)) as v(nombre, precio)
  join materials m on m.name = v.nombre and m.notes = 'DEMO'
  where not exists (select 1 from listas_precio_materiales x where x.lista_precio_id = lista and x.material_id = m.id);
end $$;
