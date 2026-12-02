import { describe, expect, it } from "vitest";
import { bachaConstancia, piezaConstancia } from "./constancia-entrega";

const base = {
  articuloLabel: "Mesada",
  unidad: "M2",
  modoIngreso: "dimensiones" as const,
  altoM: "2",
  anchoM: "0,60",
  cantidad: "3",
};

describe("piezaConstancia", () => {
  it("cantidad de piezas y medidas", () => {
    expect(piezaConstancia(base)).toEqual({ cantidad: "3", articulo: "Mesada", medidas: "2 × 0,6 m" });
  });

  it("con medidas y sin cantidad es una pieza", () => {
    expect(piezaConstancia({ ...base, cantidad: "" }).cantidad).toBe("1");
  });

  it("cargada por superficie: la cantidad son m², no piezas", () => {
    const p = piezaConstancia({ ...base, modoIngreso: "manual", altoM: "", anchoM: "", cantidad: "1,5" });
    expect(p).toEqual({ cantidad: "1,50 m²", articulo: "Mesada", medidas: "—" });
  });

  it("metros lineales con su alto", () => {
    const p = piezaConstancia({ ...base, unidad: "ML", altoM: "0,1", anchoM: "", cantidad: "3,2" });
    expect(p).toMatchObject({ cantidad: "3,2 ml", medidas: "alto 0,1 m" });
  });

  it("por unidad, sin medidas", () => {
    const p = piezaConstancia({ ...base, unidad: "UNI", altoM: "", anchoM: "", cantidad: "2" });
    expect(p).toMatchObject({ cantidad: "2", medidas: "—" });
  });
});

describe("bachaConstancia", () => {
  const bacha = { bacha_requerida: true, bacha_id: "b1", bacha_tipo: "Johnson", bacha_origen: "propia" };

  it("modelo y de quién es", () => {
    expect(bachaConstancia(bacha)).toBe("Johnson · Nuestra");
    expect(bachaConstancia({ ...bacha, bacha_origen: "cliente" })).toBe("Johnson · Del cliente");
  });

  it("sin asignar avisa que está pendiente", () => {
    expect(bachaConstancia({ ...bacha, bacha_id: null })).toBe("Bacha pendiente · Johnson · Nuestra");
  });

  it("si no lleva, nada", () => {
    expect(bachaConstancia({ ...bacha, bacha_requerida: false })).toBe("");
  });
});
