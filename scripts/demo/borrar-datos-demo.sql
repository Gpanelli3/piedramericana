-- =====================================================================
-- Borra TODOS los datos DEMO cargados con cargar-datos-demo.sql,
-- incluido lo que se haya hecho después en la app sobre esos datos
-- (cobros, reclamos, eventos, sueldos de empleados DEMO, etc.).
-- No toca nada que no esté marcado como DEMO.
-- =====================================================================
begin;

create temp table d_pres on commit drop as
  select id from presupuestos where cliente like 'DEMO - %';
create temp table d_ventas on commit drop as
  select id from ventas where presupuesto_id in (select id from d_pres);
create temp table d_ots on commit drop as
  select id from ordenes_trabajo where venta_id in (select id from d_ventas)
     or id_cliente in (select id from clients where name like 'DEMO - %');
create temp table d_meds on commit drop as
  select id from presupuesto_mediciones where presupuesto_id in (select id from d_pres);
create temp table d_chapas on commit drop as
  select id from chapas_inventario where bulto like 'DEMO-%' or ot_reserva_id in (select id from d_ots);
create temp table d_emps on commit drop as
  select id from empleados where notas = 'DEMO';
create temp table d_pagos on commit drop as
  select id from ventas_pagos where venta_id in (select id from d_ventas);
create temp table d_liq on commit drop as
  select id from liquidaciones where empleado_id in (select id from d_emps);

-- Planificación
delete from planificacion_eventos
 where ot_id in (select id from d_ots) or venta_id in (select id from d_ventas)
    or medicion_id in (select id from d_meds) or (tipo = 'tarea' and titulo like 'DEMO%');

-- Finanzas
delete from movimientos_caja
 where (referencia_tipo = 'venta_pago' and referencia_id in (select id from d_pagos))
    or (referencia_tipo = 'adelanto' and referencia_id in (select id from adelantos_empleado where empleado_id in (select id from d_emps)))
    or (referencia_id in (select id from liquidacion_pagos where liquidacion_id in (select id from d_liq)))
    or (referencia_id in (select id from incentivos where empleado_id in (select id from d_emps)))
    or descripcion like '%(DEMO)';
delete from ventas_pagos where id in (select id from d_pagos);
delete from comisiones where venta_id in (select id from d_ventas) or presupuesto_id in (select id from d_pres);

-- Equipo
delete from liquidacion_pagos where liquidacion_id in (select id from d_liq);
delete from liquidacion_conceptos where liquidacion_id in (select id from d_liq);
delete from adelantos_empleado where empleado_id in (select id from d_emps);
delete from liquidaciones where id in (select id from d_liq);
delete from incentivos where empleado_id in (select id from d_emps);
delete from empleados where id in (select id from d_emps);

-- Stock
delete from stock_movimientos where chapa_id in (select id from d_chapas) or ot_id in (select id from d_ots);
delete from stock_scraps where ot_origen_id in (select id from d_ots);
update ordenes_trabajo set bacha_id = null where id in (select id from d_ots);
delete from bachas_inventario where notas = 'DEMO' or ot_id in (select id from d_ots)
   or cliente_id in (select id from clients where name like 'DEMO - %');
update chapas_inventario set chapa_origen_id = null where chapa_origen_id in (select id from d_chapas);
delete from chapas_inventario where id in (select id from d_chapas);

-- Reclamos, OTs y ventas
delete from reclamo_seguimiento where reclamo_id in
  (select id from reclamos where ot_id in (select id from d_ots) or venta_id in (select id from d_ventas));
delete from reclamos where ot_id in (select id from d_ots) or venta_id in (select id from d_ventas);
update ordenes_trabajo set ot_origen_id = null where ot_origen_id in (select id from d_ots);
delete from ordenes_trabajo where id in (select id from d_ots);
delete from ventas where id in (select id from d_ventas);

-- Presupuestos y clientes
delete from seguimiento_presupuestos where presupuesto_id in (select id from d_pres);
delete from presupuestos where id in (select id from d_pres);  -- mediciones, versiones y eventos de precio se van en cascada
delete from clients where name like 'DEMO - %';

-- Materiales DEMO (solo si ya nada los usa)
delete from materials m where m.notes = 'DEMO'
  and not exists (select 1 from chapas_inventario c where c.material_id = m.id);

commit;
