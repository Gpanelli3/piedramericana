import { Suspense, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { CargandoPantalla } from "./components/CargandoPantalla";
import { cuandoEsteLibre, diferido } from "./lib/carga-diferida";
import { RequireAuth } from "./routes/RequireAuth";

// Cada ruta va en su propio archivo de código: al entrar solo se baja la pantalla que se abre.
const LoginPage = diferido(() => import("./pages/LoginPage").then((m) => m.LoginPage));
const MainWorkspace = diferido(() => import("./pages/MainWorkspace").then((m) => m.MainWorkspace));
const MaterialFichaPage = diferido(() =>
  import("./pages/MaterialFichaPage").then((m) => m.MaterialFichaPage),
);
const PresupuestoPrintPage = diferido(() =>
  import("./pages/PresupuestoPrintPage").then((m) => m.PresupuestoPrintPage),
);
const HojaTrabajoPrintPage = diferido(() =>
  import("./pages/HojaTrabajoPrintPage").then((m) => m.HojaTrabajoPrintPage),
);
const CobrosComprobantePrintPage = diferido(() =>
  import("./pages/CobrosComprobantePrintPage").then((m) => m.CobrosComprobantePrintPage),
);
const ObrasCobrosPrintPage = diferido(() =>
  import("./pages/ObrasCobrosPrintPage").then((m) => m.ObrasCobrosPrintPage),
);
const OtRotuloPrintPage = diferido(() =>
  import("./pages/OtRotuloPrintPage").then((m) => m.OtRotuloPrintPage),
);
const OtPlanoPage = diferido(() => import("./pages/OtPlanoPage").then((m) => m.OtPlanoPage));
const RemitoRotulosPrintPage = diferido(() =>
  import("./pages/RemitoRotulosPrintPage").then((m) => m.RemitoRotulosPrintPage),
);

export default function App() {
  // El sistema es lo que se abre después del login (o directo, con sesión): se baja apenas hay tiempo libre.
  useEffect(() => cuandoEsteLibre(MainWorkspace.precargar), []);

  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<CargandoPantalla pantallaCompleta />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<RequireAuth />}>
              <Route path="/" element={<MainWorkspace />} />
              <Route path="/stock/material/:materialLabel" element={<MaterialFichaPage />} />
              <Route path="/presupuestos/:id/imprimir" element={<PresupuestoPrintPage />} />
              <Route path="/presupuestos/:id/hoja-trabajo" element={<HojaTrabajoPrintPage />} />
              <Route
                path="/presupuestos/:id/cobros/imprimir"
                element={<CobrosComprobantePrintPage />}
              />
              <Route path="/obras-cobros/imprimir" element={<ObrasCobrosPrintPage />} />
              <Route path="/ordenes-trabajo/:id/rotulo" element={<OtRotuloPrintPage />} />
              <Route path="/ordenes-trabajo/:id/plano" element={<OtPlanoPage />} />
              <Route path="/remitos/:id/rotulos" element={<RemitoRotulosPrintPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
