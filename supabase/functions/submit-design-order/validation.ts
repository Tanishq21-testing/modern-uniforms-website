// Pure validation and pricing rules for Design Lab orders.
// No network or environment access here so the rules can be unit tested.
import { z } from "npm:zod@3.23.8";

export const MIN_QUANTITY = 25;
export const MAX_QUANTITY = 10000;
export const ARTWORK_PAIR_SURCHARGE = 15;
export const LINING_UPCHARGE = 15;

export const MAX_CSV_BYTES = 1024 * 1024;
export const MAX_CSV_ROWS = 5000;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
export const MAX_ARTWORK_BYTES = 15 * 1024 * 1024;
export const MAX_ARTWORK_FILES = 10;
export const MAX_CONFIG_CHARS = 200_000;
export const MAX_DECORATIONS = 40;

// Keep in step with BASE_PRICE and PRODUCTS in src/pages/designlab/DesignLabApp.tsx.
export const PRODUCTS = {
  hoodie: { code: "H2001", name: "Heavyweight Pullover Hoodie", basePrice: 120 },
  varsity: { code: "R1043", name: "Faux Leather Letterman Jacket", basePrice: 175 },
  tshirt: { code: "T1001", name: "Premium Custom Crewneck T-Shirt", basePrice: 75 },
  sweater: { code: "S2001", name: "Premium Crewneck Sweater", basePrice: 95 },
} as const;
export type ProductKey = keyof typeof PRODUCTS;

const BILLABLE_KINDS = new Set(["art", "upload", "name-number", "initials"]);

type DecorationLike = { kind?: unknown; placement?: unknown } | null | undefined;

/** First two billable items included; each additional pair is AED 15. Hoodie/varsity lining is AED 15. */
export function computeUnitPrice(product: ProductKey, decorations: DecorationLike[], legacy = false): number {
  const billable = decorations.filter((d) => typeof d?.kind === "string" && BILLABLE_KINDS.has(d.kind)).length;
  const surcharge = Math.max(0, Math.ceil(billable / 2) - 1) * ARTWORK_PAIR_SURCHARGE;
  const lining = (product === "hoodie" || product === "varsity") && decorations.some((d) => d?.placement === "inside-lining") ? (legacy ? 20 : LINING_UPCHARGE) : 0;
  return PRODUCTS[product].basePrice + surcharge + lining;
}

// deno-lint-ignore no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g; // eslint-disable-line no-control-regex
// deno-lint-ignore no-control-regex
const CONTROL_CHARS_KEEP_NEWLINES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g; // eslint-disable-line no-control-regex

export function cleanText(input: string): string {
  return input.normalize("NFKC").replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
}

export function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Deep-copies untrusted JSON: bounded depth and size, no embedded files, no prototype keys. */
export function sanitizeJson(value: unknown, depth = 0): unknown {
  if (depth > 8) return null;
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    if (/^\s*(data|blob|javascript):/i.test(value)) return "[embedded file removed]";
    return value.replace(CONTROL_CHARS_KEEP_NEWLINES, "").slice(0, 2000);
  }
  if (Array.isArray(value)) return value.slice(0, 200).map((v) => sanitizeJson(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>).slice(0, 100)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      out[key.slice(0, 100)] = sanitizeJson(v, depth + 1);
    }
    return out;
  }
  return null;
}

const text = (label: string, min: number, max: number) =>
  z.string({ required_error: `${label} is required` }).transform(cleanText).pipe(
    z.string().min(min, `${label} is required`).max(max, `${label} is too long`),
  );

const PayloadSchema = z.object({
  submission_id: z.string().uuid("Invalid submission id"),
  customer: z.object({
    school_or_company_name: text("School or company name", 2, 150),
    contact_email: z.string({ required_error: "Email is required" }).transform((s) => cleanText(s).toLowerCase()).pipe(
      z.string().email("Enter a valid email address").max(255, "Email is too long"),
    ),
    phone: z.string({ required_error: "Phone is required" }).transform(cleanText).pipe(
      z.string().regex(/^\+?[0-9][0-9 ()-]{6,24}$/, "Enter a valid phone number"),
    ),
    delivery_area: text("Delivery area", 2, 150),
  }),
  product: z.enum(["hoodie", "varsity", "tshirt", "sweater"], { errorMap: () => ({ message: "Unknown product" }) }),
  quantity: z.number({ invalid_type_error: "Quantity must be a number" }).int("Quantity must be a whole number")
    .min(MIN_QUANTITY, `Minimum order is ${MIN_QUANTITY} pieces`).max(MAX_QUANTITY, "Quantity is too large"),
  unit_price: z.number().finite().nonnegative(),
  total_amount: z.number().finite().nonnegative(),
  design_config: z.record(z.unknown()),
});

