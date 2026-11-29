import { describe, expect, it } from "vitest";
import { elegirBorrador, esBorradorValido } from "@/components/presupuesto/wizard/borrador-eleccion";
import type { BorradorPresupuesto } from "@/components/presupuesto/wizard/borrador-local";
import { newOrdenTrabajo } from "@/components/presupuesto/wizard/types";

function borrador(guardadoEn: number, extra: Partial<BorradorPresupuesto> = {}): BorradorPresupuesto {
  return {
    version: 1,
    guardadoEn,
    resumen: { cliente: "Cliente", articulos: [] },
    datos: {
      clienteSeleccionadoId: "cli-1",
      contacto: "",
      origenVentas: "",
      vendedorId: "",
      comisionPct: "",
      tel: "",
      email: "",
      direccion: "",
      obsCabecera: "",
      listaPrecioId: "",
      cotizacionMixtaActiva: false,
      monedaFinal: "ars",
      ordenes: [newOrdenTrabajo("")],
      descuentoGlobalPct: "",
      logistica: {} as BorradorPresupuesto["datos"]["logistica"],
      mMedicionGlobal: false,
      mEntregaGlobal: false,
      mColocacionGlobal: false,
      totalMecGlobal: "",
      obsServiciosMec: "",
      lineasResumen: [],
    },
    ...extra,
  };
}

function vacio(guardadoEn: number): BorradorPresupuesto {
  const b = borrador(guardadoEn);
  return { ...b, datos: { ...b.datos, clienteSeleccionadoId: null } };
}

describe("elegirBorrador", () => {
  it("sin nada en ningún lado no ofrece borrador", () => {
    expect(elegirBorrador(null, { ok: true, borrador: null })).toBeNull();
    expect(elegirBorrador(null, { ok: false })).toBeNull();
  });

  it("ofrece el del servidor cuando en esta compu no hay (empezado en otra)", () => {
    const remoto = borrador(100);
    expect(elegirBorrador(null, { ok: true, borrador: remoto })).toBe(remoto);
  });

  it("entre local y servidor gana el más reciente", () => {
    const viejo = borrador(100);
    const nuevo = borrador(200);
    expect(elegirBorrador(viejo, { ok: true, borrador: nuevo })).toBe(nuevo);
    expect(elegirBorrador(nuevo, { ok: true, borrador: viejo })).toBe(nuevo);
  });

  it("sin internet vale la copia local", () => {
    const local = borrador(100, { subido: true });
    expect(elegirBorrador(local, { ok: false })).toBe(local);
  });

  it("si ya se había subido y el servidor no lo tiene, se cerró en otra compu: no se ofrece", () => {
    expect(elegirBorrador(borrador(100, { subido: true }), { ok: true, borrador: null })).toBeNull();
  });

  it("si nunca llegó a subirse (sin conexión), se ofrece la copia local", () => {
    const local = borrador(100);
    expect(elegirBorrador(local, { ok: true, borrador: null })).toBe(local);
  });

  it("ignora borradores sin contenido", () => {
    expect(elegirBorrador(vacio(300), { ok: true, borrador: vacio(400) })).toBeNull();
    const local = borrador(100);
    expect(elegirBorrador(local, { ok: true, borrador: vacio(400) })).toBe(local);
  });
});

describe("esBorradorValido", () => {
  it("acepta un borrador bien formado y rechaza datos viejos o rotos", () => {
    expect(esBorradorValido(borrador(1))).toBe(true);
    expect(esBorradorValido(null)).toBe(false);
    expect(esBorradorValido({ version: 2, datos: { ordenes: [] } })).toBe(false);
    expect(esBorradorValido({ version: 1, datos: {} })).toBe(false);
  });
});
