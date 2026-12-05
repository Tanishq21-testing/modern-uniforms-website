// Checkout helpers for the Design Lab. The order itself is validated, priced and saved by the
// submit-design-order function; these checks only give the customer an early, friendly answer.

export const MIN_ORDER_QUANTITY = 25;
export const MAX_ARTWORK_FILES = 10;
const MAX_CSV_BYTES = 1024 * 1024;
const MAX_CSV_ROWS = 5000;
const MAX_ARTWORK_BYTES = 15 * 1024 * 1024;
// Above this total the prepared previews are sent instead of the original artwork files.
const MAX_ORIGINALS_TOTAL_BYTES = 40 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 120_000;

export const CSV_TEMPLATE = "Size,Name,Number\r\nM,AHMED,27\r\nL,SARA,10\r\n";

export type CsvCheck = { ok: true; rowCount: number } | { ok: false; message: string };

/** The customization sheet must be a CSV with a Size column and at least one row. */
export function checkCustomizationCsv(content: string, sizeBytes: number): CsvCheck {
  if (sizeBytes === 0) return { ok: false, message: "The customization CSV is empty" };
  if (sizeBytes > MAX_CSV_BYTES) return { ok: false, message: "The customization CSV must be under 1 MB" };
  if (content.includes("\u0000")) return { ok: false, message: "The customization file is not a valid CSV" };
  const lines = content.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return { ok: false, message: "The customization CSV has no rows" };
  const header = lines[0].split(",").map((cell) => cell.replace(/^"|"$/g, "").trim().toLowerCase());
  if (!header.includes("size")) return { ok: false, message: "The customization CSV needs a Size column" };
  const rowCount = lines.length - 1;
  if (rowCount > MAX_CSV_ROWS) return { ok: false, message: `The customization CSV can have at most ${MAX_CSV_ROWS} rows` };
  return { ok: true, rowCount };
}

export type CustomerDetails = { school: string; email: string; phone: string; area: string };
export type CustomerErrors = Partial<Record<keyof CustomerDetails, string>>;

export function checkCustomer(details: CustomerDetails): CustomerErrors {
  const errors: CustomerErrors = {};
  const school = details.school.trim();
  const area = details.area.trim();
  if (school.length < 2) errors.school = "Enter your school or company name";
  else if (school.length > 150) errors.school = "School or company name is too long";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(details.email.trim()) || details.email.trim().length > 255) errors.email = "Enter a valid email address";
  if (!/^\+?[0-9][0-9 ()-]{6,24}$/.test(details.phone.trim())) errors.phone = "Enter a valid phone number";
  if (area.length < 2) errors.area = "Enter your delivery area";
  else if (area.length > 150) errors.area = "Delivery area is too long";
  return errors;
}

const newUuid = (): string => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const hash = (input: string): string => {
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    a = (a * 33) ^ code;
    b = (b * 33) ^ code;
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${input.length.toString(36)}`;
};

const SUBMISSION_KEY = "uc-designlab-submission";

/**
 * One id per distinct order. Retrying the same order (after an error, a timeout or a page
 * reload) reuses its id, so the server can never save it twice. A changed order gets a new id.
 */
export function submissionIdFor(orderContent: string): string {
  const fingerprint = hash(orderContent);
  try {
    const saved = JSON.parse(sessionStorage.getItem(SUBMISSION_KEY) ?? "null") as { fingerprint?: string; id?: string } | null;
    if (saved?.fingerprint === fingerprint && saved.id) return saved.id;
  } catch {
    // Unreadable storage: fall through to a new id.
  }
  const id = newUuid();
  try {
    sessionStorage.setItem(SUBMISSION_KEY, JSON.stringify({ fingerprint, id }));
  } catch {
    // Storage unavailable: the id still lasts for this attempt.
  }
  return id;
}

export function clearSubmissionId() {
  try {
    sessionStorage.removeItem(SUBMISSION_KEY);
  } catch {
    // Nothing to clear.
  }
}

type SniffedType = "pdf" | "png" | "jpg" | "heic";

async function sniff(file: Blob): Promise<SniffedType | null> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 5 && ascii(0, 5) === "%PDF-") return "pdf";
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 12 && ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "heif"].includes(ascii(8, 12))) return "heic";
  return null;
}

/** The artwork as shown on the garment (a stored preview image), converted to a PNG file. */
async function previewAsPng(dataUrl: string, name: string): Promise<File> {
  const fileName = `${name.replace(/\.[^.]*$/, "") || "artwork"}.png`;
  const blob = await (await fetch(dataUrl)).blob();
  if (blob.type === "image/png") return new File([blob], fileName, { type: "image/png" });
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("Could not prepare an uploaded artwork file");
  return new File([png], fileName, { type: "image/png" });
}

export type UploadedArtwork = { id: string; name: string; dataUrl: string };

/**
 * Files to send for the uploaded artwork, in the same order as `uploads`. The customer's
 * original file is used when it is still available and acceptable; otherwise the preview is sent.
 */
export async function collectArtworkFiles(uploads: UploadedArtwork[], originals: Map<string, File>): Promise<File[]> {
  const usable = new Map<string, File>();
  let total = 0;
  for (const upload of uploads) {
    const original = originals.get(upload.id);
    if (original && original.size > 0 && original.size <= MAX_ARTWORK_BYTES && (await sniff(original))) {
      usable.set(upload.id, original);
      total += original.size;
    }
  }
  const sendOriginals = total <= MAX_ORIGINALS_TOTAL_BYTES;
  const files: File[] = [];
  for (const upload of uploads) {
    const original = sendOriginals ? usable.get(upload.id) : undefined;
    files.push(original ?? (await previewAsPng(upload.dataUrl, upload.name)));
  }
  return files;
}

export type OrderPayload = {
  submission_id: string;
  customer: { school_or_company_name: string; contact_email: string; phone: string; delivery_area: string };
  product: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  design_config: Record<string, unknown>;
};

export type OrderResult =
  | { kind: "saved"; orderNumber: string; message: string }
  | { kind: "invalid"; message: string; fields: Record<string, string> }
  | { kind: "retry"; message: string };

const RETRY_MESSAGE = "We could not reach the order desk. Your details are still here — please try again.";

/** Sends the order. Safe to call again with the same payload: the submission id prevents duplicates. */
export async function sendDesignOrder(payload: OrderPayload, files: { pdf: Blob | null; csv: File | null; artwork: File[] }): Promise<OrderResult> {
  const form = new FormData();
  form.append("payload", JSON.stringify(payload));
  if (files.pdf) form.append("pdf", files.pdf, "production.pdf");
  if (files.csv) form.append("csv", files.csv, "customization.csv");
  files.artwork.forEach((file) => form.append("artwork", file, file.name));

  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/submit-design-order`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      body: form,
      signal: controller.signal,
    });
    const data = (await response.json().catch(() => null)) as
      | { success?: boolean; order_number?: string; message?: string; error?: string; fields?: Record<string, string> }
      | null;
    if (response.ok && data?.success && data.order_number) {
      return { kind: "saved", orderNumber: data.order_number, message: data.message ?? "Your order is saved." };
    }
    if (response.status === 400 && data?.error === "validation_failed") {
      return { kind: "invalid", message: data.message ?? "Please check your order details.", fields: data.fields ?? {} };
    }
    if (response.status === 413) return { kind: "invalid", message: "The attached files are too large. Remove a large upload and try again.", fields: {} };
    return { kind: "retry", message: data?.message ?? RETRY_MESSAGE };
  } catch {
    return { kind: "retry", message: RETRY_MESSAGE };
  } finally {
    window.clearTimeout(timer);
  }
}
