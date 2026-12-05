// Builds the four-view production PDF (front, left, right, back) in the browser.
// The views are painted from a hidden copy of the garment preview, so the PDF shows
// the same colours and artwork positions the customer sees on screen.

export type CapturedView = { label: string; canvas: HTMLCanvasElement };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitFor(check: () => boolean, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error("The garment preview took too long to prepare");
    await sleep(60);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read an artwork image"));
    image.src = src;
  });
}

/** Position of an element's centre relative to the centre of the decoration that contains it. */
function centreWithin(el: HTMLElement, box: HTMLElement): { x: number; y: number } {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== box) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return {
    x: box.clientLeft + left + el.offsetWidth / 2 - box.offsetWidth / 2,
    y: box.clientTop + top + el.offsetHeight / 2 - box.offsetHeight / 2,
  };
}

function drawText(ctx: CanvasRenderingContext2D, el: HTMLElement, box: HTMLElement) {
  const style = getComputedStyle(el);
  const raw = el.textContent ?? "";
  const text = style.textTransform === "uppercase" ? raw.toUpperCase() : raw;
  if (!text.trim()) return;
  const { x, y } = centreWithin(el, box);
  ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const spaced = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in spaced) spaced.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  const strokeWidth = parseFloat(style.getPropertyValue("-webkit-text-stroke-width")) || 0;
  if (strokeWidth > 0) {
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = "round";
    ctx.strokeStyle = style.getPropertyValue("-webkit-text-stroke-color") || style.color;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = style.color;
  ctx.fillText(text, x, y);
}

async function drawSvg(ctx: CanvasRenderingContext2D, svg: SVGSVGElement) {
  const style = getComputedStyle(svg);
  const width = parseFloat(style.width) || 100;
  const height = parseFloat(style.height) || 70;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(Math.round(width * 3)));
  copy.setAttribute("height", String(Math.round(height * 3)));
  copy.style.color = style.color;
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`);
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
}

function drawContained(ctx: CanvasRenderingContext2D, image: HTMLImageElement, boxWidth: number, boxHeight: number) {
  if (!image.naturalWidth || !image.naturalHeight) return;
  const ratio = Math.min(boxWidth / image.naturalWidth, boxHeight / image.naturalHeight);
  const width = image.naturalWidth * ratio;
  const height = image.naturalHeight * ratio;
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
}

/** Paints one garment preview (photo plus its decorations) onto a new canvas. */
async function renderView(wrap: HTMLElement, scale: number): Promise<HTMLCanvasElement> {
  const frame = wrap.getBoundingClientRect();
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(frame.width * scale));
  canvas.height = Math.max(1, Math.round(frame.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the production PDF");
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);

  // Moves the drawing origin to the element's centre and applies its rotation, scale and flip.
  const within = async (el: HTMLElement, paint: (width: number, height: number) => void | Promise<void>) => {
    const rect = el.getBoundingClientRect();
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    ctx.save();
    ctx.translate(rect.left + rect.width / 2 - frame.left, rect.top + rect.height / 2 - frame.top);
    ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, 0, 0);
    await paint(el.offsetWidth, el.offsetHeight);
    ctx.restore();
  };

  const photo = wrap.querySelector<HTMLCanvasElement | HTMLImageElement>(".jacket-photo");
  if (photo instanceof HTMLCanvasElement) {
    await within(photo, (width, height) => ctx.drawImage(photo, -width / 2, -height / 2, width, height));
  } else if (photo instanceof HTMLImageElement) {
    await within(photo, (width, height) => drawContained(ctx, photo, width, height));
  }

  for (const decoration of Array.from(wrap.querySelectorAll<HTMLElement>(".decoration"))) {
    await within(decoration, async (width, height) => {
      const svg = decoration.querySelector<SVGSVGElement>("svg.art-mark");
      if (svg) await drawSvg(ctx, svg);
      const upload = decoration.querySelector<HTMLImageElement>("img.upload-art");
      if (upload) drawContained(ctx, upload, upload.offsetWidth || width, upload.offsetHeight || height);
      decoration
        .querySelectorAll<HTMLElement>(".text-glyph, .uniform-name, .uniform-number, .legacy-art")
        .forEach((el) => drawText(ctx, el, decoration));
    });
  }
  return canvas;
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

  const views: CapturedView[] = [];
  for (const cell of cells) {
    const wrap = cell.querySelector<HTMLElement>(".jacket-wrap");
    if (!wrap) continue;
    const width = wrap.getBoundingClientRect().width || 1;
    views.push({ label: cell.dataset.captureLabel ?? cell.dataset.captureView ?? "View", canvas: await renderView(wrap, Math.min(3, Math.max(1.5, 1000 / width))) });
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
