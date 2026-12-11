import { describe, expect, it } from "vitest";
import {
  conciliarPiedra,
  conciliarSemana,
  fechaTaller,
  lunesDeSemana,
  otEnSemana,
  rangoEntregasDeSemana,
  type OtConciliacion,
  type PlanchaStock,
} from "./conciliacion";

const slab = (id: string, l: number, a: number, retazo = false, otReservaId: string | null = null): PlanchaStock => ({
  id,
  bulto: id,
  largoCm: l,
  anchoCm: a,
  loteCodigo: null,
  esRetazo: retazo,
  piedraKey: "gm",
  otReservaId,
});

const ot = (otId: string, cliente: string, piezas: Array<[string, number, number]>, medidas = true): OtConciliacion => ({
  otId,
  titulo: `OT ${otId}`,
  cliente,
  fechaEntrega: "2026-12-18",
  medidasConfirmadas: medidas,
  piedraKey: "gm",
  piedraLabel: "Granito Gris Mara",
  piezas: piezas.map(([label, l, a], i) => ({ key: `p${i}`, itemKey: `i${i}`, label, largoCm: l, anchoCm: a })),
});

describe("fechas de taller", () => {
  it("el taller es 3 días antes de la entrega", () => {
    expect(fechaTaller("2026-12-18")).toBe("2026-12-15");
  });

  it("la semana va de lunes a domingo según la fecha de taller", () => {
    const lunes = lunesDeSemana(new Date(2026, 11, 17)); // jueves 17/12
    expect(lunes.getDate()).toBe(14);
    expect(otEnSemana("2026-12-18", lunes)).toBe(true); // taller 15/12
    expect(otEnSemana("2026-12-16", lunes)).toBe(false); // taller 13/12, semana anterior
    expect(rangoEntregasDeSemana(lunes)).toEqual({ desde: "2026-12-17", hasta: "2026-12-23" });
  });
});

describe("conciliarPiedra", () => {
  it("junta trabajos de clientes distintos en una sola plancha", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 200, 60]]), ot("b", "Pérez", [["Estante", 60, 30]])],
      [slab("GM-001", 280, 170), slab("GM-002", 280, 170)],
    );
    expect(g.cortes).toHaveLength(1);
    expect(g.cortes[0]!.otIds.sort()).toEqual(["a", "b"]);
    expect(g.cortesPorSeparado).toBe(2);
    expect(g.cortes[0]!.piezas.map((p) => p.cliente).sort()).toEqual(["López", "Pérez"]);
  });

  it("usa un sobrante cuando entran todas las piezas", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Zócalo", 60, 30]]), ot("b", "Pérez", [["Estante", 50, 25]])],
      [slab("GM-001", 280, 170), slab("R1", 120, 62, true)],
    );
    expect(g.cortes).toHaveLength(1);
    expect(g.cortes[0]!.plancha.bulto).toBe("R1");
  });

  it("deja aparte las OTs sin medidas y no las corta", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 200, 60]]), ot("b", "Pérez", [["Estante", 60, 30]], false)],
      [slab("GM-001", 280, 170)],
    );
    expect(g.ots.map((o) => o.otId)).toEqual(["a"]);
    expect(g.otsEsperandoMedidas.map((o) => o.otId)).toEqual(["b"]);
    expect(g.cortes[0]!.otIds).toEqual(["a"]);
  });

  it("no usa planchas reservadas para OTs de afuera", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 200, 60]])],
      [slab("GM-001", 280, 170, false, "otra-ot")],
    );
    expect(g.cortes).toHaveLength(0);
    expect(g.piezasSinCabida).toHaveLength(1);
  });
});

describe("conciliarSemana", () => {
  it("agrupa por piedra", () => {
    const carrara: OtConciliacion = { ...ot("c", "Gómez", [["Mesada", 100, 60]]), piedraKey: "mbc", piedraLabel: "Mármol Blanco Carrara" };
    const grupos = conciliarSemana(
      [ot("a", "López", [["Mesada", 200, 60]]), carrara],
      [slab("GM-001", 280, 170), { ...slab("MBC-1", 265, 154), piedraKey: "mbc" }],
    );
    expect(grupos.map((g) => g.piedraLabel)).toEqual(["Granito Gris Mara", "Mármol Blanco Carrara"]);
    expect(grupos[1]!.cortes[0]!.plancha.bulto).toBe("MBC-1");
  });
});
