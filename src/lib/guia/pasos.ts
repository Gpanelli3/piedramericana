import type { WorkspaceTab } from "@/types/workspace";

/**
 * Textos de la guía de uso. Todo lo que dice el recorrido está acá:
 * para corregir una frase no hace falta tocar otra cosa.
 */

export type PasoGuia = {
  /** Selector del elemento a marcar. Sin selector, la burbuja aparece centrada. */
  elemento?: string;
  titulo: string;
  texto: string;
  lado?: "top" | "right" | "bottom" | "left";
  /** Puede no estar en pantalla (p. ej. una tabla vacía): no impide que la guía arranque sola. */
  opcional?: boolean;
};

/** Claves que se guardan en `usuarios.guias_vistas`. */
export const GUIA_BIENVENIDA = "bienvenida";
export const GUIA_GENERAL = "general";
export const guiaModuloClave = (tab: WorkspaceTab) => `modulo:${tab}`;

/** Una frase por módulo del menú lateral, en el orden en que aparecen. */
export const DESCRIPCION_MODULOS: Partial<Record<WorkspaceTab, { titulo: string; texto: string }>> = {
  dashboard: {
    titulo: "Dashboard",
    texto: "El resumen del día: trabajos en curso, próximas entregas y lo que necesita tu atención.",
  },
  planificacion: {
    titulo: "Planificación",
    texto: "La agenda: entregas, mediciones y tareas, por día, por equipo o por mes.",
  },
  ventas: {
    titulo: "Presupuestos",
    texto: "Todas las cotizaciones. Cuando el cliente acepta, desde acá se aprueban y pasan a ser una venta.",
  },
  clientes: {
    titulo: "Clientes",
    texto: "Los datos de cada cliente, sus presupuestos, sus ventas y su cuenta corriente.",
  },
  administracion: {
    titulo: "Ventas",
    texto: "Lo que ya está aprobado: cuánto se cobró y cuánto falta cobrar de cada venta.",
  },
  medicion: {
    titulo: "Medición",
    texto: "Los presupuestos aprobados con seña llegan solos para medir en obra. Con las medidas confirmadas, pasan a producción.",
  },
  produccion: {
    titulo: "Órdenes de Trabajo",
    texto: "Cada trabajo en el taller, paso a paso: corte, producción, logística y entrega.",
  },
  conciliacion: {
    titulo: "Conciliación",
    texto: "Junta los trabajos que llevan la misma piedra para cortarlos en la misma plancha y desperdiciar menos.",
  },
  cantera: {
    titulo: "Cantera",
    texto: "Los kilos de material que entran de cantera y lo que se procesa.",
  },
  stock: {
    titulo: "Stock",
    texto: "Todo el material del taller: placas, productos y bachas, con sus listas de precio.",
  },
  proveedores: {
    titulo: "Proveedores",
    texto: "Los datos de cada proveedor, sus remitos y lo que se le pagó.",
  },
  comercio_exterior: {
    titulo: "Comercio exterior",
    texto: "El seguimiento de importaciones (del pedido al depósito, con sus costos y papeles) y de exportaciones (hasta cobrarlas).",
  },
  finanzas: {
    titulo: "Finanzas",
    texto: "La plata de la empresa: qué entró, qué salió y cuánto hay en cada caja.",
  },
  equipo: {
    titulo: "Equipo",
    texto: "Tu gente: la ficha de cada empleado, sueldos, adelantos, incentivos y vacaciones.",
  },
  reportes: {
    titulo: "Reportes",
    texto: "Números del negocio para ver cómo viene el mes y comparar.",
  },
  configuracion: {
    titulo: "Configuración",
    texto: "Quién ve qué (usuarios y permisos), los datos de la empresa que salen en los documentos y el dólar del día.",
  },
};

