import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchProcesamientosRecientes,
  registerCanteraProcesamiento,
  type FiltrosProcesamientos,
  type ProcesamientoListItem,
  type RegisterCanteraProcesamientoInput,
} from "@/lib/cantera-stock-api";

export function useCanteraProcesamientos(enabled = true, filtros: FiltrosProcesamientos = {}) {
  const { desde, hasta, materialId } = filtros;
  const hayFiltros = Boolean(desde || hasta || materialId);
  const [procesamientos, setProcesamientos] = useState<ProcesamientoListItem[]>([]);
  const [loading, setLoading] = useState(false);
  // Si cambian los filtros rápido, solo vale la respuesta del último pedido.
  const pedidoRef = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) {
      setProcesamientos([]);
      return;
    }
    const pedido = ++pedidoRef.current;
    setLoading(true);
    try {
      // Con filtros se trae más historia; sin filtros, los últimos.
      const data = await fetchProcesamientosRecientes(hayFiltros ? 500 : 20, { desde, hasta, materialId });
      if (pedido === pedidoRef.current) setProcesamientos(data);
    } catch {
      if (pedido === pedidoRef.current) setProcesamientos([]);
    } finally {
      if (pedido === pedidoRef.current) setLoading(false);
    }
  }, [enabled, hayFiltros, desde, hasta, materialId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const register = useCallback(
    async (input: RegisterCanteraProcesamientoInput) => {
      await registerCanteraProcesamiento(input);
      await reload();
    },
    [reload],
  );

  return { procesamientos, loading, reload, register };
}
