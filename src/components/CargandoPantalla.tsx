import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Espera antes de mostrar el indicador: si el código ya está, no parpadea. */
const DEMORA_MS = 200;

/**
 * Indicador mientras se descarga el código de una pantalla.
 * `pantallaCompleta` ocupa toda la ventana (rutas); si no, el área del módulo.
 */
export function CargandoPantalla({ pantallaCompleta = false }: { pantallaCompleta?: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setVisible(true), DEMORA_MS);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center bg-background text-muted-foreground",
        pantallaCompleta ? "min-h-dvh" : "min-h-0 flex-1",
      )}
    >
      {visible && (
        <span className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Cargando…
        </span>
      )}
    </div>
  );
}
