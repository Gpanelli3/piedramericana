"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { IncentivosCatalogo } from "@/components/equipo/IncentivosCatalogo";
import { PrestadoresCatalogo } from "@/components/equipo/PrestadoresCatalogo";
import { EmpleadosCatalogo } from "@/components/equipo/EmpleadosCatalogo";
import { SueldosCatalogo } from "@/components/equipo/SueldosCatalogo";
import { AdelantosCatalogo } from "@/components/equipo/AdelantosCatalogo";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EQUIPO_SECCION_LABELS,
  EQUIPO_SECCIONES,
  equipoSeccionDesdeParam,
  type EquipoSeccion,
} from "@/types/workspace";

function EquipoShell({
  seccion,
  onGoto,
  children,
}: {
  seccion: EquipoSeccion;
  onGoto: (next: EquipoSeccion) => void;
  children: ReactNode;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-background">
      <header className="border-b border-border bg-white">
        <div className="px-5 pt-5 pb-5 sm:px-6">
          <h1 className="text-xl font-bold tracking-tight text-foreground" data-guia="modulo-titulo">
            Equipo
          </h1>
        </div>
      </header>
      <main className="space-y-4 p-4 sm:p-6 [scrollbar-gutter:stable]">
        <Tabs value={seccion} onValueChange={(v) => onGoto(v as EquipoSeccion)}>
          <TabsList data-guia="pestanas" className="max-w-full overflow-x-auto">
            {EQUIPO_SECCIONES.map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                {EQUIPO_SECCION_LABELS[tab]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {children}
      </main>
    </div>
  );
}

export function VistaEquipo() {
  const [searchParams, setSearchParams] = useSearchParams();
  const seccion = useMemo(
    () => equipoSeccionDesdeParam(searchParams.get("eq")),
    [searchParams],
  );

  const gotoSeccion = useCallback(
    (next: EquipoSeccion) => {
      setSearchParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          n.set("ws", "equipo");
          n.set("eq", next);
          return n;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  let contenido: ReactNode;
  if (seccion === "empleados") contenido = <EmpleadosCatalogo />;
  else if (seccion === "sueldos") contenido = <SueldosCatalogo />;
  else if (seccion === "adelantos") contenido = <AdelantosCatalogo />;
  else if (seccion === "incentivos") contenido = <IncentivosCatalogo />;
  else contenido = <PrestadoresCatalogo />;

  return (
    <EquipoShell seccion={seccion} onGoto={gotoSeccion}>
      {contenido}
    </EquipoShell>
  );
}
