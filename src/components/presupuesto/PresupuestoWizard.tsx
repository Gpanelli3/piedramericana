"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { useNombreEmpresa } from "@/components/documentos/EmpresaCabecera";
import { descargarBlob, elementoComoPdfBlob, puedeCompartirArchivo } from "@/lib/descargar-pdf";
import { registrarEventoPrecio } from "@/lib/presupuesto-eventos-api";
import { urlWhatsapp } from "@/lib/whatsapp";
import {
  getPresupuestoById,
  insertPresupuestoRow,
  listUsuariosAsignables,
  updatePresupuestoRow,
  type UsuarioAsignable,
} from "@/lib/presupuestos-api";
import {
  PRESUPUESTO_PAYLOAD_VERSION,
  hydratePresupuestoPayloadV1,
  isPresupuestoPayloadV1,
  type PresupuestoPayloadV1,
} from "@/types/presupuesto-payload";
import { Check, Save, Share2, Trash2 } from "lucide-react";
import { useArticulos } from "@/hooks/useArticulos";
import { fetchPreciosMaterialesPorLista } from "@/lib/articulos-api";
import {
  articuloConPrecioToMock,
  buildLineaCalcInput,
  computeLineaPresupuesto,
  dimensionesHabilitadas,
  equivalentesMonedaMixta,
  esArticuloCobraMaterial,
  formatMetraje,
  importeMecPresupuesto,
  labelUnidad,
  materialPesoEstimadoDesdeOt,
  monedaDeListaPrecio,
  parseDecimalInput,
  precioMaterialDeOrden,
  precioSugeridoLinea,
  reponerPreciosSugeridosOrdenes,
  todasOtsExcluyenMec,
} from "@/lib/presupuesto-calculos";
import { listClients, type ClientePresupuesto } from "@/lib/clients-api";
import { ClienteFormDialog } from "@/components/clientes/ClienteFormDialog";
import { listMaterials } from "@/lib/materials-api";
import { ajustarLineasBacha } from "@/components/presupuesto/wizard/bacha-lineas";
import { ORIGEN_VENTA_OPCIONES } from "@/data/origen-venta";
import type { LineaResumenMoneda } from "@/components/presupuesto/PresupuestoResumenInterior";
import { PresupuestoDocumento } from "@/components/presupuesto/PresupuestoDocumento";
import { StepOrdenes, resumenArticulos } from "@/components/presupuesto/wizard/StepOrdenes";
import {
  CamposCliente,
  CamposObra,
  CamposServicios,
  ObservacionesGenerales,
  OrigenYComision,
} from "@/components/presupuesto/wizard/BloqueClienteObra";
import { PasoWizard, type EstadoPaso } from "@/components/presupuesto/wizard/PasoWizard";
import {
  borrarBorrador,
  borradorTieneContenido,
  buscarBorrador,
  cuandoSeGuardo,
  guardarBorrador,
  type BorradorPresupuesto,
} from "@/components/presupuesto/wizard/borrador";
import { TarjetaResumen } from "@/components/presupuesto/wizard/TarjetaResumen";
import { PickArticulo } from "@/components/presupuesto/wizard/fields";
import {
  newEmptyLineaItem,
  newOrdenTrabajo,
  otsCompartenUbicacion,
  snapshotUbicacionOt,
  type LogisticaPresupuesto,
  type LineaItemOT,
  type OrdenTrabajoWizard,
} from "@/components/presupuesto/wizard/types";
import {
  parseMoneyInput,
  validarPresupuestoCompleto,
  camposFaltantes,
  validarCamposObligatorios,
  validateCliente,
  validateMecRequisitos,
} from "@/components/presupuesto/wizard/validacion";
import type { MaterialWizardRow } from "@/types/material-catalog";
import {
  chapaIdsDePlan,
  mejorSobrante,
  piezasDesdeOrden,
  planificarCorte,
  type SobranteSugerido,
} from "@/lib/plan-corte";
import {
  DOLAR_SIN_CARGAR,
  getConfiguracionEmpresa,
  useConfiguracionEmpresa,
} from "@/lib/configuracion-api";
import { listChapasCandidatasPlan } from "@/lib/plan-corte-stock";
import {
  esChapaRetazo,
  listPlanchasBuscador,
  type PlanchaBuscadorRow,
} from "@/lib/stock-api";

export type { LineaItemOT } from "./wizard/types";

