import { describe, expect, it } from "vitest";
import {
  armarAprobacion,
  conciliarPiedra,
  conciliarSemana,
  fechaTaller,
  lunesDeSemana,
  mismasMedidas,
  otAtrasada,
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

describe("otAtrasada", () => {
  it("toma lo anterior a la semana, no lo que no tiene fecha", () => {
    const lunes = new Date(2026, 11, 14);
    expect(otAtrasada(null, lunes)).toBe(false);
    expect(otAtrasada("2026-12-16", lunes)).toBe(true); // taller 13/12
    expect(otAtrasada("2026-12-17", lunes)).toBe(false); // taller 14/12
  });
});

describe("conciliarPiedra", () => {
  it("deja la plancha ya reservada si cambiarla no ahorra", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 260, 62]])],
      [slab("SI-001", 306, 140), slab("SI-010", 306, 140, false, "a")],
    );
    expect(g.cortes.map((c) => c.plancha.bulto)).toEqual(["SI-010"]);
  });

  it("cambia las reservadas por un sobrante que alcanza para todas", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 280, 60]]), ot("b", "Pérez", [["Barra", 190, 45]])],
      [slab("NB-010", 300, 180, false, "a"), slab("NB-011", 300, 180, false, "b"), slab("R1", 300, 115, true)],
    );
    expect(g.cortes.map((c) => c.plancha.bulto)).toEqual(["R1"]);
    expect(g.cortesPorSeparado).toBe(2);
  });

  it("al juntar, prefiere una plancha ya reservada antes que una nueva", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 280, 60]]), ot("b", "Pérez", [["Barra", 190, 45]])],
      [slab("NB-001", 300, 180), slab("NB-010", 300, 180, false, "a"), slab("NB-011", 300, 180, false, "b")],
    );
    expect(g.cortes).toHaveLength(1);
    expect(["NB-010", "NB-011"]).toContain(g.cortes[0]!.plancha.bulto);
  });

  it("no reparte la misma plancha dos veces", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 280, 160]]), ot("b", "Pérez", [["Mesada", 280, 160]])],
      [slab("GM-001", 280, 170)],
    );
    expect(g.cortes).toHaveLength(1);
    expect(g.piezasSinCabida).toHaveLength(1);
  });

  it("muestra aparte las OTs medidas sin piezas", () => {
    const g = conciliarPiedra([ot("a", "López", [])], [slab("GM-001", 280, 170)]);
    expect(g.otsSinPiezas.map((o) => o.otId)).toEqual(["a"]);
  });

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

describe("armarAprobacion", () => {
  it("reserva la compartida, libera las que sobran y deja afuera a la OT que no cambia", () => {
    const g = conciliarPiedra(
      [
        ot("a", "López", [["Mesada", 280, 60]]),
        ot("b", "Pérez", [["Barra", 190, 45]]),
        ot("c", "Gómez", [["Isla", 290, 170]]),
      ],
      [
        slab("NB-010", 300, 180, false, "a"),
        slab("NB-011", 300, 180, false, "b"),
        slab("NB-012", 300, 180, false, "c"),
        slab("R1", 300, 115, true),
      ],
    );
    expect(g.ahorra).toBe(true);
    const r = armarAprobacion(g);
    expect(r.cortes.map((c) => c.plancha.bulto)).toEqual(["R1"]);
    expect(r.cortes[0]!.otIds.sort()).toEqual(["a", "b"]);
    expect(r.liberar.map((p) => p.bulto).sort()).toEqual(["NB-010", "NB-011"]);
    expect(Object.keys(r.planes).sort()).toEqual(["a", "b"]);
    expect(r.planes.a!.planchas.map((p) => p.bulto)).toEqual(["R1"]);
  });

  it("no hay nada para aprobar si no ahorra", () => {
    const g = conciliarPiedra(
      [ot("a", "López", [["Mesada", 260, 62]])],
      [slab("SI-001", 306, 140), slab("SI-010", 306, 140, false, "a")],
    );
    expect(g.ahorra).toBe(false);
    expect(armarAprobacion(g).cortes).toEqual([]);
  });
});

describe("mismasMedidas", () => {
  it("ignora el orden y el giro, y detecta cambios", () => {
    const p = (largoCm: number, anchoCm: number) => ({ largoCm, anchoCm });
    expect(mismasMedidas([p(60, 200), p(50, 30)], [p(50, 30), p(200, 60)])).toBe(true);
    expect(mismasMedidas([p(200, 60)], [p(201, 60)])).toBe(false);
    expect(mismasMedidas([p(200, 60)], [])).toBe(false);
  });
});

describe("conciliarSemana", () => {
  it("no ofrece las planchas que ya usó lo atrasado", () => {
    const usadas = new Set<string>();
    const stock = [slab("GM-001", 280, 170), slab("GM-002", 280, 170)];
    const a = conciliarSemana([ot("a", "López", [["Mesada", 200, 60]])], stock, usadas);
    const b = conciliarSemana([ot("b", "Pérez", [["Mesada", 200, 60]])], stock, usadas);
    expect(a[0]!.cortes[0]!.plancha.chapaId).not.toBe(b[0]!.cortes[0]!.plancha.chapaId);
  });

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

describe("cortar por separado", () => {
  const a = ot("a", "Ana", [["Mesada", 120, 60]]);
  const b = ot("b", "Beto", [["Mesada", 120, 60]]);
  const c = ot("c", "Caro", [["Mesada", 120, 60]]);
  const stock = [
    slab("A", 300, 180, false, "a"),
    slab("B", 300, 180, false, "b"),
    slab("C", 300, 180, false, "c"),
  ];

  it("cada OT queda con su plancha y no se ofrece aprobar", () => {
    const g = conciliarPiedra([a, b], stock, [["a", "b"]]);
    expect(g).toMatchObject({ porSeparado: true, ahorra: false, seLiberan: [] });
    expect(g.cortes.map((x) => [x.plancha.chapaId, x.otIds])).toEqual([["A", ["a"]], ["B", ["b"]]]);
  });

  it("si entra otra OT de la misma piedra, vuelve a proponer juntarlas", () => {
    const g = conciliarPiedra([a, b, c], stock, [["a", "b"]]);
    expect(g).toMatchObject({ porSeparado: false, ahorra: true });
    expect(g.cortes).toHaveLength(1);
  });

  it("si una ya se cortó, las que quedan siguen por separado", () => {
    expect(conciliarPiedra([a, b], stock, [["a", "b", "c"]]).porSeparado).toBe(true);
  });

  it("si queda una sola, vuelve a proponer el sobrante, salvo que ya se haya decidido que no", () => {
    const conRetazo = [...stock, slab("R", 130, 70, true)];
    const g = conciliarPiedra([a], conRetazo, [["a", "b"]]);
    expect(g).toMatchObject({ porSeparado: false, ahorra: true });
    expect(g.cortes[0]!.plancha.chapaId).toBe("R");
    expect(conciliarPiedra([a], conRetazo, [["a", "b"], ["a"]]).porSeparado).toBe(true);
  });

  it("no marca nada si juntarlas no ahorraba", () => {
    expect(conciliarPiedra([a], stock, [["a", "b"]]).porSeparado).toBe(false);
  });
});
