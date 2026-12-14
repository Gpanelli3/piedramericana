import { describe, expect, it } from "vitest";
import { DESCRIPCION_MODULOS, guiaDePantalla } from "@/lib/guia/pasos";
import { EQUIPO_SECCIONES, WORKSPACE_TABS } from "@/types/workspace";

const params = (q: string) => new URLSearchParams(q);

describe("guía de uso", () => {
  it("todos los módulos tienen su frase en el recorrido y su guía", () => {
    for (const tab of WORKSPACE_TABS) {
      if (tab !== "articulos") expect(DESCRIPCION_MODULOS[tab], tab).toBeDefined();
      expect(guiaDePantalla(tab, params("")), tab).not.toBeNull();
    }
  });

  it("cada sección de Equipo tiene su propia guía, que se recuerda aparte", () => {
    const claves = EQUIPO_SECCIONES.map((s) => guiaDePantalla("equipo", params(`eq=${s}`))!.clave);
    expect(new Set(claves).size).toBe(EQUIPO_SECCIONES.length);
    expect(claves[0]).toBe("modulo:equipo");
  });

  it("el armado de un presupuesto no usa la guía de la lista", () => {
    expect(guiaDePantalla("ventas", params("pv=nuevo"))!.clave).toBe("modulo:ventas:nuevo");
    expect(guiaDePantalla("ventas", params("pv=list"))!.clave).toBe("modulo:ventas");
  });

  it("una sección sin guía propia muestra la del módulo", () => {
    expect(guiaDePantalla("finanzas", params("fn=comisiones"))!.clave).toBe("modulo:finanzas");
  });
});
