import { diferido } from "@/lib/carga-diferida";
import type { WorkspaceTab } from "@/types/workspace";

/**
 * Pantalla de cada módulo del workspace. Cada una va en su propio archivo de código y se
 * descarga al abrir el módulo (o antes, con `precargarVistas`).
 */
export const VISTAS = {
  dashboard: diferido(() => import("@/components/vista-dashboard").then((m) => m.VistaDashboard)),
  planificacion: diferido(() =>
    import("@/components/vista-planificacion").then((m) => m.VistaPlanificacion),
  ),
  ventas: diferido(() => import("@/components/vista-ventas").then((m) => m.VistaVentas)),
  clientes: diferido(() => import("@/components/vista-clientes").then((m) => m.VistaClientes)),
  produccion: diferido(() =>
    import("@/components/vista-produccion-shell").then((m) => m.VistaProduccionShell),
  ),
  conciliacion: diferido(() =>
    import("@/components/vista-conciliacion").then((m) => m.VistaConciliacion),
  ),
  cantera: diferido(() => import("@/components/vista-cantera").then((m) => m.VistaCantera)),
  stock: diferido(() => import("@/components/vista-stock").then((m) => m.VistaStock)),
  proveedores: diferido(() =>
    import("@/components/vista-proveedores").then((m) => m.VistaProveedores),
  ),
  comercio_exterior: diferido(() =>
    import("@/components/vista-comercio-exterior").then((m) => m.VistaComercioExterior),
  ),
  administracion: diferido(() =>
    import("@/components/vista-administracion").then((m) => m.VistaAdministracion),
  ),
  medicion: diferido(() => import("@/components/vista-medicion").then((m) => m.VistaMedicion)),
  finanzas: diferido(() => import("@/components/vista-finanzas").then((m) => m.VistaFinanzas)),
  equipo: diferido(() => import("@/components/vista-equipo").then((m) => m.VistaEquipo)),
  reportes: diferido(() => import("@/components/vista-reportes").then((m) => m.VistaReportes)),
  configuracion: diferido(() =>
    import("@/components/vista-configuracion").then((m) => m.VistaConfiguracion),
  ),
} satisfies Record<Exclude<WorkspaceTab, "articulos">, unknown>;

/** Vista que corresponde a la pestaña (`articulos` vive dentro de Stock). */
export function vistaDe(tab: WorkspaceTab) {
  return VISTAS[tab === "articulos" ? "stock" : tab];
}

/** Baja en segundo plano el código de todos los módulos (para que abrirlos no espere la red). */
export function precargarVistas(): void {
  for (const vista of Object.values(VISTAS)) vista.precargar();
}
