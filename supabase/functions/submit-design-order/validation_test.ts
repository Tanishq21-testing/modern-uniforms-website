import { assert, assertEquals } from "jsr:@std/assert@1";
import { computeUnitPrice, generateOrderNumber, sanitizeJson, validateArtwork, validateCsv, validateOrderPayload, validatePdf } from "./validation.ts";

const enc = (s: string) => new TextEncoder().encode(s);
const payload = (over: Record<string, unknown> = {}) => ({
  submission_id: "3f2b8c1e-6c1d-4a55-9a0e-2f4f6f1d9b10",
  customer: { school_or_company_name: "Istiqlal School", contact_email: "Buyer@Example.com", phone: "+971 50 123 4567", delivery_area: "Dubai" },
  product: "hoodie",
  quantity: 25,
  unit_price: 120,
  total_amount: 3000,
  design_config: { product: "hoodie", decorations: [] },
  ...over,
});

Deno.test("quantity below 25 is rejected, 25 is accepted", () => {
  const low = validateOrderPayload(payload({ quantity: 24, total_amount: 2880 }));
  assert(!low.ok);
  assert("quantity" in low.errors);
  assert(validateOrderPayload(payload()).ok);
});

Deno.test("hoodie is AED 120 and varsity AED 175 with two artwork items included", () => {
  assertEquals(computeUnitPrice("hoodie", [{ kind: "art" }, { kind: "upload" }]), 120);
  assertEquals(computeUnitPrice("varsity", []), 175);
});

Deno.test("each additional artwork pair adds AED 15; plain text is free", () => {
  assertEquals(computeUnitPrice("hoodie", [{ kind: "art" }, { kind: "art" }, { kind: "name-number" }]), 135);
  assertEquals(computeUnitPrice("hoodie", [{ kind: "art" }, { kind: "art" }, { kind: "art" }, { kind: "art" }, { kind: "art" }]), 150);
  assertEquals(computeUnitPrice("hoodie", [{ kind: "text" }, { kind: "text" }, { kind: "text" }]), 120);
});

Deno.test("inside-lining print adds AED 20", () => {
  assertEquals(computeUnitPrice("varsity", [{ kind: "text", placement: "inside-lining" }]), 195);
});

Deno.test("a client price that differs from the server price is rejected", () => {
  const cheap = validateOrderPayload(payload({ unit_price: 1, total_amount: 25 }));
  assert(!cheap.ok);
  assert("pricing" in cheap.errors);
});

Deno.test("unknown products and bad customer fields are rejected", () => {
  const bad = validateOrderPayload(payload({ product: "tshirt" }));
  assert(!bad.ok);
  const badEmail = validateOrderPayload(payload({ customer: { school_or_company_name: "A School", contact_email: "nope", phone: "abc", delivery_area: "" } }));
  assert(!badEmail.ok);
  assert("customer.contact_email" in badEmail.errors && "customer.phone" in badEmail.errors && "customer.delivery_area" in badEmail.errors);
});

Deno.test("customer text is normalised and embedded files are stripped from the design", () => {
  const res = validateOrderPayload(payload({ design_config: { product: "hoodie", decorations: [{ kind: "text", value: "data:image/png;base64,AAAA" }] } }));
  assert(res.ok);
  assertEquals(res.value.contact_email, "buyer@example.com");
  assertEquals((res.value.design_config.decorations as { value: string }[])[0].value, "[embedded file removed]");
  assertEquals(sanitizeJson(JSON.parse('{"__proto__":{"x":1},"a":1}')), { a: 1 });
});

Deno.test("customization CSV needs a Size column and counts rows", () => {
  const good = validateCsv(enc("Name,Number,Size\nAli,7,M\n=HYPERLINK(1),9,L\n"));
  assert(good.ok);
  assertEquals(good.value.rowCount, 2);
  assert(new TextDecoder().decode(good.value.bytes).includes("'=HYPERLINK"));
  assert(!validateCsv(enc("Name,Number\nAli,7\n")).ok);
  assert(!validateCsv(new Uint8Array([0xff, 0xfe, 0x00])).ok);
});

const fakeSheet = (labels: string[], complete = true) =>
  enc(`%PDF-1.3\n${labels.map((l) => `(${l}) Tj\n<< /Type /XObject /Subtype /Image >>`).join("\n")}\n${complete ? "%%EOF\n" : ""}`);

Deno.test("the production PDF must be complete and show exactly front, left, right and back", () => {
  assert(!validatePdf(new Uint8Array()).ok);
  assert(!validatePdf(enc("%PDF-1.7 rest")).ok);
  assert(!validatePdf(fakeSheet(["FRONT", "LEFT", "RIGHT", "BACK"], false)).ok);
  assert(!validatePdf(fakeSheet(["FRONT", "LEFT", "BACK"])).ok);
  assert(!validatePdf(fakeSheet(["FRONT", "LEFT", "RIGHT", "BACK", "DETAILS"])).ok);
});

Deno.test("files are checked by content, not by name", () => {
  assert(validatePdf(fakeSheet(["FRONT", "LEFT", "RIGHT", "BACK"])).ok);
  assert(!validatePdf(enc("<html>")).ok);
  assert(validateArtwork(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).ok);
  assert(!validateArtwork(enc("MZ executable")).ok);
});

Deno.test("order numbers are human-readable", () => {
  assert(/^UC-\d{6}-[2-9A-HJ-NP-Z]{5}$/.test(generateOrderNumber()));
});
