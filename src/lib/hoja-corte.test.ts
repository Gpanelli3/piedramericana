import { describe, expect, it } from "vitest";
import { armarHojasCorte } from "./hoja-corte";
import { planificarCorte } from "./plan-corte";

const ot = { id: "ot1", cliente: "Rinaldi", trabajo: "Mesada cocina", material: "Gris Mara" };
const plan = planificarCorte({
  piezas: [
    { key: "a", itemKey: "a", label: "Pieza", largoCm: 200, anchoCm: 60 },
    { key: "b", itemKey: "b", label: "Pieza", largoCm: 180, anchoCm: 60 },
  ],
  planchas: [
    { id: "c1", bulto: "GM-003", largoCm: 275, anchoCm: 165, loteCodigo: null, esRetazo: false },
  ],
});
const pieza = (key: string, otId: string, cliente: string, tituloOt: string) => ({
  key, otId, cliente, tituloOt, label: "Pieza", largoCm: 1, anchoCm: 1,
});

describe("armarHojasCorte", () => {
  it("una OT sola: todas las piezas son suyas", () => {
    const [hoja] = armarHojasCorte({ ot, plan, chapaIds: ["c1"], compartidos: [] });
    expect(hoja!.compartida).toBe(false);
    expect(hoja!.piezas.map((p) => [p.numero, p.cliente])).toEqual([[1, "Rinaldi"], [2, "Rinaldi"]]);
  });

  it("plancha compartida: cada pieza con su cliente y trabajo", () => {
    const [hoja] = armarHojasCorte({
      ot,
      plan,
      chapaIds: ["c1"],
      compartidos: [
        {
          chapaId: "c1",
          piezas: [
            pieza("a", "ot1", "Rinaldi", "Mesada cocina"),
            pieza("b", "ot2", "Ferreyra", "Mesada lavadero"),
          ],
        },
      ],
    });
    expect(hoja!.compartida).toBe(true);
    expect(hoja!.piezas.map((p) => `${p.label} ${p.cliente} ${p.trabajo}`).sort()).toEqual([
      "Pieza Ferreyra Mesada lavadero",
      "Pieza Rinaldi Mesada cocina",
    ]);
  });

  it("sin plan, o con otra plancha asignada, no sale hoja", () => {
    expect(armarHojasCorte({ ot, plan: null, chapaIds: ["c1"], compartidos: [] })).toEqual([]);
    expect(armarHojasCorte({ ot, plan, chapaIds: ["otra"], compartidos: [] })).toEqual([]);
  });
});
