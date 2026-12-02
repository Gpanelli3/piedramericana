const ID_MARCO = "marco-impresion";

/**
 * Abre el diálogo de imprimir solo con ese elemento, sin el resto de la app.
 * Se copia a un marco oculto con los mismos estilos; los márgenes van en el propio elemento.
 */
export async function imprimirElemento(elemento: HTMLElement, titulo: string): Promise<void> {
  document.getElementById(ID_MARCO)?.remove();

  const estilos = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((n) => n.outerHTML)
    .join("\n");
  const marco = document.createElement("iframe");
  marco.id = ID_MARCO;
  marco.setAttribute("aria-hidden", "true");
  Object.assign(marco.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: "210mm",
    height: "297mm",
    border: "0",
  });
  marco.srcdoc = `<!doctype html><html lang="es"><head><meta charset="utf-8">${estilos}
<style>@page { size: A4 portrait; margin: 0; } html, body { margin: 0; background: #fff; }
/* Sin esto el navegador no imprime los fondos y el encabezado oscuro sale en blanco. */
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style>
</head><body>${elemento.innerHTML}</body></html>`;

  await new Promise<void>((resolve) => {
    marco.addEventListener("load", () => resolve(), { once: true });
    document.body.appendChild(marco);
  });

  const ventana = marco.contentWindow;
  if (!ventana) throw new Error("No se pudo preparar la impresión.");
  ventana.document.title = titulo;
  await ventana.document.fonts.ready;
  ventana.addEventListener("afterprint", () => marco.remove(), { once: true });
  ventana.focus();
  ventana.print();
}