export function pasosRecorridoGeneral(nombre: string): PasoGuia[] {
  const modulos: PasoGuia[] = Object.entries(DESCRIPCION_MODULOS).map(([id, d]) => ({
    elemento: `[data-guia="nav-${id}"]`,
    titulo: d!.titulo,
    texto: d!.texto,
    lado: "right",
  }));
  return [
    {
      titulo: `¡Arrancamos, ${nombre}!`,
      texto: "Te vamos a mostrar dónde está cada cosa. Podés avanzar con las flechas del teclado y salir cuando quieras.",
    },
    {
      titulo: "Cómo avanza un trabajo",
      texto:
        "Armás el presupuesto y, cuando el cliente acepta, lo aprobás con la seña. De ahí pasa solo a Medición. Con las medidas confirmadas pasa a Órdenes de Trabajo, donde se corta, se produce, se instala y se entrega.",
    },
    {
      elemento: '[data-guia="nuevo-presupuesto"]',
      titulo: "Nuevo presupuesto",
      texto: "Desde cualquier pantalla, este botón arranca una cotización nueva.",
      lado: "right",
    },
    {
      elemento: '[data-guia="nav"]',
      titulo: "El menú",
      texto: "Acá están todas las pantallas que podés usar. Pasá el mouse por encima y se abre con los nombres.",
      lado: "right",
    },
    ...modulos,
    {
      elemento: '[data-guia="usuario"]',
      titulo: "Tu usuario",
      texto: "Con qué cuenta entraste y qué rol tenés.",
      lado: "right",
    },
    {
      elemento: '[data-guia="ayuda"]',
      titulo: "Volver a ver la guía",
      texto: "Si te olvidás de algo, desde acá repetís este recorrido o la guía de la pantalla en la que estás.",
      lado: "right",
    },
    {
      titulo: "¡Listo!",
      texto: "La primera vez que entres a cada pantalla te mostramos cómo se usa, en pocos pasos.",
    },
  ];
}

const titulo = (t: string, texto: string): PasoGuia => ({
  elemento: '[data-guia="modulo-titulo"]',
  titulo: t,
  texto,
  lado: "bottom",
});

