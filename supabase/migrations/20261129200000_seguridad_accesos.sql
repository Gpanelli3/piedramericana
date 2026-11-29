-- Seguridad de accesos (revisión 29/11/2026).
-- Cierra lo que se podía hacer sin iniciar sesión y evita que un usuario se dé permisos de admin.
-- Para quien usa la app logueado no cambia nada.

-- ─── 1. Saldos de cuentas: la vista respeta las reglas de acceso (RLS) ───────────────────────
-- Antes corría con los permisos de su creador y devolvía los saldos sin login.
alter view public.v_saldos_cuentas set (security_invoker = true);
revoke all on public.v_saldos_cuentas from anon;

-- ─── 2. Funciones: solo para usuarios logueados ──────────────────────────────────────────────
-- Corren con permisos elevados (SECURITY DEFINER): sin login se podían crear remitos/placas,
-- mover stock o registrar cantera. Se quita el permiso a "public" y "anon" y se deja a "authenticated".
revoke execute on function
  public.register_cantera_procesamiento(jsonb),
  public.register_cantera_ingreso(jsonb),
  public.create_remito_with_slabs(jsonb),
  public.create_manual_slabs(jsonb),
  public.reservar_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.consumir_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.liberar_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.get_articulos_con_precios(uuid),
  public.tiene_rol(public.rol_operativo),
  public.mis_roles(),
  public.is_admin()
from public, anon;

grant execute on function
  public.register_cantera_procesamiento(jsonb),
  public.register_cantera_ingreso(jsonb),
  public.create_remito_with_slabs(jsonb),
  public.create_manual_slabs(jsonb),
  public.reservar_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.consumir_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.liberar_ot_stock_unidades(uuid, uuid, numeric, uuid),
  public.get_articulos_con_precios(uuid),
  public.tiene_rol(public.rol_operativo),
  public.mis_roles(),
  public.is_admin()
to authenticated;

-- Función interna del trigger que activa RLS en tablas nuevas: nadie la llama por la API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Funciones que se creen de acá en adelante: sin permiso para el visitante sin sesión.
alter default privileges in schema public revoke execute on functions from public, anon;

-- ─── 3. Nadie puede cambiarse su propio rol ──────────────────────────────────────────────────
-- La regla "cada uno edita su fila" permitía cambiar la columna role (y volverse admin).
-- Cada usuario solo puede tocar su nombre y las guías vistas; el resto lo hace el admin
-- desde Configuración (funciones admin_*).
revoke update on public.usuarios from authenticated;
grant update (full_name, guias_vistas) on public.usuarios to authenticated;

-- ─── 4. Candado: solo usuarios dados de alta y activos ven datos ─────────────────────────────
-- Aunque alguien consiga una cuenta (registro abierto, error de configuración), si no está en
-- public.usuarios o fue desactivado desde Configuración, no lee ni escribe nada.
create or replace function public.es_usuario_activo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.usuarios u
    join auth.users a on a.id = u.id
    where u.id = auth.uid()
      and (a.banned_until is null or a.banned_until < now())
  );
$$;

revoke execute on function public.es_usuario_activo() from public, anon;
grant execute on function public.es_usuario_activo() to authenticated;

-- Política restrictiva (se suma con AND a las existentes) en todas las tablas de public.
-- `(select ...)` hace que se evalúe una vez por consulta y no por fila.
-- Tablas nuevas: agregar la misma política al crearlas.
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('drop policy if exists solo_usuarios_activos on public.%I', t.relname);
    execute format(
      'create policy solo_usuarios_activos on public.%I as restrictive for all to authenticated '
      'using ((select public.es_usuario_activo())) with check ((select public.es_usuario_activo()))',
      t.relname
    );
  end loop;
end
$$;

-- ─── 5. search_path fijo en funciones que no lo tenían ───────────────────────────────────────
alter function public.enforce_lote_codigo_chapa() set search_path = public, extensions;
alter function public.enforce_lote_codigo_remito_line() set search_path = public, extensions;
alter function public.ensure_presupuesto_medicion() set search_path = public, extensions;
alter function public.generar_series_placas(uuid, text, integer, numeric, numeric) set search_path = public, extensions;
alter function public.mis_roles() set search_path = public, extensions;
alter function public.register_cantera_ingreso(jsonb) set search_path = public, extensions;
alter function public.stats_reclamos(date, date) set search_path = public, extensions;
alter function public.tiene_rol(public.rol_operativo) set search_path = public, extensions;
