-- Mes del sueldo del que se descuenta un adelanto (opcional).
-- Vacío = automático: se descuenta del próximo sueldo que se arme.
-- Con valor = solo se descuenta del sueldo de ese mes (o de uno posterior si ese ya pasó).

ALTER TABLE adelantos_empleado
  ADD COLUMN IF NOT EXISTS descontar_mes  smallint,
  ADD COLUMN IF NOT EXISTS descontar_anio smallint;

ALTER TABLE adelantos_empleado
  DROP CONSTRAINT IF EXISTS adelantos_empleado_descontar_periodo_chk;

ALTER TABLE adelantos_empleado
  ADD CONSTRAINT adelantos_empleado_descontar_periodo_chk CHECK (
    (descontar_mes IS NULL AND descontar_anio IS NULL)
    OR (descontar_mes BETWEEN 1 AND 12 AND descontar_anio BETWEEN 2000 AND 2100)
  );
