import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { isSupabaseConfigured } from "@/lib/supabase";

type Resultado<T> = { data: T | null; error: { message: string } | null };

/**
 * Devuelve `res.data` o lanza un Error con `mensaje: detalle` (para usar dentro de queryFn).
 * Sin `mensaje`, el error sale con el texto que devolvió la API.
 */
export function datosOError<T>(res: Resultado<T>, mensaje?: string): T {
  if (res.error) {
    throw new Error(mensaje ? `${mensaje}: ${res.error.message}` : res.error.message);
  }
  return res.data as T;
}

type Opciones<T> = {
  queryKey: QueryKey;
  queryFn: () => Promise<T>;
  /** Valor mientras no hay datos (usar una constante fuera del componente). */
  vacio: T;
  enabled?: boolean;
  refetchOnWindowFocus?: boolean;
};

/**
 * Lista guardada en la caché compartida: al volver a la pantalla se ve al instante y se
 * revalida por detrás. Muestra un toast si falla la carga.
 *
 * - `cargando`: solo la primera vez (sin datos en caché).
 * - `setDatos`: cambio local inmediato (alta, edición, baja).
 * - `recargar`: vuelve a pedir los datos.
 */
export function useListaEnCache<T>({
  queryKey,
  queryFn,
  vacio,
  enabled = true,
  refetchOnWindowFocus,
}: Opciones<T>) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn,
    enabled: isSupabaseConfigured && enabled,
    refetchOnWindowFocus,
  });

  useEffect(() => {
    if (query.error) toast.error(query.error.message);
  }, [query.error]);

  // La clave cambia de identidad en cada render: se guarda la última para que
  // `setDatos` y `recargar` sean estables.
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;
  const vacioRef = useRef(vacio);
  vacioRef.current = vacio;

  const setDatos = useCallback(
    (fn: (prev: T) => T) => {
      queryClient.setQueryData<T>(keyRef.current, (prev) => fn(prev ?? vacioRef.current));
    },
    [queryClient],
  );

  const recargar = useCallback(
    () => queryClient.invalidateQueries({ queryKey: keyRef.current, exact: true }),
    [queryClient],
  );

  return {
    datos: query.data ?? vacio,
    cargando: query.isPending && query.fetchStatus !== "idle",
    setDatos,
    recargar,
  };
}