export type ValidatedOrder = {
  submission_id: string;
  school_or_company_name: string;
  contact_email: string;
  phone: string;
  delivery_area: string;
  product: ProductKey;
  product_code: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  design_config: Record<string, unknown>;
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

export function validateOrderPayload(raw: unknown, storefront = false): ValidationResult<ValidatedOrder> {
  const parsed = PayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "payload";
      if (!errors[key]) errors[key] = issue.message;
    }
    return { ok: false, errors };
  }
  const p = parsed.data;
  const config = sanitizeJson(p.design_config) as Record<string, unknown>;
  if (JSON.stringify(config).length > MAX_CONFIG_CHARS) {
    return { ok: false, errors: { design_config: "Design is too large to submit" } };
  }
  if (config.quantity !== undefined && config.quantity !== p.quantity) {
    return { ok: false, errors: { quantity: "Quantity does not match the design" } };
  }
  if (config.product !== undefined && config.product !== p.product) {
    return { ok: false, errors: { product: "Product does not match the design" } };
  }
  const decorations = Array.isArray(config.decorations) ? (config.decorations as DecorationLike[]) : [];
  if (decorations.length > MAX_DECORATIONS) {
    return { ok: false, errors: { design_config: "Too many artwork items" } };
  }
  // Never trust client prices: recompute and require an exact match.
  // Preserve the published manual storefront quote until its frontend is upgraded.
  // Never apply legacy pricing to Stripe sandbox orders.
  const legacy = storefront && config.pricing_version === undefined;
  const unitPrice = computeUnitPrice(p.product, decorations, legacy);
  const total = unitPrice * p.quantity;
  if (p.unit_price !== unitPrice || p.total_amount !== total) {
    return { ok: false, errors: { pricing: "The price has changed. Please review your order and submit again." } };
  }
  config.quantity = p.quantity;
  return {
    ok: true,
    value: {
      submission_id: p.submission_id.toLowerCase(),
      ...p.customer,
      product: p.product,
      product_code: PRODUCTS[p.product].code,
      product_name: PRODUCTS[p.product].name,
      quantity: p.quantity,
      unit_price: unitPrice,
      total_amount: total,
      design_config: config,
    },
  };
}

export type SniffedType = "pdf" | "png" | "jpeg" | "heic";
export const CONTENT_TYPES: Record<SniffedType, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpeg: "image/jpeg",
  heic: "image/heic",
};

/** Identifies a file from its first bytes; the browser-supplied type and extension are not trusted. */
export function sniffFileType(bytes: Uint8Array): SniffedType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 5 && ascii(0, 5) === "%PDF-") return "pdf";
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 4) === "PNG") return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 12 && ascii(4, 8) === "ftyp" && ["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "heif"].includes(ascii(8, 12))) return "heic";
  return null;
}

export function safeFileName(name: string, fallback = "file"): string {
  const cleaned = name.normalize("NFKD").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^[.-]+/, "").slice(-80);
  return cleaned || fallback;
}

/** The four garment views every production PDF must show, by the labels printed on the sheet. */
export const PDF_VIEW_LABELS = ["FRONT", "LEFT", "RIGHT", "BACK"];

/** The production sheet must be a complete PDF showing exactly the front, left, right and back views. */
export function validatePdf(bytes: Uint8Array): ValidationResult<true> {
  if (bytes.length === 0) return { ok: false, errors: { pdf: "The production PDF is empty" } };
  if (bytes.length > MAX_PDF_BYTES) return { ok: false, errors: { pdf: "The production PDF must be under 20 MB" } };
  if (sniffFileType(bytes) !== "pdf") return { ok: false, errors: { pdf: "The production file is not a PDF" } };
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const incomplete = { ok: false as const, errors: { pdf: "The production PDF is incomplete. Please try again." } };
  if (!text.trimEnd().endsWith("%%EOF")) return incomplete;
  if (!PDF_VIEW_LABELS.every((label) => text.includes(`(${label})`))) return incomplete;
  if (text.includes("(DETAILS)") || !/\/Subtype\s*\/Image/.test(text)) return incomplete;
  return { ok: true, value: true };
}

export function validateArtwork(bytes: Uint8Array): ValidationResult<SniffedType> {
  if (bytes.length === 0) return { ok: false, errors: { artwork: "An artwork file is empty" } };
  if (bytes.length > MAX_ARTWORK_BYTES) return { ok: false, errors: { artwork: "Each artwork file must be under 15 MB" } };
  const type = sniffFileType(bytes);
  if (!type) return { ok: false, errors: { artwork: "Artwork must be a JPG, PNG, HEIC or PDF file" } };
  return { ok: true, value: type };
}

/** Checks the customization sheet and returns a copy that is safe to open in a spreadsheet. */
export function validateCsv(bytes: Uint8Array): ValidationResult<{ rowCount: number; bytes: Uint8Array }> {
  if (bytes.length === 0) return { ok: false, errors: { csv: "The customization CSV is empty" } };
  if (bytes.length > MAX_CSV_BYTES) return { ok: false, errors: { csv: "The customization CSV must be under 1 MB" } };
  let content: string;
  try {
    content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, errors: { csv: "The customization file is not a valid CSV" } };
  }
  if (content.includes("\u0000")) return { ok: false, errors: { csv: "The customization file is not a valid CSV" } };
  const lines = content.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return { ok: false, errors: { csv: "The customization CSV has no rows" } };
  const header = lines[0].split(",").map((cell) => cell.replace(/^"|"$/g, "").trim().toLowerCase());
  if (!header.includes("size")) return { ok: false, errors: { csv: "The customization CSV needs a Size column" } };
  const rowCount = lines.length - 1;
  if (rowCount > MAX_CSV_ROWS) return { ok: false, errors: { csv: `The customization CSV can have at most ${MAX_CSV_ROWS} rows` } };
  // Neutralise spreadsheet formulas (cells starting with = or @) before staff open the file.
  const safe = lines.map((line) => line.replace(/(^|,)(\s*"?)([=@])/g, "$1$2'$3")).join("\r\n") + "\r\n";
  return { ok: true, value: { rowCount, bytes: new TextEncoder().encode(safe) } };
}

const ORDER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Human-readable order number, e.g. UC-261204-7KQ2M. Uniqueness is enforced by the database. */
export function generateOrderNumber(now = new Date()): string {
  const date = now.toISOString().slice(2, 10).replace(/-/g, "");
  const random = crypto.getRandomValues(new Uint8Array(5));
  const suffix = Array.from(random, (b) => ORDER_ALPHABET[b % ORDER_ALPHABET.length]).join("");
  return `UC-${date}-${suffix}`;
}
