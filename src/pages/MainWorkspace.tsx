import { Suspense, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { AppSidebar } from "@/components/app-sidebar";
import { ConfigWarning } from "@/components/ConfigWarning";
import { Toaster } from "@/components/ui/sonner";
import { CargandoPantalla } from "@/components/CargandoPantalla";
import { StockProvider } from "@/contexts/StockContext";
import { GuiaProvider } from "@/components/guia/GuiaProvider";
import { cargarConfiguracionEmpresa } from "@/lib/configuracion-api";
import { isSupabaseConfigured } from "@/lib/supabase";
import { cuandoEsteLibre } from "@/lib/carga-diferida";
import { WORKSPACE_TABS, type WorkspaceTab } from "@/types/workspace";
import { precargarVistas, vistaDe } from "./workspace-vistas";

const KNOWN_WS = new Set<WorkspaceTab>(WORKSPACE_TABS);

function workspaceDesdeSearchParams(ws: string | null): WorkspaceTab {
  return ws && KNOWN_WS.has(ws as WorkspaceTab) ? (ws as WorkspaceTab) : "dashboard";
}

export function MainWorkspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = useMemo(
    () => workspaceDesdeSearchParams(searchParams.get("ws")),
    [searchParams],
  );

  // Datos de la empresa y dólar del día: se usan en presupuestos y documentos.
  useEffect(() => {
    void cargarConfiguracionEmpresa();
  }, []);

  // Con el módulo actual ya en pantalla, se baja el código del resto en segundo plano.
  useEffect(() => cuandoEsteLibre(precargarVistas), []);

  const Vista = vistaDe(activeTab);

  useEffect(() => {
    if (activeTab !== "articulos") return;
    setSearchParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        n.set("ws", "stock");
        n.set("st", "trabajos");
        return n;
      },
      { replace: true },
    );
  }, [activeTab, setSearchParams]);

  return (
    <StockProvider>
      <GuiaProvider>
      <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background">
        <Toaster
          richColors
          position="top-center"
          duration={2500}
          closeButton
          visibleToasts={3}
        />
        {!isSupabaseConfigured && <ConfigWarning />}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <AppSidebar />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <Suspense fallback={<CargandoPantalla />}>
              <Vista />
            </Suspense>
          </div>
        </div>
      </div>
      </GuiaProvider>
    </StockProvider>
  );
}