function formatUsd(n: number): string {
  return n.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatMontoFooter(n: number, moneda: "ars" | "usd"): string {
  if (moneda === "usd") return `US$${formatUsd(n)}`;
  try {
    return `$${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(Math.round(n))}`;
  } catch {
    return `$${Math.round(n)}`;
  }
}

export type PresupuestoWizardProps = {
  /** Si viene, abre el wizard hidratado para editar un pendiente existente. */
  presupuestoId?: string | null;
  /** Tras INSERT/UPDATE en Supabase: vuelta al listado y apertura de resumen desde el padre. */
  onPersisted?: (result: { id: string; numero: string }) => void | Promise<void>;
};

function generarNumeroPresupuesto(): string {
  const y = new Date().getFullYear();
  const n = Math.floor(1000 + Math.random() * 9000);
  return `PR-${y}-${n}`;
}

function buildPresupuestoPayloadV1(opts: {
  dolarHoy: number;
  clienteSeleccionadoId: string | null;
  clienteNombre: string;
  contacto: string;
  origenVentas: string;
  vendedorId: string | null;
  vendedorNombre: string;
  comisionPct: string;
  tel: string;
  email: string;
  direccion: string;
  obsCabecera: string;
  listaPrecioId: string;
  monedaPresupuesto: "ars" | "usd";
  ordenes: OrdenTrabajoWizard[];
  descuentoGlobalPct: string;
  logistica: LogisticaPresupuesto;
  mMedicionGlobal: boolean;
  mEntregaGlobal: boolean;
  mColocacionGlobal: boolean;
  totalMecGlobal: string;
  obsServiciosMec: string;
  lineasResumen: LineaResumenMoneda[];
  cotizacionMixtaActiva: boolean;
  monedaFinal: string;
  totalUsdEquivalente: number;
  totalArsEquivalente: number;
  materialM2: number;
  materialTon: number | null;
  totalPresupuesto: number;
}): PresupuestoPayloadV1 {
  return {
    version: PRESUPUESTO_PAYLOAD_VERSION,
    dolarHoy: opts.dolarHoy,
    clienteId: opts.clienteSeleccionadoId,
    clienteNombre: opts.clienteNombre,
    contacto: opts.contacto,
    origenVentas: opts.origenVentas,
    vendedorId: opts.vendedorId,
    vendedorNombre: opts.vendedorNombre,
    comisionPct: opts.comisionPct,
    tel: opts.tel,
    email: opts.email,
    direccion: opts.direccion,
    obsCabecera: opts.obsCabecera,
    listaPrecioId: opts.listaPrecioId,
    monedaPresupuesto: opts.monedaPresupuesto,
    ordenes: opts.ordenes,
    descuentoGlobalPct: opts.descuentoGlobalPct,
    logistica: opts.logistica,
    mMedicionGlobal: opts.mMedicionGlobal,
    mEntregaGlobal: opts.mEntregaGlobal,
    mColocacionGlobal: opts.mColocacionGlobal,
    totalMecGlobal: opts.totalMecGlobal,
    obsServiciosMec: opts.obsServiciosMec,
    lineasResumen: opts.lineasResumen.map((ln) => ({ ...ln })),
    cotizacionMixtaActiva: opts.cotizacionMixtaActiva,
    monedaFinal: opts.monedaFinal,
    totalUsdEquivalente: opts.totalUsdEquivalente,
    totalArsEquivalente: opts.totalArsEquivalente,
    materialM2Presupuesto: opts.materialM2,
    materialTonEstimadoPresupuesto: opts.materialTon,
    totalPresupuesto: opts.totalPresupuesto,
  };
}

export function PresupuestoWizard(props: PresupuestoWizardProps = {}) {
  const { onPersisted, presupuestoId = null } = props;
  const { user } = useAuth();
  const empresa = useConfiguracionEmpresa();
  // Dólar del día cargado en Configuración; un presupuesto existente conserva el suyo.
  const [dolarHoy, setDolarHoy] = useState(
    () => getConfiguracionEmpresa().dolar_hoy ?? DOLAR_SIN_CARGAR,
  );
  const editando = Boolean(presupuestoId);
  /** Paso abierto (1 cliente, 2 obra, 3 artículos, 4 servicios). */
  const [pasoActivo, setPasoActivo] = useState<number | null>(editando ? null : 1);
  useEffect(() => {
    if (!editando && empresa.dolar_hoy) setDolarHoy(empresa.dolar_hoy);
  }, [editando, empresa.dolar_hoy]);
  /** En la 1ª carga de artículos en edición no pisamos precios guardados. */
  const omitirSyncPreciosRef = useRef(editando);
  const [editCargando, setEditCargando] = useState(editando);
  const [editNumero, setEditNumero] = useState<string | null>(null);
  const [editLoadError, setEditLoadError] = useState<string | null>(null);

  /** Solo MEC único para todo el presupuesto (no hay modo por OT en UI). */
  const mecScope = "global" as const;
  const [mMedicionGlobal, setMMedicionGlobal] = useState(false);
  const [mEntregaGlobal, setMEntregaGlobal] = useState(false);
  const [mColocacionGlobal, setMColocacionGlobal] = useState(false);
  const [totalMecGlobal, setTotalMecGlobal] = useState("0");
  const [obsServiciosMec, setObsServiciosMec] = useState("");

  const [clientesLocales, setClientesLocales] = useState<ClientePresupuesto[]>(
    () => [],
  );
  const [clientesCargando, setClientesCargando] = useState(isSupabaseConfigured);
  const [clienteSeleccionadoId, setClienteSeleccionadoId] = useState<
    string | null
  >(null);
  const [contacto, setContacto] = useState("");
  const [origenVentas, setOrigenVentas] = useState("");
  const [vendedorId, setVendedorId] = useState("");
  const [comisionPct, setComisionPct] = useState("");
  const [usuarios, setUsuarios] = useState<UsuarioAsignable[]>([]);
  const [usuariosCargando, setUsuariosCargando] = useState(isSupabaseConfigured);
  const [tel, setTel] = useState("");
  const [email, setEmail] = useState("");
  const [direccion, setDireccion] = useState("");
  const [obsCabecera, setObsCabecera] = useState("");
  const [listaPrecioId, setListaPrecioId] = useState<string>("");
  const [monedaFallback, setMonedaFallback] = useState<"ars" | "usd">("ars");

  // Hook de artículos dinámicos: se recarga cuando cambia la lista de precio
  const {
    listas: listasPrecios,
    articulos: articulosBd,
    cargando: articulosCargando,
  } = useArticulos(listaPrecioId);

  // Alta nueva: si no hay lista, usar la primera activa. Al editar no reasignar
  // (el payload puede apuntar a una lista ya inactiva).
  useEffect(() => {
    if (editCargando) return;
    if (listaPrecioId) return;
    if (listasPrecios.length === 0) return;
    setListaPrecioId(listasPrecios[0]!.id);
  }, [listaPrecioId, listasPrecios, editCargando]);

  useEffect(() => {
    if (!listaPrecioId || !isSupabaseConfigured) {
      setPreciosMaterial({});
      return;
    }
    let cancelled = false;
    void fetchPreciosMaterialesPorLista(listaPrecioId).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        toast.error(`No se pudieron cargar los precios de materiales: ${error.message}`);
        setPreciosMaterial({});
        setPreciosMaterialEpoch((n) => n + 1);
        return;
      }
      setPreciosMaterial(data ?? {});
      setPreciosMaterialEpoch((n) => n + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [listaPrecioId]);

  const [materials, setMaterials] = useState<MaterialWizardRow[]>([]);
  const [materialesCargando, setMateriaesCargando] =
    useState(isSupabaseConfigured);
  const [preciosMaterial, setPreciosMaterial] = useState<Record<string, number>>(
    {},
  );
  const [preciosMaterialEpoch, setPreciosMaterialEpoch] = useState(0);
  const [planchas, setPlanchas] = useState<PlanchaBuscadorRow[]>([]);
  const [planchasListas, setPlanchasListas] = useState(!isSupabaseConfigured);
  const catalogoCargando =
    materialesCargando || articulosCargando || !planchasListas;

  const [ordenes, setOrdenes] = useState<OrdenTrabajoWizard[]>(() => [
    newOrdenTrabajo(""),
  ]);
  const [planCorteLoading, setPlanCorteLoading] = useState(false);
  /** Por OT: sobrante de otro trabajo donde entran todas las piezas (si el plan usa una plancha entera). */
  const [sobrantes, setSobrantes] = useState<
    Record<string, SobranteSugerido & { materialLabel: string }>
  >({});
  const [descuentoGlobalPct, setDescuentoGlobalPct] = useState("");

  const [logistica, setLogistica] = useState<LogisticaPresupuesto>(() => ({
    fechaCoord: "",
    fechaEntrega: "",
    observacion: "",
  }));

  const [cotizacionMixtaActiva, setCotizacionMixtaActiva] = useState(true);
  const [monedaFinal, setMonedaFinal] = useState("pesos");
  const [lineasResumen, setLineasResumen] = useState<LineaResumenMoneda[]>([
    {
      id: "piedra",
      label: "Piedra / chapa del material",
      monto: "0",
      moneda: "ars",
    },
    {
      id: "mo",
      label: "Mano de obra y pulido",
      monto: "0",
      moneda: "ars",
    },
    {
      id: "perf",
      label: "Perforaciones (trasforos)",
      monto: "0",
      moneda: "ars",
    },
    { id: "flete", label: "Fletes e insumos", monto: "0", moneda: "ars" },
  ]);

  const [dialogClienteAbierto, setDialogClienteAbierto] = useState(false);
  const [prefillNombreCliente, setPrefillNombreCliente] = useState("");

  const [grabarError, setGrabarError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /* ── Borrador local: retomar un presupuesto nuevo que quedó sin guardar ── */
  const [borradorPendiente, setBorradorPendiente] = useState<BorradorPresupuesto | null>(null);
  /** true cuando ya se decidió (o no había nada): recién ahí se guarda el progreso. */
  const [borradorResuelto, setBorradorResuelto] = useState(editando);
  const persistidoRef = useRef(false);
  /** Presupuesto ya guardado como borrador desde esta pantalla: los siguientes guardados lo actualizan. */
  const [idGuardado, setIdGuardado] = useState<string | null>(null);
  const [numeroGuardado, setNumeroGuardado] = useState<string | null>(null);
  const [compartirPendiente, setCompartirPendiente] = useState<{ id: string; numero: string } | null>(
    null,
  );
  const docCompartirRef = useRef<HTMLDivElement>(null);
  /** Después de intentar confirmar o compartir con datos incompletos, marcar en rojo lo que falta. */
  const [marcarFaltantes, setMarcarFaltantes] = useState(false);
  const nombreEmpresa = useNombreEmpresa();
  /** Al retomar un borrador, abrir el primer paso que falta completar. */
  const abrirPrimerPendienteRef = useRef(false);

  // Busca un presupuesto a medio cargar en esta compu y en el servidor (el más reciente).
  useEffect(() => {
    if (editando || borradorResuelto || !user?.id) return;
    let cancelado = false;
    void buscarBorrador(user.id).then((b) => {
      if (cancelado) return;
      if (b) setBorradorPendiente(b);
      else setBorradorResuelto(true);
    });
    return () => {
      cancelado = true;
    };
  }, [editando, borradorResuelto, user?.id]);

  const retomarBorrador = (b: BorradorPresupuesto) => {
    const d = b.datos;
    omitirSyncPreciosRef.current = true;
    setClienteSeleccionadoId(d.clienteSeleccionadoId);
    setContacto(d.contacto);
    setOrigenVentas(d.origenVentas);
    if (d.vendedorId) setVendedorId(d.vendedorId);
    setComisionPct(d.comisionPct);
    setTel(d.tel);
    setEmail(d.email);
    setDireccion(d.direccion);
    setObsCabecera(d.obsCabecera);
    if (d.listaPrecioId) setListaPrecioId(d.listaPrecioId);
    setCotizacionMixtaActiva(d.cotizacionMixtaActiva);
    setMonedaFinal(d.monedaFinal);
    setOrdenes(d.ordenes.length > 0 ? d.ordenes : [newOrdenTrabajo("")]);
    setDescuentoGlobalPct(d.descuentoGlobalPct);
    setLogistica(d.logistica);
    setMMedicionGlobal(d.mMedicionGlobal);
    setMEntregaGlobal(d.mEntregaGlobal);
    setMColocacionGlobal(d.mColocacionGlobal);
    setTotalMecGlobal(d.totalMecGlobal);
    setObsServiciosMec(d.obsServiciosMec);
    if (d.lineasResumen?.length) setLineasResumen(d.lineasResumen);
    abrirPrimerPendienteRef.current = true;
    setBorradorPendiente(null);
    setBorradorResuelto(true);
  };

  const descartarBorrador = () => {
    borrarBorrador(user?.id);
    setBorradorPendiente(null);
    setBorradorResuelto(true);
  };
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setClientesCargando(false);
      return;
    }
    let cancelled = false;
    async function loadClientes() {
      setClientesCargando(true);
      const { data, error } = await listClients();
      if (cancelled) return;
      if (error) {
        toast.error(`No se pudieron cargar los clientes: ${error.message}`);
        setClientesLocales([]);
      } else {
        setClientesLocales(data);
      }
      setClientesCargando(false);
    }
    void loadClientes();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setMateriaesCargando(false);
      return;
    }
    let cancelled = false;
    async function load() {
      setMateriaesCargando(true);
      try {
        const { data: mats, error: matsErr } = await listMaterials();
        if (cancelled) return;
        if (matsErr) {
          setMaterials([]);
          toast.error(`No se pudo cargar el catálogo de materiales: ${matsErr.message}`);
        } else {
          setMaterials(mats);
          if (mats.length > 0) {
            setOrdenes((prev) =>
              prev.map((o) =>
                !o.materialId.trim() || mats.some((m) => m.id === o.materialId)
                  ? o
                  : { ...o, materialId: "" },
              ),
            );
          }
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(
            error instanceof Error
              ? error.message
              : "No se pudo cargar el catálogo inicial del presupuesto.",
          );
        }
      } finally {
        if (!cancelled) setMateriaesCargando(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const listaPrecioActual = useMemo(
    () => listasPrecios.find((lista) => lista.id === listaPrecioId) ?? null,
    [listaPrecioId, listasPrecios],
  );
  const monedaPresupuesto = monedaDeListaPrecio(listaPrecioActual, monedaFallback);

  const extraChapaKey = useMemo(
    () =>
      [...new Set(ordenes.map((o) => o.chapaSugeridaId).filter((id): id is string => Boolean(id)))]
        .sort()
        .join(","),
    [ordenes],
  );

  useEffect(() => {
    if (presupuestoId && editCargando) return;
    let cancelled = false;
    void listPlanchasBuscador({
      extraIds: extraChapaKey ? extraChapaKey.split(",") : [],
    }).then(
      (rows) => {
        if (cancelled) return;
        setPlanchas(rows);
        setPlanchasListas(true);
      },
      (error: unknown) => {
        if (cancelled) return;
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudieron cargar las planchas de Stock.",
        );
        setPlanchasListas(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [extraChapaKey, editCargando, presupuestoId]);

  useEffect(() => {
    if (editCargando) return;
    if (articulosBd.length === 0) return;
    if (!planchasListas) return;
    if (omitirSyncPreciosRef.current) {
      if (listaPrecioId && preciosMaterialEpoch === 0) return;
      omitirSyncPreciosRef.current = false;
      return;
    }
    setOrdenes((prev) =>
      reponerPreciosSugeridosOrdenes(prev, articulosBd, preciosMaterial),
    );
  }, [
    editCargando,
    articulosBd,
    preciosMaterial,
    preciosMaterialEpoch,
    listaPrecioId,
    planchasListas,
  ]);

  useEffect(() => {
    if (!presupuestoId) {
      setEditCargando(false);
      setEditNumero(null);
      setEditLoadError(null);
      return;
    }
    if (!isSupabaseConfigured) {
      setEditCargando(false);
      setEditLoadError("Supabase no está configurado; no se puede editar.");
      return;
    }

    let cancelled = false;
    async function loadEdit() {
      setEditCargando(true);
      setEditLoadError(null);
      omitirSyncPreciosRef.current = true;
      const { data, error } = await getPresupuestoById(presupuestoId!);
      if (cancelled) return;
      if (error || !data) {
        setEditLoadError(error?.message ?? "No se pudo cargar el presupuesto.");
        setEditCargando(false);
        return;
      }
      if (data.status !== "pendiente") {
        setEditLoadError("Solo se pueden editar presupuestos pendientes.");
        setEditCargando(false);
        return;
      }
      const raw = data.payload;
      if (!raw || !isPresupuestoPayloadV1(raw)) {
        setEditLoadError("El detalle guardado no es compatible con el wizard.");
        setEditCargando(false);
        return;
      }
      const payload = hydratePresupuestoPayloadV1(raw);
      setEditNumero(data.numero);
      setClienteSeleccionadoId(payload.clienteId ?? data.client_id ?? null);
      setContacto(payload.contacto ?? "");
      setOrigenVentas(payload.origenVentas ?? "");
      setVendedorId(payload.vendedorId ?? data.created_by ?? "");
      setComisionPct(payload.comisionPct ?? "");
      setTel(payload.tel ?? "");
      setEmail(payload.email ?? "");
      setDireccion(payload.direccion ?? "");
      setObsCabecera(payload.obsCabecera ?? "");
      setListaPrecioId(payload.listaPrecioId ?? "");
      setMonedaFallback(payload.monedaPresupuesto === "ars" ? "ars" : "usd");
      if (payload.dolarHoy > 0) setDolarHoy(payload.dolarHoy);
      if (typeof payload.cotizacionMixtaActiva === "boolean") {
        setCotizacionMixtaActiva(payload.cotizacionMixtaActiva);
      }
      if (payload.monedaFinal === "pesos" || payload.monedaFinal === "dolares") {
        setMonedaFinal(payload.monedaFinal);
      }
      setOrdenes(
        payload.ordenes.length > 0 ? payload.ordenes : [newOrdenTrabajo("")],
      );
      setDescuentoGlobalPct(payload.descuentoGlobalPct ?? "");
      setLogistica({
        fechaCoord: payload.logistica?.fechaCoord ?? "",
        fechaEntrega: payload.logistica?.fechaEntrega ?? "",
        horaEntrega: payload.logistica?.horaEntrega ?? "",
        fechaMedicion: payload.logistica?.fechaMedicion ?? "",
        horaMedicion: payload.logistica?.horaMedicion ?? "",
        medidorId: payload.logistica?.medidorId ?? "",
        observacion: payload.logistica?.observacion ?? "",
      });
      setMMedicionGlobal(Boolean(payload.mMedicionGlobal));
      setMEntregaGlobal(Boolean(payload.mEntregaGlobal));
      setMColocacionGlobal(Boolean(payload.mColocacionGlobal));
      setTotalMecGlobal(payload.totalMecGlobal ?? "0");
      setObsServiciosMec(payload.obsServiciosMec ?? "");
      if (payload.lineasResumen?.length) {
        setLineasResumen(payload.lineasResumen.map((ln) => ({ ...ln })));
      }
      setEditCargando(false);
    }
    void loadEdit();
    return () => {
      cancelled = true;
    };
  }, [presupuestoId]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setUsuariosCargando(false);
      return;
    }
    let cancelled = false;
    void listUsuariosAsignables().then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        toast.error(`No se pudieron cargar los vendedores: ${error.message}`);
        setUsuarios([]);
      } else {
        setUsuarios(data);
      }
      setUsuariosCargando(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (editando || editCargando || vendedorId || !user?.id) return;
    setVendedorId(user.id);
  }, [editando, editCargando, vendedorId, user?.id]);

  const clienteSeleccionado = useMemo(
    () =>
      clienteSeleccionadoId
        ? clientesLocales.find((c) => c.id === clienteSeleccionadoId)
        : undefined,
    [clienteSeleccionadoId, clientesLocales],
  );

  const aplicarCliente = useCallback((c: ClientePresupuesto) => {
    setClienteSeleccionadoId(c.id);
    setContacto(c.contacto);
    setTel(c.tel);
    setEmail(c.email);
    setDireccion(c.direccion);
  }, []);

  const limpiarCliente = useCallback(() => {
    setClienteSeleccionadoId(null);
  }, []);

  const abrirNuevoCliente = (prefillNombre = "") => {
    setPrefillNombreCliente(prefillNombre);
    setDialogClienteAbierto(true);
  };

  const onClienteGuardadoDesdeWizard = (data: ClientePresupuesto) => {
    setClientesLocales((rows) => {
      const sin = rows.filter((c) => c.id !== data.id);
      return [...sin, data].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    });
    aplicarCliente(data);
  };

  const patchOrden = (key: string, patch: Partial<OrdenTrabajoWizard>) => {
    setOrdenes((rows) =>
      rows.map((r) => {
        if (r.key !== key) return r;
        const merged = { ...r, ...patch };
        // «Lleva bacha» / origen: agrega o quita las líneas de cobro de la bacha.
        const next =
          patch.llevaBacha !== undefined || patch.bachaOrigen !== undefined
            ? ajustarLineasBacha(merged, articulosBd)
            : merged;
        const activaPiedraCliente =
          patch.piedraDelCliente === true && r.piedraDelCliente !== true;
        const materialId = patch.materialId;
        const cambiaMaterial = materialId != null && materialId !== r.materialId;
        if (!activaPiedraCliente && !cambiaMaterial) return next;
        const precioMaterial = precioMaterialDeOrden({
          piedraDelCliente: next.piedraDelCliente,
          materialId: next.materialId,
          preciosMaterial,
        });
        next.items = next.items.map((linea) => {
          const articulo = articulosBd.find((a) => a.id === linea.articuloId);
          if (!articulo || !esArticuloCobraMaterial(articulo.codigo)) return linea;
          return {
            ...linea,
            precioUnitario: precioSugeridoLinea({
              codigoArticulo: articulo.codigo,
              precioTrabajo: articulo.precio,
              precioMaterial,
            }),
          };
        });
        return next;
      }),
    );
  };

  const addOrdenTrabajo = () => {
    setOrdenes((rows) => {
      const nueva = newOrdenTrabajo("");
      const first = rows[0];
      if (first && otsCompartenUbicacion(rows)) {
        Object.assign(nueva, snapshotUbicacionOt(first));
      }
      return [...rows, nueva];
    });
  };

  const patchUbicacionCompartida = (
    _key: string,
    patch: Partial<OrdenTrabajoWizard>,
  ) => {
    setOrdenes((rows) => rows.map((r) => ({ ...r, ...patch })));
  };

  const compartenUbicacion = useMemo(() => otsCompartenUbicacion(ordenes), [ordenes]);

  const removeOrdenTrabajo = (key: string) => {
    setOrdenes((rows) =>
      rows.length <= 1 ? rows : rows.filter((r) => r.key !== key),
    );
  };

  const addItem = (otKey: string) => {
    setOrdenes((rows) =>
      rows.map((r) =>
        r.key === otKey
          ? { ...r, items: [...r.items, newEmptyLineaItem()] }
          : r,
      ),
    );
  };

  const removeItem = (otKey: string, lineKey: string) => {
    setOrdenes((rows) =>
      rows.map((r) => {
        if (r.key !== otKey) return r;
        return { ...r, items: r.items.filter((l) => l.key !== lineKey) };
      }),
    );
  };

  const patchItem = (
    otKey: string,
    lineKey: string,
    patch: Partial<LineaItemOT>,
  ) => {
    setOrdenes((rows) =>
      rows.map((r) =>
        r.key !== otKey
          ? r
          : {
              ...r,
              items: r.items.map((l) =>
                l.key === lineKey ? { ...l, ...patch } : l,
              ),
            },
      ),
    );
  };

  const planCorteInputKey = useMemo(
    () =>
      ordenes
        .map((ot) =>
          [
            ot.key,
            ot.materialId,
            ot.materialLibre ?? "",
            ot.piedraDelCliente ? "1" : "0",
            ot.chapaSugeridaId ?? "",
            ot.items
              .map(
                (i) =>
                  `${i.articuloId}:${i.modoIngreso}:${i.altoM}:${i.anchoM}:${i.cantidad}`,
              )
              .join(","),
          ].join("|"),
        )
        .join("||"),
    [ordenes],
  );

  useEffect(() => {
    if (!isSupabaseConfigured || editCargando) return;
    let cancel = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        setPlanCorteLoading(true);
        const nextPlans = new Map<string, OrdenTrabajoWizard["planCorte"]>();
        const nextSobrantes: Record<string, SobranteSugerido & { materialLabel: string }> = {};
        for (const ot of ordenes) {
          if (ot.piedraDelCliente) {
            nextPlans.set(ot.key, null);
            continue;
          }
          const piezas = piezasDesdeOrden(ot, articulosBd);
          const materialNombre =
            materials.find((m) => m.id === ot.materialId)?.name ??
            ot.materialLibre ??
            "";
          if (piezas.length === 0) {
            nextPlans.set(
              ot.key,
              planificarCorte({
                piezas: [],
                planchas: [],
                materialId: ot.materialId || null,
                materialLabel: materialNombre,
              }),
            );
            continue;
          }
          const candidatas = await listChapasCandidatasPlan({
            materialId: ot.materialId || null,
            materialLabel: materialNombre,
          });
          if (cancel) return;
          const planchas = candidatas.data.map((c) => ({
            id: c.id,
            bulto: c.bulto,
            largoCm: Number(c.largo_cm),
            anchoCm: Number(c.ancho_cm),
            loteCodigo: c.lote_codigo,
            esRetazo: esChapaRetazo({
              chapaOrigenId: c.chapa_origen_id,
              motivoEstado: c.motivo_estado,
            }),
            espesorCm: c.espesor_cm != null ? Number(c.espesor_cm) : null,
          }));
          const plan = planificarCorte({
            piezas,
            planchas,
            materialId: ot.materialId || null,
            materialLabel: materialNombre,
            forzarChapaIds: ot.chapaSugeridaId ? [ot.chapaSugeridaId] : null,
          });
          const sobrante = mejorSobrante({ piezas, planchas, plan });
          if (sobrante) {
            const row = candidatas.data.find((c) => c.id === sobrante.chapaId);
            nextSobrantes[ot.key] = {
              ...sobrante,
              materialLabel: row?.material_label?.trim() || materialNombre,
            };
          }
          if (ot.planCorte?.confirmado) {
            const prev = new Set(chapaIdsDePlan(ot.planCorte));
            const next = new Set(chapaIdsDePlan(plan));
            if (prev.size === next.size && [...prev].every((id) => next.has(id))) {
              plan.confirmado = true;
            }
          }
          nextPlans.set(ot.key, plan);
        }
        if (cancel) return;
        setSobrantes(nextSobrantes);
        setOrdenes((rows) =>
          rows.map((r) => {
            if (!nextPlans.has(r.key)) return r;
            const plan = nextPlans.get(r.key) ?? null;
            const prev = r.planCorte ?? null;
            if (
              prev?.fingerprint === plan?.fingerprint &&
              prev?.confirmado === plan?.confirmado &&
              (prev?.planchas.length ?? 0) === (plan?.planchas.length ?? 0)
            ) {
              return r;
            }
            return { ...r, planCorte: plan };
          }),
        );
        setPlanCorteLoading(false);
      })();
    }, 400);
    return () => {
      cancel = true;
      window.clearTimeout(handle);
    };
    // planCorteInputKey cubre material/medidas/chapa; ordenes se lee fresco del closure del timeout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planCorteInputKey, articulosBd, materials, editCargando]);

  const onArticuloChange = (
    otKey: string,
    lineKey: string,
    articuloId: string,
  ) => {
    if (!articuloId) {
      patchItem(otKey, lineKey, {
        articuloId: "",
        modoIngreso: "dimensiones",
        precioUnitario: "",
        cantidad: "1",
        altoM: "0",
        anchoM: "0",
        desperdicioPct: "0",
      });
      return;
    }
    const artBd = articulosBd.find((a) => a.id === articuloId);
    if (!artBd) return;
    const art = articuloConPrecioToMock(artBd);
    const ot = ordenes.find((o) => o.key === otKey);
    patchItem(otKey, lineKey, {
      articuloId,
      modoIngreso: art.preferModoManualM2 ? "manual" : "dimensiones",
      precioUnitario: precioSugeridoLinea({
        codigoArticulo: artBd.codigo,
        precioTrabajo: artBd.precio,
        precioMaterial: ot
          ? precioMaterialDeOrden({
              piedraDelCliente: ot.piedraDelCliente,
              materialId: ot.materialId,
              preciosMaterial,
            })
          : null,
      }),
      cantidad: "1",
      altoM: "0",
      anchoM: "0",
      desperdicioPct: "0",
    });
  };

  const totalesItems = useMemo(() => {
    let subtotal = 0;
    let totalM2 = 0;
    let totalMl = 0;
    let totalTon = 0;
    const porOt: {
      key: string;
      titulo: string;
      subtotal: number;
      m2: number;
      ml: number;
      ton: number;
      cantLineas: number;
    }[] = [];
    for (const ot of ordenes) {
      const materialRow = materials.find((m) => m.id === ot.materialId);
      let sOt = 0;
      let m2Ot = 0;
      let mlOt = 0;
      let tonOt = 0;
      let nLineas = 0;
      for (const line of ot.items) {
        const artBd = articulosBd.find((a) => a.id === line.articuloId);
        const art = artBd ? articuloConPrecioToMock(artBd) : undefined;
        if (!art) continue;
        const calc = buildLineaCalcInput(art, line);
        const { m2Linea, mlLinea, subtotal: subL } = computeLineaPresupuesto(art, calc);
        subtotal += subL;
        totalM2 += m2Linea;
        totalMl += mlLinea;
        sOt += subL;
        m2Ot += m2Linea;
        mlOt += mlLinea;
        nLineas += 1;
        const peso = materialPesoEstimadoDesdeOt(m2Linea, {
          materialKind: materialRow?.material_kind ?? "marmol",
          pesoPorM2Kg: materialRow?.peso_por_m2_kg,
        });
        if (peso) {
          totalTon += peso.ton;
          tonOt += peso.ton;
        }
      }
      porOt.push({
        key: ot.key,
        titulo: ot.titulo.trim() || "Sin título",
        subtotal: sOt,
        m2: m2Ot,
        ml: mlOt,
        ton: tonOt,
        cantLineas: nLineas,
      });
    }
    const dPct = Math.max(0, parseMoneyInput(descuentoGlobalPct));
    const factor = 1 - Math.min(dPct, 100) / 100;
    const totalConDesc = subtotal * factor;
    return {
      subtotal,
      totalM2,
      totalMl,
      totalTon,
      totalConDesc,
      porOt,
      descuentoPct: dPct,
    };
  }, [ordenes, descuentoGlobalPct, materials, articulosBd]);

  useEffect(() => {
    const v = totalesItems.totalConDesc;
    const montoStr = typeof v === "number" && Number.isFinite(v) ? String(v) : "0";
    setLineasResumen((prev) =>
      prev.map((row) =>
        row.id === "piedra" ? { ...row, moneda: monedaPresupuesto, monto: montoStr } : row,
      ),
    );
  }, [totalesItems.totalConDesc, monedaPresupuesto]);

  const totalMecImporte = useMemo(() => {
    return importeMecPresupuesto({
      mMedicion: mMedicionGlobal,
      mEntrega: mEntregaGlobal,
      mColocacion: mColocacionGlobal,
      totalMec: totalMecGlobal,
      ordenes,
    });
  }, [mMedicionGlobal, mEntregaGlobal, mColocacionGlobal, totalMecGlobal, ordenes]);

  const { totalUsdEquivalente, totalArsEquivalente, totalPresupuesto } = useMemo(() => {
    const eq = equivalentesMonedaMixta({
      items: totalesItems.totalConDesc,
      monedaItems: monedaPresupuesto,
      mecArs: totalMecImporte,
      dolarHoy,
    });
    return {
      totalUsdEquivalente: eq.totalUsd,
      totalArsEquivalente: eq.totalArs,
      totalPresupuesto: eq.totalEnMonedaItems,
    };
  }, [totalesItems.totalConDesc, monedaPresupuesto, totalMecImporte, dolarHoy]);

  const vendedorNombre = useMemo(() => {
    if (!vendedorId) return "";
    const deLista = usuarios.find((u) => u.id === vendedorId)?.nombre ?? "";
    if (deLista) return deLista;
    if (vendedorId === user?.id) {
      const meta = user.user_metadata as { full_name?: string } | undefined;
      return meta?.full_name?.trim() || user.email?.split("@")[0] || "";
    }
    return "";
  }, [vendedorId, usuarios, user]);

  const validarAntesGrabar = useCallback((): string | null => {
    return validarPresupuestoCompleto(
      clienteSeleccionadoId,
      origenVentas,
      mecScope,
      {
        mMedicionGlobal,
        mEntregaGlobal,
        mColocacionGlobal,
        totalMecGlobal,
        ordenes,
      },
      articulosBd,
    );
  }, [
    clienteSeleccionadoId,
    origenVentas,
    mecScope,
    mMedicionGlobal,
    mEntregaGlobal,
    mColocacionGlobal,
    totalMecGlobal,
    ordenes,
    articulosBd,
  ]);

  /**
   * Guarda en Supabase (alta o actualización) sin decidir qué pasa después.
   * Devuelve el presupuesto guardado o null si falló (el error ya se mostró).
   */
  const persistir = async (): Promise<{ id: string; numero: string } | null> => {
    if (monedaPresupuesto === "usd" && !(dolarHoy > 0)) {
      setGrabarError("Cargá el dólar del día para pasar el MEC en pesos a dólares.");
      return null;
    }
    if (!isSupabaseConfigured) {
      setGrabarError("Supabase no está configurado; no se puede guardar.");
      return null;
    }
    const payload = buildPresupuestoPayloadV1({
      dolarHoy,
      clienteSeleccionadoId,
      clienteNombre: clienteSeleccionado?.nombre ?? "",
      contacto,
      origenVentas,
      vendedorId: vendedorId || null,
      vendedorNombre,
      comisionPct,
      tel,
      email,
      direccion,
      obsCabecera,
      listaPrecioId,
      monedaPresupuesto,
      ordenes,
      descuentoGlobalPct,
      logistica,
      mMedicionGlobal,
      mEntregaGlobal,
      mColocacionGlobal,
      totalMecGlobal,
      obsServiciosMec,
      lineasResumen,
      cotizacionMixtaActiva,
      monedaFinal,
      totalUsdEquivalente,
      totalArsEquivalente,
      materialM2: totalesItems.totalM2,
      materialTon: totalesItems.totalTon > 0 ? totalesItems.totalTon : null,
      totalPresupuesto,
    });
    const nombreCliente = clienteSeleccionado?.nombre?.trim() || "Sin cliente";
    const vendedorAsignado = vendedorId.trim() || user?.id || null;
    const idActual = presupuestoId ?? idGuardado;

    if (idActual) {
      let { data, error } = await updatePresupuestoRow(idActual, {
        cliente: nombreCliente,
        client_id: clienteSeleccionadoId,
        total: totalPresupuesto,
        moneda: monedaPresupuesto,
        payload,
        created_by: vendedorAsignado,
      });
      if (error?.code === "23503" && vendedorAsignado) {
        ({ data, error } = await updatePresupuestoRow(idActual, {
          cliente: nombreCliente,
          client_id: clienteSeleccionadoId,
          total: totalPresupuesto,
          moneda: monedaPresupuesto,
          payload,
          created_by: null,
        }));
      }
      if (error) {
        toast.error(error.message);
        setGrabarError(error.message);
        return null;
      }
      if (!data) {
        const msg = "Solo se pueden editar presupuestos pendientes.";
        toast.error(msg);
        setGrabarError(msg);
        return null;
      }
      return { id: data.id, numero: data.numero };
    }

    let lastMsg: string | null = null;
    for (let i = 0; i < 15; i++) {
      const numero = generarNumeroPresupuesto();
      let { data, error } = await insertPresupuestoRow({
        numero,
        cliente: nombreCliente,
        client_id: clienteSeleccionadoId,
        total: totalPresupuesto,
        moneda: monedaPresupuesto,
        status: "pendiente",
        payload,
        created_by: vendedorAsignado,
      });
      if (error?.code === "23503") {
        ({ data, error } = await insertPresupuestoRow({
          numero,
          cliente: nombreCliente,
          client_id: clienteSeleccionadoId,
          total: totalPresupuesto,
          moneda: monedaPresupuesto,
          status: "pendiente",
          payload,
          created_by: null,
        }));
      }
      if (!error && data) {
        // Ya está guardado como presupuesto: el borrador automático deja de hacer falta.
        persistidoRef.current = true;
        borrarBorrador(user?.id);
        return { id: data.id, numero: data.numero };
      }
      lastMsg = error?.message ?? "Error desconocido.";
      const code = error && "code" in error ? String((error as { code?: string }).code) : "";
      if (code !== "23505") {
        toast.error(lastMsg);
        setGrabarError(lastMsg);
        return null;
      }
    }
    setGrabarError(lastMsg ?? "No se pudo obtener un número de presupuesto único.");
    toast.error("No se pudo guardar después de varios intentos.");
    return null;
  };

  /** Todo lo obligatorio para confirmar o compartir; abre el paso que falta. */
  const validarCompleto = (): boolean => {
    const faltante = validarCamposObligatorios({
      clienteSeleccionadoId,
      tel,
      email,
      contacto,
      vendedorId,
      ordenes,
    });
    if (faltante) {
      setMarcarFaltantes(true);
      setPasoActivo(faltante.paso);
      toast.error(faltante.mensaje);
      return false;
    }
    const err = validarAntesGrabar();
    if (err) {
      const mecErr = validateMecRequisitos(mecScope, {
        mMedicionGlobal,
        mEntregaGlobal,
        mColocacionGlobal,
        totalMecGlobal,
        ordenes,
      });
      setMarcarFaltantes(true);
      setPasoActivo(err === mecErr ? 4 : 3);
      toast.error(err);
      return false;
    }
    return true;
  };

  /**
   * - borrador: guarda lo que haya (solo pide el cliente) y sigue en el formulario.
   * - confirmar: pide todo, guarda y vuelve a la lista.
   * - compartir: pide todo, guarda, arma el PDF y lo manda por WhatsApp.
   */
  const handleGrabar = async (modo: "borrador" | "confirmar" | "compartir") => {
    if (modo === "borrador") {
      const sinCliente = validateCliente(clienteSeleccionadoId);
      if (sinCliente) {
        setPasoActivo(1);
        toast.error(sinCliente);
        return;
      }
    } else if (!validarCompleto()) {
      return;
    }

    setGuardando(true);
    const guardado = await persistir();
    if (!guardado) {
      setGuardando(false);
      return;
    }

    if (modo === "borrador") {
      setIdGuardado(guardado.id);
      setNumeroGuardado(guardado.numero);
      setGuardando(false);
      toast.success(`Borrador ${guardado.numero} guardado.`);
      return;
    }
    if (modo === "compartir") {
      // El PDF se arma cuando el documento oculto termina de dibujarse.
      setCompartirPendiente(guardado);
      return;
    }
    setGuardando(false);
    toast.success(`Presupuesto ${guardado.numero} confirmado.`);
    if (onPersisted) await Promise.resolve(onPersisted(guardado));
  };

  useEffect(() => {
    const pendiente = compartirPendiente;
    const el = docCompartirRef.current;
    if (!pendiente || !el) return;
    let cancelado = false;
    void (async () => {
      const texto = `Presupuesto ${pendiente.numero}${nombreEmpresa ? ` · ${nombreEmpresa}` : ""}`;
      try {
        const { blob, filename } = await elementoComoPdfBlob(
          el,
          `Presupuesto_${pendiente.numero}_${clienteSeleccionado?.nombre ?? ""}`,
        );
        if (cancelado) return;
        const file = new File([blob], filename, { type: "application/pdf" });
        const nav = navigator as Navigator & {
          share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
        };
        let compartido = false;
        if (puedeCompartirArchivo(file) && typeof nav.share === "function") {
          try {
            await nav.share({ files: [file], title: texto, text: texto });
            compartido = true;
          } catch (e) {
            if (!(e instanceof Error && e.name === "AbortError")) throw e;
          }
        } else {
          // Sin "compartir" del sistema: bajar el PDF y abrir el chat del cliente.
          descargarBlob(blob, filename);
          const wa = urlWhatsapp(tel);
          if (wa) {
            window.open(`${wa}?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
          }
          compartido = true;
        }
        if (compartido) {
          await registrarEventoPrecio({
            presupuestoId: pendiente.id,
            tipo: "enviado_pdf",
            monto: totalPresupuesto,
            moneda: monedaPresupuesto,
          });
          toast.success(`Presupuesto ${pendiente.numero} guardado y listo para mandar.`);
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo armar el PDF.");
      } finally {
        if (!cancelado) {
          setCompartirPendiente(null);
          setGuardando(false);
          if (onPersisted) await Promise.resolve(onPersisted(pendiente));
        }
      }
    })();
    return () => {
      cancelado = true;
    };
    // Solo cuando aparece un pedido de compartir nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compartirPendiente]);


  const origenLabelDisplay = useMemo(
    () =>
      ORIGEN_VENTA_OPCIONES.find((o) => o.value === origenVentas)?.label ??
      (origenVentas.trim() ? origenVentas : "—"),
    [origenVentas],
  );

  const listaPrecioLabel = listaPrecioActual?.label ?? "—";

  const direccionesObra = useMemo(() => {
    const dirs = (compartenUbicacion ? ordenes.slice(0, 1) : ordenes)
      .map((o) => o.direccionObra.trim())
      .filter(Boolean);
    return dirs;
  }, [ordenes, compartenUbicacion]);

  const pasosCompletos = useMemo(
    () => ({
      1: Boolean(
        clienteSeleccionadoId && tel.trim() && email.trim() && contacto.trim() && vendedorId,
      ),
      2:
        ordenes.length > 0 &&
        (ordenes.length > 1 ? ordenes : ordenes.slice(0, 1)).every((o) =>
          Boolean(o.direccionObra.trim()),
        ),
      3: ordenes.some(
        (o) =>
          Boolean(o.materialId || o.materialLibre?.trim()) &&
          o.items.some((l) => Boolean(l.articuloId)),
      ),
      4: mMedicionGlobal || mEntregaGlobal || mColocacionGlobal,
    }),
    [
      clienteSeleccionadoId,
      tel,
      email,
      contacto,
      vendedorId,
      ordenes,
      mMedicionGlobal,
      mEntregaGlobal,
      mColocacionGlobal,
    ],
  );

  useEffect(() => {
    if (!abrirPrimerPendienteRef.current) return;
    abrirPrimerPendienteRef.current = false;
    const pendiente = ([1, 2, 3] as const).find((n) => !pasosCompletos[n]);
    setPasoActivo(pendiente ?? null);
  }, [pasosCompletos]);

  const estadoPaso = (n: 1 | 2 | 3 | 4): EstadoPaso =>
    pasoActivo === n ? "activo" : pasosCompletos[n] ? "hecho" : "pendiente";

  const resumenPasos = {
    1: clienteSeleccionado?.nombre ?? "",
    2: direccionesObra.join(" · "),
    3: pasosCompletos[3] ? resumenArticulos(ordenes) : "",
    4: [
      mMedicionGlobal ? "Medición" : "",
      mEntregaGlobal ? "Envío" : "",
      mColocacionGlobal ? "Colocación" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
  // Guarda el progreso de un presupuesto nuevo (en esta compu y en el servidor).
  useEffect(() => {
    if (editando || !borradorResuelto || persistidoRef.current) return;
    const t = window.setTimeout(() => {
      if (persistidoRef.current) return;
      const datos: BorradorPresupuesto["datos"] = {
        clienteSeleccionadoId,
        contacto,
        origenVentas,
        vendedorId,
        comisionPct,
        tel,
        email,
        direccion,
        obsCabecera,
        listaPrecioId,
        cotizacionMixtaActiva,
        monedaFinal,
        ordenes,
        descuentoGlobalPct,
        logistica,
        mMedicionGlobal,
        mEntregaGlobal,
        mColocacionGlobal,
        totalMecGlobal,
        obsServiciosMec,
        lineasResumen,
      };
      if (!borradorTieneContenido(datos)) {
        borrarBorrador(user?.id);
        return;
      }
      const articulos = ordenes
        .map(
          (o) =>
            materials.find((m) => m.id === o.materialId)?.name ??
            (o.materialLibre?.trim() || o.chapaSugeridaLabel || ""),
        )
        .filter(Boolean);
      guardarBorrador(user?.id, {
        version: 1,
        guardadoEn: Date.now(),
        resumen: { cliente: clienteSeleccionado?.nombre ?? "", articulos },
        datos,
      });
    }, 500);
    return () => window.clearTimeout(t);
  }, [
    editando,
    borradorResuelto,
    user?.id,
    clienteSeleccionadoId,
    clienteSeleccionado?.nombre,
    contacto,
    origenVentas,
    vendedorId,
    comisionPct,
    tel,
    email,
    direccion,
    obsCabecera,
    listaPrecioId,
    cotizacionMixtaActiva,
    monedaFinal,
    ordenes,
    descuentoGlobalPct,
    logistica,
    mMedicionGlobal,
    mEntregaGlobal,
    mColocacionGlobal,
    totalMecGlobal,
    obsServiciosMec,
    lineasResumen,
    materials,
  ]);

  const mecExcluidoTodasOts = todasOtsExcluyenMec(ordenes);

  const faltantes = marcarFaltantes
    ? camposFaltantes({
        clienteSeleccionadoId,
        tel,
        email,
        contacto,
        vendedorId,
        ordenes,
        mecActivo:
          !mecExcluidoTodasOts && (mMedicionGlobal || mEntregaGlobal || mColocacionGlobal),
        totalMecGlobal,
      })
    : null;
  const pasoConFaltantes = {
    1: Boolean(
      faltantes &&
        (faltantes.cliente ||
          faltantes.tel ||
          faltantes.email ||
          faltantes.contacto ||
          faltantes.vendedor),
    ),
    2: Boolean(faltantes && faltantes.direccion.size > 0),
    3: Boolean(faltantes && (faltantes.tituloOt.size > 0 || faltantes.material.size > 0)),
    4: Boolean(faltantes?.mecImporte),
  };

  const renderLineaCells = (
    ot: OrdenTrabajoWizard,
    line: LineaItemOT,
    index: number,
  ) => {
    const artBd = line.articuloId ? articulosBd.find((a) => a.id === line.articuloId) : undefined;
    const art = artBd ? articuloConPrecioToMock(artBd) : undefined;
    const hasArt = Boolean(art);

    let m2Linea = 0;
    let subL = 0;
    if (art) {
      const calc = buildLineaCalcInput(art, line);
      const r = computeLineaPresupuesto(art, calc);
      m2Linea = r.m2Linea;
      subL = r.subtotal;
    }

    const manualM2 = Boolean(
      hasArt && art && art.unidad === "M2" && line.modoIngreso === "manual",
    );
    const dim = hasArt && art ? dimensionesHabilitadas(art) : false;
    const isM2Dimensiones = Boolean(
      hasArt && art && art.unidad === "M2" && dim && !manualM2,
    );
    const showLargoField = isM2Dimensiones;
    const showAnchoM = isM2Dimensiones;
    const showDesperdicio = Boolean(
      hasArt &&
        art &&
        !manualM2 &&
        ((art.unidad === "M2" && dim) || art.unidad === "ML"),
    );
    /** En m² por dimensiones: m² calculado; si no: input de cantidad. */
    const showM2Calculado = isM2Dimensiones;
    const showCantidadEnM2Cant = Boolean(hasArt && !isM2Dimensiones);
    /** En m² por dimensiones: piezas; si no: label de unidad. */
    const showUnidPiezas = isM2Dimensiones;

    const inputClass = cn(
      "h-8 text-xs tabular-nums px-2",
      "border-border bg-background shadow-sm",
      "focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/15",
    );
    const inputDisabledClass = cn(
      inputClass,
      "disabled:cursor-not-allowed disabled:bg-muted/40 disabled:border-border/60 disabled:text-muted-foreground/70 disabled:shadow-none",
    );

    return (
      <TableRow
        key={line.key}
        className="border-b border-border/70 odd:bg-background even:bg-muted/25 hover:bg-muted/40"
      >
        <TableCell className="px-2.5 py-2 align-middle text-xs tabular-nums text-muted-foreground whitespace-nowrap first:pl-3">
          {index + 1}
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle w-72 min-w-72">
          <PickArticulo
            compact
            value={line.articuloId}
            onChange={(id) => onArticuloChange(ot.key, line.key, id)}
            articulos={articulosBd}
          />
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle min-w-[4rem]">
          <Input
            className={inputDisabledClass}
            inputMode="decimal"
            placeholder="m"
            value={line.altoM}
            onChange={(e) =>
              patchItem(ot.key, line.key, { altoM: e.target.value })
            }
            disabled={!showLargoField}
          />
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle min-w-[4rem]">
          <Input
            className={inputDisabledClass}
            inputMode="decimal"
            placeholder="m"
            value={line.anchoM}
            onChange={(e) =>
              patchItem(ot.key, line.key, { anchoM: e.target.value })
            }
            disabled={!showAnchoM}
          />
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle min-w-[5.5rem]">
          {showM2Calculado ? (
            <span className="block text-xs font-medium tabular-nums text-muted-foreground">
              {formatMetraje(m2Linea)}
            </span>
          ) : showCantidadEnM2Cant ? (
            <Input
              className={inputClass}
              inputMode="decimal"
              value={line.cantidad}
              onChange={(e) =>
                patchItem(ot.key, line.key, { cantidad: e.target.value })
              }
            />
          ) : (
            <span className="block text-xs font-medium tabular-nums text-muted-foreground">
              {formatMetraje(0)}
            </span>
          )}
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle min-w-[3.5rem]">
          {showUnidPiezas || !hasArt ? (
            <Input
              className={inputClass}
              inputMode="decimal"
              value={line.cantidad}
              onChange={(e) =>
                patchItem(ot.key, line.key, { cantidad: e.target.value })
              }
            />
          ) : art ? (
            <span className="text-xs font-semibold whitespace-nowrap">
              {labelUnidad(art.unidad)}
            </span>
          ) : (
            <span className="text-muted-foreground/30 select-none">–</span>
          )}
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle w-[3.25rem]">
          <Input
            className={inputDisabledClass}
            inputMode="decimal"
            placeholder="%"
            value={line.desperdicioPct}
            onChange={(e) =>
              patchItem(ot.key, line.key, { desperdicioPct: e.target.value })
            }
            disabled={!showDesperdicio}
          />
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle w-[7rem] min-w-[7rem]">
          <Input
            className={cn(
              inputClass,
              !line.precioUnitario.trim() && "placeholder:text-muted-foreground/40",
              hasArt &&
                parseDecimalInput(line.precioUnitario) <= 0 &&
                "border-destructive/60",
            )}
            inputMode="decimal"
            placeholder="—"
            value={line.precioUnitario}
            onChange={(e) =>
              patchItem(ot.key, line.key, { precioUnitario: e.target.value, sinCargo: undefined })
            }
          />
        </TableCell>
        <TableCell className="px-2.5 py-2 align-middle text-right">
          <span
            className={cn(
              "text-xs font-semibold tabular-nums leading-none",
              !hasArt && "text-muted-foreground/35",
            )}
          >
            {hasArt
              ? `$${subL.toLocaleString("es-AR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`
              : "$0.00"}
          </span>
        </TableCell>
        <TableCell className="w-12 px-1.5 py-2 align-middle text-center last:pr-3">
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label="Quitar ítem"
              onClick={() => removeItem(ot.key, line.key)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </TableCell>
      </TableRow>
    );
  };

  if (editCargando) {
    return (
      <div className="px-4 py-16 text-center text-sm text-muted-foreground sm:px-6">
        Cargando presupuesto para editar…
      </div>
    );
  }

  if (editLoadError) {
    return (
      <div className="mx-auto max-w-lg space-y-3 px-3 py-16 text-center sm:px-4">
        <p className="text-sm text-destructive">{editLoadError}</p>
      </div>
    );
  }

  const tarjetaResumen = (
    <TarjetaResumen
      monedaPresupuesto={monedaPresupuesto}
      dolarHoy={dolarHoy}
      subtotalItems={totalesItems.subtotal}
      descuentoGlobalPct={descuentoGlobalPct}
      setDescuentoGlobalPct={setDescuentoGlobalPct}
      netoItems={totalesItems.totalConDesc}
      totalMecImporte={totalMecImporte}
      mMedicionGlobal={mMedicionGlobal}
      mEntregaGlobal={mEntregaGlobal}
      mColocacionGlobal={mColocacionGlobal}
      mecExcluidoTodasOts={mecExcluidoTodasOts}
      totalPresupuesto={totalPresupuesto}
      totalArsEquivalente={totalArsEquivalente}
    />
  );

  return (
    <div className="w-full max-w-none pb-44">
      <div className="flex w-full flex-col gap-6 pb-8">
        <header>
          <h1 className="text-xl font-bold tracking-tight text-foreground" data-guia="modulo-titulo">
            {editando && editNumero
              ? `Editando ${editNumero}`
              : numeroGuardado
                ? `Borrador ${numeroGuardado}`
                : "Nuevo presupuesto"}
          </h1>
        </header>

        <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
          <div className="order-3 space-y-3 md:order-none md:col-start-1 md:row-start-1">
            <OrigenYComision
              origenVentas={origenVentas}
              setOrigenVentas={setOrigenVentas}
              comisionPct={comisionPct}
              setComisionPct={setComisionPct}
            />
            <PasoWizard
              numero={1}
              titulo="Cliente"
              resumen={resumenPasos[1]}
              estado={estadoPaso(1)}
              conFaltantes={pasoConFaltantes[1]}
              onAbrir={() => setPasoActivo(1)}
              onSiguiente={() => setPasoActivo(2)}
            >
              <CamposCliente
                clientesLocales={clientesLocales}
                clientesCargando={clientesCargando}
                clienteSeleccionadoId={clienteSeleccionadoId}
                aplicarCliente={aplicarCliente}
                limpiarCliente={limpiarCliente}
                abrirNuevoCliente={abrirNuevoCliente}
                vendedorId={vendedorId}
                setVendedorId={setVendedorId}
                usuarios={usuarios}
                usuariosCargando={usuariosCargando}
                usuarioActualId={user?.id ?? null}
                contacto={contacto}
                setContacto={setContacto}
                tel={tel}
                setTel={setTel}
                email={email}
                setEmail={setEmail}
                faltantes={faltantes}
              />
            </PasoWizard>
            <PasoWizard
              numero={2}
              titulo="Dirección de obra"
              resumen={resumenPasos[2]}
              estado={estadoPaso(2)}
              conFaltantes={pasoConFaltantes[2]}
              onAbrir={() => setPasoActivo(2)}
              onSiguiente={() => setPasoActivo(3)}
            >
              <CamposObra
                ordenes={ordenes}
                patchUbicacion={patchUbicacionCompartida}
                patchOrden={patchOrden}
                mostrarUbicacionCompartida={compartenUbicacion}
                direccionesFaltantes={faltantes?.direccion}
              />
            </PasoWizard>
            <PasoWizard
              numero={3}
              titulo="Artículos"
              resumen={resumenPasos[3]}
              estado={estadoPaso(3)}
              conFaltantes={pasoConFaltantes[3]}
              onAbrir={() => setPasoActivo(3)}
              onSiguiente={() => setPasoActivo(4)}
              cuerpoAncho
            >
              <StepOrdenes
                catalogoCargando={catalogoCargando}
                ordenes={ordenes}
                materials={materials}
                planchas={planchas}
                materialesCargando={materialesCargando || !planchasListas}
                monedaMaterial={monedaPresupuesto}
                patchOrden={patchOrden}
                addOrdenTrabajo={addOrdenTrabajo}
                removeOrdenTrabajo={removeOrdenTrabajo}
                addItem={addItem}
                renderLineaCells={renderLineaCells}
                ocultarUbicacion
                planCorteLoading={planCorteLoading}
                sobrantes={sobrantes}
                onUsarSobrante={(otKey) => {
                  const s = sobrantes[otKey];
                  if (!s) return;
                  patchOrden(otKey, {
                    chapaSugeridaId: s.chapaId,
                    chapaSugeridaBulto: s.bulto,
                    chapaSugeridaLabel: `${s.materialLabel} · ${s.largoCm}×${s.anchoCm} cm`,
                  });
                }}
                sinMarco
                titulosFaltantes={faltantes?.tituloOt}
                materialesFaltantes={faltantes?.material}
              />
            </PasoWizard>
            <PasoWizard
              numero={4}
              titulo="Servicios"
              resumen={resumenPasos[4]}
              estado={estadoPaso(4)}
              conFaltantes={pasoConFaltantes[4]}
              onAbrir={() => setPasoActivo(4)}
            >
              <CamposServicios
                mMedicionGlobal={mMedicionGlobal}
                setMMedicionGlobal={setMMedicionGlobal}
                mEntregaGlobal={mEntregaGlobal}
                setMEntregaGlobal={setMEntregaGlobal}
                mColocacionGlobal={mColocacionGlobal}
                setMColocacionGlobal={setMColocacionGlobal}
                totalMecGlobal={totalMecGlobal}
                setTotalMecGlobal={setTotalMecGlobal}
                obsServiciosMec={obsServiciosMec}
                setObsServiciosMec={setObsServiciosMec}
                mecExcluidoTodasOts={mecExcluidoTodasOts}
                importeFaltante={faltantes?.mecImporte}
                logistica={logistica}
                setLogistica={setLogistica}
              />
            </PasoWizard>
            <ObservacionesGenerales obsCabecera={obsCabecera} setObsCabecera={setObsCabecera} />
          </div>
          <div
            className="order-2 md:order-none md:col-start-2 md:row-start-1 md:sticky md:top-4"
            data-guia="presupuesto-total"
          >
            {tarjetaResumen}
          </div>
        </div>
      </div>


      <Dialog open={!!borradorPendiente}>
        <DialogContent
          className="sm:max-w-md"
          showCloseButton={false}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          {borradorPendiente ? (
            <>
              <DialogHeader>
                <DialogTitle>Estabas haciendo un presupuesto</DialogTitle>
                <DialogDescription>
                  Lo dejaste {cuandoSeGuardo(borradorPendiente.guardadoEn)}. ¿Seguís con ese o
                  empezás uno nuevo?
                </DialogDescription>
              </DialogHeader>
              <dl className="divide-y divide-border border-y border-border text-sm">
                <div className="grid grid-cols-[6rem_1fr] gap-3 py-2.5">
                  <dt className="text-muted-foreground">Cliente</dt>
                  <dd>{borradorPendiente.resumen.cliente || "Todavía sin cliente"}</dd>
                </div>
                <div className="grid grid-cols-[6rem_1fr] gap-3 py-2.5">
                  <dt className="text-muted-foreground">Artículos</dt>
                  <dd>
                    {borradorPendiente.resumen.articulos.length > 0
                      ? borradorPendiente.resumen.articulos.join(", ")
                      : "Todavía sin artículos"}
                  </dd>
                </div>
              </dl>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="accent"
                    onClick={() => retomarBorrador(borradorPendiente)}
                  >
                    Seguir con este
                  </Button>
                  <Button type="button" variant="outline" onClick={descartarBorrador}>
                    Empezar uno nuevo
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Si empezás uno nuevo, este se descarta.
                </p>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <ClienteFormDialog
        open={dialogClienteAbierto}
        onOpenChange={setDialogClienteAbierto}
        prefillNombre={prefillNombreCliente}
        onSaved={onClienteGuardadoDesdeWizard}
      />

      <Dialog
        open={!!grabarError}
        onOpenChange={(o) => !o && setGrabarError(null)}
      >
        <DialogContent className="sm:max-w-md" showCloseButton>
          <DialogHeader>
            <DialogTitle>No se puede guardar</DialogTitle>
            <DialogDescription>{grabarError}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => setGrabarError(null)}>
              Entendido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {compartirPendiente ? (
        // Documento fuera de pantalla: de acá sale el PDF que se comparte.
        <div aria-hidden className="pointer-events-none fixed left-[-10000px] top-0 w-[794px]">
          <div ref={docCompartirRef}>
            <PresupuestoDocumento
              numero={compartirPendiente.numero}
              clienteNombre={clienteSeleccionado?.nombre ?? ""}
              contacto={contacto}
              tel={tel}
              email={email}
              direccion={direccion}
              observacion={obsCabecera}
              origenLabel={origenLabelDisplay}
              vendedorLabel={vendedorNombre}
              comisionPct={comisionPct}
              listaPrecioLabel={listaPrecioLabel}
              moneda={monedaPresupuesto}
              dolarHoy={dolarHoy}
              ordenes={ordenes}
              articulos={articulosBd}
              materials={materials}
              descuentoPct={totalesItems.descuentoPct}
              mMedicion={mMedicionGlobal}
              mEntrega={mEntregaGlobal}
              mColocacion={mColocacionGlobal}
              totalMec={totalMecImporte}
              obsMec={obsServiciosMec}
            />
          </div>
        </div>
      ) : null}

      <div
        className={cn(
          "fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/80 sm:left-16",
        )}
      >
        <div className="flex w-full flex-col gap-2 px-4 py-3 sm:px-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="text-sm min-w-0 flex-1 tabular-nums text-muted-foreground">
            Total{" "}
            <strong className="text-foreground">
              {formatMontoFooter(totalPresupuesto, monedaPresupuesto)}
            </strong>
          </div>
          <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2" data-guia="presupuesto-acciones">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1"
              disabled={guardando}
              onClick={() => void handleGrabar("borrador")}
            >
              <Save className="h-4 w-4" />
              Guardar borrador
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="gap-1"
              disabled={guardando}
              onClick={() => void handleGrabar("compartir")}
            >
              <Share2 className="h-4 w-4" />
              Compartir con el cliente
            </Button>
            <Button
              type="button"
              size="sm"
              variant="accent"
              className="gap-1"
              disabled={guardando}
              onClick={() => void handleGrabar("confirmar")}
            >
              <Check className="h-4 w-4" />
              Confirmar presupuesto
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
