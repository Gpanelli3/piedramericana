import { describe, expect, it } from "vitest";
import { etiquetaEtapaOt, otMasAtrasada } from "./etiquetas-ot";

const ot = (etapa: string, estado: "pending" | "in_progress" | "done" | "cancelled" = "in_progress") => ({
  etapa,
  estado,
});

describe("otMasAtrasada", () => {
  it("con una entregada y otra en corte, la venta sigue en corte", () => {
    const corte = ot("corte");
    expect(otMasAtrasada([ot("despacho", "done"), corte])).toBe(corte);
    expect(otMasAtrasada([corte, ot("despacho", "done")])).toBe(corte);
  });

  it("sigue el orden del proceso", () => {
    const r = otMasAtrasada([ot("despacho"), ot("produccion"), ot("medicion"), ot("corte")]);
    expect(r?.etapa).toBe("medicion");
  });

  it("entregada solo si están todas, sin contar las canceladas", () => {
    const r = otMasAtrasada([ot("corte", "cancelled"), ot("despacho", "done")]);
    expect(etiquetaEtapaOt(r?.etapa ?? null, r?.estado ?? null)).toBe("Entregada");
  });

  it("si están todas canceladas, cancelada; sin OTs, nada", () => {
    expect(otMasAtrasada([ot("corte", "cancelled")])?.estado).toBe("cancelled");
    expect(otMasAtrasada([])).toBeNull();
  });
});