/** Mini-guías: aparecen la primera vez que se entra a cada módulo. */
export const GUIAS_MODULO: Partial<Record<WorkspaceTab, PasoGuia[]>> = {
  dashboard: [
    {
      elemento: '[data-guia="dashboard-saludo"]',
      titulo: "Tu resumen",
      texto:
        "Lo primero que ves al entrar: cómo viene el día.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="dashboard-accesos"]',
      titulo: "Accesos rápidos",
      texto:
        "Lo que más se usa, a un click: nuevo presupuesto, dormidos (los que el cliente todavía no confirmó), cobros y stock.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="dashboard-operacion"]',
      titulo: "Operación",
      texto:
        "Los números que importan hoy. Si hay ventas sin seña, se marcan acá. Tocá una tarjeta para ver ese listado.",
      lado: "top",
    },
    {
      elemento: '[data-guia="dashboard-entregas"]',
      titulo: "Próximas entregas",
      texto:
        "Lo que hay que entregar en los próximos 7 días y en qué etapa está cada trabajo.",
      lado: "top",
      opcional: true,
    },
  ],
  planificacion: [
    titulo(
      "Planificación",
      "La agenda del taller. Las mediciones y las entregas aparecen solas cuando se aprueba un presupuesto con la seña.",
    ),
    {
      elemento: '[aria-label="Qué mostrar"]',
      titulo: "Qué ver",
      texto:
        "Mirá todo junto, o solo las entregas, las mediciones o las tareas.",
      lado: "bottom",
    },
    {
      elemento: '[aria-label="Vista"]',
      titulo: "Equipos, Días o Mes",
      texto:
        "Por persona, para repartir el trabajo; por días, con horarios; o el mes completo.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="planificacion-cola"]',
      titulo: "Por agendar",
      texto:
        "Lo que todavía no tiene fecha. Arrastralo a un día para agendarlo. Si algo se posterga, arrastralo de vuelta acá. Lo que quedó sin hacer en días pasados aparece arriba, en Atrasados: marcalo como hecho o pasalo a otro día.",
      lado: "right",
      opcional: true,
    },
    {
      elemento: '[data-guia="planificacion-colores"]',
      titulo: "Colores",
      texto:
        "El color dice cómo se entrega: retira en fábrica, con logística o con colocación.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nueva tarea",
      texto:
        "Para agendar cualquier otra cosa que no sea una entrega o una medición.",
      lado: "bottom",
    },
    {
      titulo: "Una sola fecha de entrega",
      texto:
        "Es la misma en toda la app. Si la cambiás acá, cambia también en la Orden de Trabajo y en Conciliación. Y al revés.",
    },
  ],
  ventas: [
    titulo(
      "Presupuestos",
      "Todas tus cotizaciones. En el menú de la izquierda las separás en Todos, Aprobados y Dormidos: los que llevan 7 días sin confirmar.",
    ),
    {
      elemento: '[data-guia="nuevo-presupuesto"]',
      titulo: "Nuevo presupuesto",
      texto:
        "Arrancá una cotización desde este botón. Te va llevando paso a paso.",
      lado: "right",
      opcional: true,
    },
    {
      elemento: '[data-guia="buscar"]',
      titulo: "Buscar y filtrar",
      texto:
        "Buscá por número, cliente o teléfono. Al lado podés filtrar y ordenar la lista.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Cada presupuesto",
      texto:
        "Tocá uno para ver el resumen. Ahí tenés el PDF y los botones para editarlo, aprobarlo o rechazarlo.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Cuando el cliente acepta",
      texto:
        "Abrí el presupuesto y tocá Aprobar presupuesto. Cargás la seña y el trabajo sigue solo en Medición.",
      lado: "top",
      opcional: true,
    },
  ],
  clientes: [
    titulo(
      "Clientes",
      "Toda tu cartera de clientes en un solo lugar.",
    ),
    {
      elemento: '[data-guia="buscar"]',
      titulo: "Buscar",
      texto:
        "Por nombre, contacto o teléfono. Al lado podés filtrar y ordenar.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nuevo cliente",
      texto:
        "Cargás sus datos una sola vez y después lo elegís al presupuestar.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "La ficha del cliente",
      texto:
        "Tocá un cliente para ver sus datos, su cuenta corriente, sus presupuestos y sus ventas.",
      lado: "top",
      opcional: true,
    },
  ],
  administracion: [
    titulo(
      "Ventas",
      "Los presupuestos aprobados, con lo cobrado y lo que falta cobrar de cada uno.",
    ),
    {
      elemento: '[data-guia="lista"]',
      titulo: "Registrar un cobro",
      texto:
        "Tocá una venta para ver sus pagos y cargar uno nuevo. El saldo se actualiza solo y la plata aparece en Finanzas.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="buscar"]',
      titulo: "Buscar",
      texto:
        "Por obra, cliente o etapa. Al lado podés filtrar y ordenar.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="exportar"]',
      titulo: "Exportar",
      texto:
        "Bajá el listado en Excel o PDF, o imprimilo.",
      lado: "bottom",
    },
  ],
  medicion: [
    titulo(
      "Medición",
      "Acá llegan solos los trabajos para medir en obra. No hace falta cargarlos: vienen de Presupuestos.",
    ),
    {
      elemento: '[data-guia="medicion-para-medir"]',
      titulo: "Para medir",
      texto:
        "Cuando un presupuesto se aprueba y el cliente deja la seña, la obra aparece acá, agrupada por semana. Tocala para ver los datos de la obra y cargar las medidas reales.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="medicion-conformidad"]',
      titulo: "Esperando conformidad",
      texto:
        "Si al medir cambia el importe, la obra queda acá esperando al vendedor: él lo confirma con el cliente desde Presupuestos y, cuando acepta, pasa a producción.",
      lado: "bottom",
      opcional: true,
    },
    {
      elemento: '[data-guia="medicion-confirmadas"]',
      titulo: "Confirmadas",
      texto:
        "Con las medidas confirmadas (y el precio aceptado, si cambió), el trabajo pasa solo a Órdenes de Trabajo para cortar. Acá queda el historial.",
      lado: "top",
    },
  ],
  produccion: [
    titulo(
      "Órdenes de Trabajo",
      "Todos los trabajos del taller, desde el corte hasta la entrega. Llegan solos cuando se confirman las medidas.",
    ),
    {
      elemento: '[data-guia="produccion-etapas"]',
      titulo: "Etapas",
      texto:
        "Cuántos trabajos hay en cada etapa. Tocá una para ver solo esos. En Venta Retenida están los que quedaron frenados.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Abrir un trabajo",
      texto:
        "Tocá una fila y se despliegan los trabajos de esa venta. Tocá uno para ver su orden completa.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Adentro de la orden",
      texto:
        "Están las medidas y la plancha asignada, con el dibujo del corte, en Materiales y stock. Arriba descargás el Rótulo y el Plano para el taller.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Pasar de etapa",
      texto:
        "Cuando el taller termina, abrí la orden y tocá el botón amarillo de abajo: Pasar a… y, al final, Marcar entregada.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Cambiar la fecha de entrega",
      texto:
        "Se cambia con el lápiz, en el Resumen de la orden. La fecha nueva se ve también en Planificación y en Conciliación.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Si algo lo frena",
      texto:
        "En Estado y notas podés bloquear o pausar el trabajo, anotar el motivo y avisar si se rompió una pieza.",
      lado: "top",
      opcional: true,
    },
  ],
  conciliacion: [
    titulo(
      "Conciliación",
      "Junta los trabajos que llevan la misma piedra para cortarlos en la misma plancha. Es una ayuda: si no la usás, los trabajos avanzan igual desde Órdenes de Trabajo.",
    ),
    {
      elemento: '[data-guia="conciliacion-semana"]',
      titulo: "La semana",
      texto:
        "Con las flechas cambiás de semana. Cada trabajo aparece en la semana en que le toca al taller: 3 días antes de la entrega.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="conciliacion-pestanas"]',
      titulo: "Pendientes y Cortados",
      texto: "En Pendientes está lo que falta cortar. En Cortados, todo lo que se cortó esa semana.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="conciliacion-piedra"]',
      titulo: "Cada piedra",
      texto:
        "Los trabajos que usan esa piedra y el dibujo de cómo entran en la plancha. Cada color es un trabajo distinto.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="conciliacion-aprobar"]',
      titulo: "Aprobar y reservar",
      texto:
        "Aparece cuando conviene juntarlos. Al aprobar, la plancha queda reservada para esos trabajos. Si prefieren no juntarlos, tocá Cortar por separado y cada uno sigue con su plancha.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="conciliacion-hoja"]',
      titulo: "Hoja de corte",
      texto:
        "El dibujo con las medidas, listo para imprimir y llevar al taller. Cuando el corte está hecho, pasa a Cortados.",
      lado: "top",
      opcional: true,
    },
  ],
  cantera: [
    titulo("Cantera", "Los kilos de material que entran de cantera y lo que se procesa."),
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nuevo ingreso",
      texto: "Registrá cada lote que llega, con su material y sus kilos.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="cantera-procesar"]',
      titulo: "Procesar",
      texto: "Cargá cuántos kilos usaste y qué productos salieron: adoquines, lajas, granzas… Los kilos se descuentan del lote y los productos se suman a Stock.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="cantera-kpis"]',
      titulo: "Totales",
      texto: "Cuánto entró, cuánto se procesó y cuánto queda.",
      lado: "bottom",
    },
  ],
  stock: [
    titulo("Stock", "Todo el material del taller, ordenado en secciones."),
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Ingreso por remito",
      texto: "Cuando llegan placas, cargás el remito del proveedor con el precio y se suman al stock. Si el material es nuevo, lo creás ahí mismo con el +.",
      lado: "bottom",
      opcional: true,
    },
    {
      elemento: '[data-guia="stock-exportar"]',
      titulo: "Exportar",
      texto: "Bajá el stock de placas en una planilla (CSV) para abrir en Excel.",
      lado: "bottom",
      opcional: true,
    },
    {
      elemento: '[data-guia="stock-mas"]',
      titulo: "Más opciones",
      texto: "Los remitos ya cargados, los nombres de los materiales y la carga de recortes: los pedazos que sirven para otro trabajo.",
      lado: "bottom",
      opcional: true,
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-placas"]',
      titulo: "Placas",
      texto: "Cada material con sus placas enteras, sus retazos, los m² disponibles y reservados, y el precio de venta. Tocá uno para ver placa por placa.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-productos"]',
      titulo: "Productos",
      texto: "Lo que se maneja por unidades o metros: adoquines, lajas, granzas y demás productos. Tocá uno para ver cuánto hay disponible.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-bloqueados"]',
      titulo: "Pedazos bloqueados",
      texto: "Lo que se rompió o salió fallado. Desde acá recortás la parte que sirve, o le das de baja y ponés otra en su lugar.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-bachas"]',
      titulo: "Bachas",
      texto: "Las bachas nuestras, que se pueden vender, y las que trae cada cliente para su obra. Las del cliente no se venden.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-listas"]',
      titulo: "Listas de precio",
      texto: "El precio de cada material y producto. Es lo que toma el presupuesto al cotizar.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-trabajos"]',
      titulo: "Trabajos",
      texto: "La mano de obra con su precio: cortes, pulidos, colocación… Se suman al presupuesto junto con el material.",
      lado: "bottom",
    },
  ],
  proveedores: [
    titulo("Proveedores", "Todos tus proveedores, nacionales y del exterior."),
    {
      elemento: '[data-guia="buscar"]',
      titulo: "Buscar",
      texto: "Por nombre, CUIT o localidad. Al lado filtrás por rubro.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nuevo proveedor",
      texto: "Cargás sus datos de contacto y rubro.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Ficha del proveedor",
      texto: "Tocá uno para ver sus datos, sus remitos y lo que se le pagó.",
      lado: "top",
      opcional: true,
    },
  ],
  comercio_exterior: [
    titulo(
      "Comercio exterior",
      "El seguimiento de lo que se compra afuera (importaciones) y lo que se vende afuera (exportaciones), desde el pedido hasta que llega o se cobra.",
    ),
    {
      elemento: '[role="tab"][aria-controls$="-content-importaciones"]',
      titulo: "Importaciones",
      texto: "Cada compra al exterior: mercadería, proveedor, país y en qué etapa está.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="comex-resumen"]',
      titulo: "De un vistazo",
      texto:
        "Cuántas importaciones están en curso, cuáles están demoradas (pasó la fecha estimada y todavía no llegaron) y cuándo es la próxima llegada. Tocá una tarjeta para filtrar.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="comex-estado"]',
      titulo: "Etapas",
      texto:
        "Cada importación avanza por: Orden de compra → Embarque → En tránsito → En aduana → Nacionalizada → En depósito. Filtrá por etapa desde acá.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nueva importación",
      texto:
        "Cargás la mercadería, el proveedor, el monto en dólares, el medio de transporte y las fechas. Lo que falte se completa a medida que avanza.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "La ficha de cada importación",
      texto:
        "Tocando una entrás a su ficha: los costos (mercadería, flete, seguro, impuestos, despachante) para saber cuánto cuesta puesta acá, los documentos (factura, BL, packing list, despacho) y el ingreso al stock cuando llega.",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-exportaciones"]',
      titulo: "Exportaciones",
      texto:
        "Lo que se vende al exterior, con su cliente y factura. Avanza por: Pedido → Facturada → Embarcada → Cobrada.",
      lado: "bottom",
    },
  ],
  finanzas: [
    titulo(
      "Finanzas",
      "La plata de la empresa. Los cobros, los sueldos y los adelantos que cargás en otras pantallas llegan solos acá.",
    ),
    {
      elemento: '[role="tab"][aria-controls$="-content-resumen"]',
      titulo: "Resumen",
      texto:
        "Cuánta plata hay, cómo viene el día, lo que falta cobrar, lo que falta pagar y los últimos movimientos.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-movimientos"]',
      titulo: "Movimientos",
      texto:
        "Todo lo que entró y salió, uno por uno.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-proveedores_cc"]',
      titulo: "Proveedores",
      texto:
        "Cuánto se le pagó a cada proveedor.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-disponibilidad"]',
      titulo: "Disponibilidad",
      texto:
        "Cuánto hay en cada caja y cuenta, en pesos y en dólares.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-comisiones"]',
      titulo: "Comisiones y Flujo de caja",
      texto:
        "Estas dos secciones todavía no están en uso.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="nav-finanzas"]',
      titulo: "Gastos fijos",
      texto:
        "Alquiler, luz, impuestos… Están en el menú de la izquierda, dentro de Finanzas.",
      lado: "right",
      opcional: true,
    },
  ],
  reportes: [
    {
      elemento: '[data-guia="reportes-resumen"]',
      titulo: "Resumen de hoy",
      texto:
        "Lo cobrado en el mes, lo que falta cobrar, las entregas cercanas y el material desperdiciado. Se actualiza solo.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="reportes-analisis"]',
      titulo: "Análisis del negocio",
      texto:
        "Cuántos presupuestos se aprueban, cuánto tarda cada etapa y cuánto se vende en promedio. A la derecha elegís el período.",
      lado: "top",
    },
    {
      elemento: '[data-guia="buscar"]',
      titulo: "Buscar",
      texto:
        "Encontrá un presupuesto o un trabajo por número, obra o cliente.",
      lado: "bottom",
    },
  ],
  configuracion: [
    titulo("Configuración", "Lo que define cómo funciona la aplicación para todos. Solo lo cambia un administrador."),
    {
      elemento: '[role="tab"][aria-controls$="-content-usuarios"]',
      titulo: "Usuarios y permisos",
      texto:
        "Cada persona que entra a la app. Tocando una elegís sus roles (vendedor, medidor, producción…), que definen qué módulos le aparecen, o la hacés administradora.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="usuario-nuevo"]',
      titulo: "Nuevo usuario",
      texto:
        "Para que entre alguien más: cargás su nombre, su mail, una contraseña y sus roles. Si deja de trabajar con vos, desactivás su cuenta.",
      lado: "left",
      opcional: true,
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-empresa"]',
      titulo: "Datos de la empresa",
      texto: "Razón social, CUIT, dirección y contacto. Salen solos en el presupuesto y en el comprobante de cobros.",
      lado: "bottom",
    },
    {
      elemento: '[role="tab"][aria-controls$="-content-cotizacion"]',
      titulo: "Cotización",
      texto: "El dólar del día. Todos los presupuestos nuevos arrancan con este valor; conviene actualizarlo cada mañana.",
      lado: "bottom",
    },
  ],
  equipo: [
    titulo(
      "Equipo",
      "Todo lo de tu gente.",
    ),
    {
      elemento: '[data-guia="pestanas"]',
      titulo: "Secciones",
      texto:
        "Empleados, Sueldos, Adelantos, Incentivos y No empleados. La primera vez que entres a cada una te mostramos cómo se usa.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="equipo-nuevo"]',
      titulo: "Nuevo empleado",
      texto:
        "Cargás sus datos y el sueldo base. Con eso, su sueldo de cada mes se arma solo.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="equipo-buscar"]',
      titulo: "Buscar",
      texto:
        "Encontrá a alguien por nombre, DNI o puesto.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="equipo-tabla"]',
      titulo: "La ficha de cada empleado",
      texto:
        "Tocá una fila para ver sus adelantos, sueldos y pagos, vacaciones y documentos.",
      lado: "top",
      opcional: true,
    },
  ],
};

