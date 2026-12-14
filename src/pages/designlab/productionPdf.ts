// Builds the four-view production PDF (front, left, right, back) in the browser.
// Each view is a picture of a hidden copy of the live garment preview (html-to-image), so the PDF
// shows the same colours, artwork, initials and positions the customer sees on screen.

export type CapturedView = { label: string; canvas: HTMLCanvasElement };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(check: () => boolean, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error("The garment preview took too long to prepare");
    await sleep(60);
  }
}

/** Reads every `[data-capture-view]` preview inside the hidden container once its photo has been painted. */
export async function captureGarmentViews(container: HTMLElement): Promise<CapturedView[]> {
  const cells = Array.from(container.querySelectorAll<HTMLElement>("[data-capture-view]"));
  if (!cells.length) throw new Error("No garment views to capture");
  await waitFor(
    () =>
      cells.every((cell) => {
        const photo = cell.querySelector<HTMLCanvasElement | HTMLImageElement>(".jacket-photo");
        if (photo instanceof HTMLCanvasElement) return photo.width !== 300 || photo.height !== 150;
        if (photo instanceof HTMLImageElement) return photo.complete && photo.naturalWidth > 0;
        return false;
      }),
    12000,
  );
  await Promise.all(Array.from(container.querySelectorAll("img")).map((img) => img.decode().catch(() => undefined)));
  if (document.fonts?.ready) await document.fonts.ready;
  await sleep(80);

  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const wraps = cells.map((cell) => cell.querySelector<HTMLElement>(".jacket-wrap"));
  // The lab's web fonts are embedded once and reused for all four views.
  let fontEmbedCSS: string | undefined;
  try {
    if (wraps[0]) fontEmbedCSS = await getFontEmbedCSS(wraps[0]);
  } catch (error) {
    console.warn("Design Lab fonts could not be embedded in the production sheet", error);
  }

  const views: CapturedView[] = [];
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const wrap = wraps[i];
    if (!wrap) continue;
    const width = wrap.offsetWidth || 640;
    const height = wrap.offsetHeight || 700;
    // A copy of the live preview (recoloured photo, projected artwork, initials, graduation art, uploads).
    const canvas = await toCanvas(wrap, {
      width,
      height,
      pixelRatio: Math.min(3, Math.max(1.5, 1000 / width)),
      backgroundColor: "#f4f6f8",
      fontEmbedCSS,
      style: { position: "relative", left: "0", top: "0", margin: "0", transform: "none", opacity: "1" },
    });
    views.push({ label: cell.dataset.captureLabel ?? cell.dataset.captureView ?? "View", canvas });
  }
  return views;
}

/** One A4 page: order details on top, then the views in a two-by-two grid. */
export async function buildProductionPdf(views: CapturedView[], title: string, lines: string[]): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(title, margin, margin + 8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  let y = margin + 26;
  for (const line of lines) {
    // The built-in PDF font only covers Latin text.
    const wrapped = doc.splitTextToSize(line.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?"), contentWidth) as string[];
    doc.text(wrapped, margin, y);
    y += wrapped.length * 12;
  }
  y += 6;

  const gap = 12;
  const columns = 2;
  const rows = Math.max(1, Math.ceil(views.length / columns));
  const cellWidth = (contentWidth - gap * (columns - 1)) / columns;
  const cellHeight = (pageHeight - margin - y - gap * (rows - 1)) / rows;
  views.forEach((view, index) => {
    const x = margin + (index % columns) * (cellWidth + gap);
    const top = y + Math.floor(index / columns) * (cellHeight + gap);
    doc.setDrawColor(217, 224, 232);
    doc.setFillColor(244, 246, 248);
    doc.rect(x, top, cellWidth, cellHeight, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(view.label.toUpperCase(), x + 8, top + 14);
    const boxWidth = cellWidth - 12;
    const boxHeight = cellHeight - 26;
    const ratio = Math.min(boxWidth / view.canvas.width, boxHeight / view.canvas.height);
    const width = view.canvas.width * ratio;
    const height = view.canvas.height * ratio;
    doc.addImage(view.canvas.toDataURL("image/jpeg", 0.86), "JPEG", x + (cellWidth - width) / 2, top + 20 + (boxHeight - height) / 2, width, height);
  });
  return doc.output("blob");
}