/**
 * Guías de las pantallas que viven adentro de un módulo (p. ej. Equipo → Sueldos).
 * La clave es `<módulo>:<sección>`, con la sección como figura en la dirección.
 */
const GUIAS_SECCION: Record<string, PasoGuia[]> = {
  "ventas:nuevo": [
    {
      elemento: '[data-guia="modulo-titulo"]',
      titulo: "Nuevo presupuesto",
      texto:
        "Son cuatro pasos. Podés volver a cualquiera tocando su título.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="presupuesto-paso-1"]',
      titulo: "1. Cliente",
      texto:
        "Elegí uno que ya esté cargado y se completan sus datos. Si es nuevo, lo creás desde acá.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="presupuesto-paso-2"]',
      titulo: "2. Dirección de obra",
      texto:
        "Dónde se mide y se entrega el trabajo.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="presupuesto-paso-3"]',
      titulo: "3. Artículos",
      texto:
        "La piedra y cada pieza con sus medidas. El precio se calcula solo y la app te muestra cómo entran las piezas en la plancha. Si hay un sobrante que sirve, te avisa.",
      lado: "top",
    },
    {
      elemento: '[data-guia="presupuesto-paso-4"]',
      titulo: "4. Servicios",
      texto:
        "Medición, entrega y colocación, con sus fechas. Al aprobar con la seña, esas fechas aparecen solas en Planificación.",
      lado: "top",
    },
    {
      elemento: '[data-guia="presupuesto-total"]',
      titulo: "El total",
      texto:
        "Se va sumando mientras cargás. Acá también ponés el descuento.",
      lado: "left",
    },
    {
      elemento: '[data-guia="presupuesto-acciones"]',
      titulo: "Para terminar",
      texto:
        "Guardá un borrador para seguir después, compartilo con el cliente por WhatsApp o confirmalo si ya está listo.",
      lado: "top",
    },
  ],
  "equipo:sueldos": [
    {
      elemento: '[data-guia="resumen"]',
      titulo: "Sueldos del mes",
      texto:
        "Cuánto hay que pagar, cuánto se pagó, cuánto se descontó y cuánto falta.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="sueldos-mes"]',
      titulo: "Mes",
      texto:
        "El sueldo del mes en curso se arma solo. Desde acá podés mirar los meses anteriores.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Pagar un sueldo",
      texto:
        "Tocá un empleado para ver su detalle y registrar un pago. Podés pagarle en partes. Cada pago sale también en Finanzas.",
      lado: "top",
    },
  ],
  "equipo:adelantos": [
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nuevo adelanto",
      texto:
        "Cargás a quién, cuánto y de qué caja sale la plata. Queda registrado también en Finanzas.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="resumen"]',
      titulo: "Cómo se descuenta",
      texto:
        "Se descuenta solo del sueldo del mes. Si ese sueldo ya está pago, pasa al mes siguiente.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Los adelantos",
      texto:
        "Ves los pendientes de descontar. Con los filtros de arriba podés ver todos o los de una sola persona.",
      lado: "top",
      opcional: true,
    },
  ],
  "equipo:incentivos": [
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nuevo incentivo",
      texto:
        "Para cargar una comisión, un premio o un bono. Sale también en Finanzas, como sueldo.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Los incentivos",
      texto:
        "Todo lo que se pagó aparte del sueldo, con la fecha y a quién.",
      lado: "top",
      opcional: true,
    },
  ],
  "equipo:prestadores": [
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Alta",
      texto:
        "Para cargar a quien trabaja con vos sin ser empleado: el contador, quien lleva las redes…",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="registrar-pago"]',
      titulo: "Registrar pago",
      texto:
        "Elegís a quién y cuánto. El pago sale también en Finanzas.",
      lado: "bottom",
    },
  ],
  "finanzas:movimientos": [
    {
      elemento: '[data-guia="filtro-tipo"]',
      titulo: "Qué ver",
      texto:
        "Todo junto, solo lo que entró, solo lo que salió o los pases entre cajas.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Cada movimiento",
      texto:
        "Tocá uno para ver el detalle. En Origen dice de dónde viene: una venta, un sueldo, un gasto…",
      lado: "top",
      opcional: true,
    },
    {
      elemento: '[data-guia="exportar"]',
      titulo: "Exportar",
      texto:
        "Bajá en una planilla los movimientos que estás viendo. Con Filtros, al lado, elegís las fechas y la cuenta.",
      lado: "bottom",
    },
  ],
  "finanzas:proveedores_cc": [
    {
      elemento: '[data-guia="lista"]',
      titulo: "Proveedores",
      texto:
        "Lo pagado a cada uno y cuándo fue el último pago. Tocá uno para ver el detalle. La carga de facturas de compra todavía no está en uso.",
      lado: "top",
    },
  ],
  "finanzas:disponibilidad": [
    {
      elemento: '[data-guia="transferir"]',
      titulo: "Transferir",
      texto:
        "Para pasar plata de una caja a otra, por ejemplo cuando depositás efectivo en el banco.",
      lado: "bottom",
    },
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Nueva cuenta",
      texto:
        "Sumá otra caja, banco o tarjeta para llevar su saldo aparte.",
      lado: "left",
    },
  ],
  "finanzas:gastos_fijos": [
    {
      elemento: '[data-guia="accion-principal"]',
      titulo: "Plantilla",
      texto:
        "Cargás una sola vez el gasto que se repite: alquiler, luz, impuestos…",
      lado: "left",
    },
    {
      elemento: '[data-guia="lista"]',
      titulo: "Cargarlo cada mes",
      texto:
        "Cuando lo pagás, tocá Este mes en su fila y queda registrado en Finanzas.",
      lado: "top",
    },
  ],
};

/** Guía que corresponde a lo que se está viendo: la de la sección, si tiene; si no, la del módulo. */
export function guiaDePantalla(
  tab: WorkspaceTab,
  params: URLSearchParams,
): { clave: string; pasos: PasoGuia[] } | null {
  // Artículos se muestra dentro de Stock.
  const modulo: WorkspaceTab = tab === "articulos" ? "stock" : tab;
  const seccion =
    modulo === "ventas"
      ? params.get("pv")
      : modulo === "equipo"
        ? params.get("eq")
        : modulo === "finanzas"
          ? params.get("fn")
          : null;
  const id = `${modulo}:${seccion}`;
  if (seccion && GUIAS_SECCION[id]) return { clave: `modulo:${id}`, pasos: GUIAS_SECCION[id] };
  const pasos = GUIAS_MODULO[modulo];
  return pasos ? { clave: guiaModuloClave(modulo), pasos } : null;
}
