// submit-design-order: the only public write path for Design Lab orders.
// Order of work: validate -> store files -> save the order row -> send emails.
// The order is saved before any email is attempted, so an email failure never loses an order.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import {
  CONTENT_TYPES,
  escapeHtml,
  generateOrderNumber,
  MAX_ARTWORK_BYTES,
  MAX_ARTWORK_FILES,
  MAX_CSV_BYTES,
  MAX_PDF_BYTES,
  safeFileName,
  validateArtwork,
  validateCsv,
  validateOrderPayload,
  validatePdf,
} from "./validation.ts";

const BUCKET = "design-orders";
const ADMIN_RECIPIENTS = ["premparsram@gmail.com", "info@uniformconnectuae.com"];
const SIGNED_LINK_SECONDS = 60 * 60 * 24 * 7;
const MAX_REQUEST_BYTES = MAX_CSV_BYTES + MAX_PDF_BYTES + MAX_ARTWORK_FILES * MAX_ARTWORK_BYTES + 1024 * 1024;
const PENDING_GRACE_MS = 2 * 60 * 1000;

type NotificationStatus = "pending" | "sent" | "admin_failed" | "customer_failed" | "failed";

type OrderRow = {
  id: string;
  order_number: string;
  status: string;
  school_or_company_name: string;
  contact_email: string;
  phone: string;
  delivery_area: string;
  product_code: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  customization_row_count: number;
  csv_path: string | null;
  pdf_path: string | null;
  artwork_paths: string[];
  notification_status: NotificationStatus;
  notification_error: string | null;
  created_at: string;
  updated_at: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const invalid = (fields: Record<string, string>) =>
  json({ success: false, error: "validation_failed", message: Object.values(fields)[0], fields }, 400);

const retryable = (message: string) => json({ success: false, error: "temporary_failure", retryable: true, message }, 500);

const money = (n: number) => `AED ${Number(n).toLocaleString("en-AE")}`;

function notificationMessage(status: NotificationStatus): string {
  switch (status) {
    case "sent":
      return "Your order is saved and a confirmation email is on its way.";
    case "customer_failed":
      return "Your order is saved and our team has been notified, but we could not send your confirmation email. Please keep your order number.";
    case "pending":
      return "Your order is saved. Confirmation emails are being sent.";
    default:
      return "Your order is saved, but the notification email could not be sent. Please keep your order number and contact us to confirm.";
  }
}

const orderResponse = (row: OrderRow, duplicate: boolean) =>
  json({
    success: true,
    duplicate,
    order_id: row.id,
    order_number: row.order_number,
    status: row.status,
    notification_status: row.notification_status,
    message: notificationMessage(row.notification_status),
  });

async function sendEmail(args: { to: string[]; subject: string; html: string; replyTo?: string }): Promise<string | null> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return "RESEND_API_KEY is not configured";
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "no-reply@uniformconnectuae.com";
  const fromName = Deno.env.get("RESEND_FROM_NAME") || "UniformConnect";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: args.to,
        subject: args.subject,
        html: args.html,
        ...(args.replyTo ? { reply_to: [args.replyTo] } : {}),
      }),
    });
    if (res.ok) return null;
    return `Resend ${res.status}: ${(await res.text()).slice(0, 300)}`;
  } catch (err) {
    return `Resend request failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

const rowHtml = (label: string, value: string) =>
  `<tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${escapeHtml(label)}</td><td style="padding:8px;border:1px solid #ddd;">${value}</td></tr>`;

function summaryTable(row: OrderRow, withContact: boolean): string {
  const rows = [
    rowHtml("Order number", escapeHtml(row.order_number)),
    rowHtml("School / company", escapeHtml(row.school_or_company_name)),
    ...(withContact ? [rowHtml("Email", escapeHtml(row.contact_email)), rowHtml("Phone", escapeHtml(row.phone))] : []),
    rowHtml("Delivery area", escapeHtml(row.delivery_area)),
    rowHtml("Product", `${escapeHtml(row.product_code)} – ${escapeHtml(row.product_name)}`),
    rowHtml("Quantity", escapeHtml(row.quantity)),
    rowHtml("Price per piece", escapeHtml(money(row.unit_price))),
    rowHtml("Total estimate", escapeHtml(money(row.total_amount))),
    rowHtml("Customization rows", escapeHtml(row.customization_row_count)),
  ];
  return `<table style="border-collapse:collapse;width:100%;max-width:600px;">${rows.join("")}</table>`;
}

async function signedLinks(admin: SupabaseClient, row: OrderRow): Promise<string> {
  const files: [string, string][] = [];
  if (row.pdf_path) files.push(["Production PDF (four views)", row.pdf_path]);
  if (row.csv_path) files.push(["Customization CSV", row.csv_path]);
  (row.artwork_paths ?? []).forEach((path, i) => files.push([`Artwork ${i + 1}`, path]));
  if (files.length === 0) return "<p>No files were attached to this order.</p>";
  const items: string[] = [];
  for (const [label, path] of files) {
    const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(path, SIGNED_LINK_SECONDS);
    items.push(
      error || !data?.signedUrl
        ? `<li>${escapeHtml(label)}: link unavailable (stored at ${escapeHtml(path)})</li>`
        : `<li><a href="${escapeHtml(data.signedUrl)}">${escapeHtml(label)}</a></li>`,
    );
  }
  return `<h3>Files</h3><ul>${items.join("")}</ul><p style="color:#666;font-size:12px;">These private links expire in 7 days. The files stay stored under order ${escapeHtml(row.id)}.</p>`;
}

/** Sends whichever emails are still owed for this order and records the outcome on the row. */
async function notify(admin: SupabaseClient, row: OrderRow, previous: NotificationStatus): Promise<OrderRow> {
  const needAdmin = previous !== "customer_failed";
  const needCustomer = previous !== "admin_failed";
  const errors: string[] = [];
  let adminFailed = false;
  let customerFailed = false;

  if (needAdmin) {
    const err = await sendEmail({
      to: ADMIN_RECIPIENTS,
      replyTo: row.contact_email,
      subject: `New Design Lab order ${row.order_number} – ${row.school_or_company_name}`,
      html: `<h1>New Design Lab order</h1>${summaryTable(row, true)}${await signedLinks(admin, row)}`,
    });
    if (err) {
      adminFailed = true;
      errors.push(`admin: ${err}`);
    }
  }
  if (needCustomer) {
    const err = await sendEmail({
      to: [row.contact_email],
      subject: `We received your UniformConnect order ${row.order_number}`,
      html: `<h1>Thank you for your order</h1><p>We have received your Design Lab order. Our team will confirm artwork, sizing and delivery with you before any payment is taken.</p>${summaryTable(row, false)}<p>Please quote <b>${escapeHtml(row.order_number)}</b> if you contact us.</p><p>UniformConnect</p>`,
    });
    if (err) {
      customerFailed = true;
      errors.push(`customer: ${err}`);
    }
  }

  const status: NotificationStatus = adminFailed && customerFailed ? "failed" : adminFailed ? "admin_failed" : customerFailed ? "customer_failed" : "sent";
  if (errors.length) console.error(`Order ${row.order_number} notification problem: ${errors.join(" | ")}`);
  const update = { notification_status: status, notification_error: errors.length ? errors.join(" | ").slice(0, 1000) : null, updated_at: new Date().toISOString() };
  const { error } = await admin.from("design_orders").update(update).eq("id", row.id);
  if (error) console.error(`Order ${row.order_number}: could not record notification status: ${error.message}`);
  return { ...row, ...update };
}

/** A repeat of an already-saved submission: never creates a second order, only finishes owed emails. */
async function handleExisting(admin: SupabaseClient, row: OrderRow): Promise<Response> {
  if (row.notification_status === "sent") return orderResponse(row, true);
  const stalePending = row.notification_status === "pending" && Date.now() - new Date(row.updated_at).getTime() > PENDING_GRACE_MS;
  if (row.notification_status === "pending" && !stalePending) return orderResponse(row, true);
  // Claim the retry so two repeats cannot both send.
  const { data: claimed } = await admin
    .from("design_orders")
    .update({ notification_status: "pending", updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("notification_status", row.notification_status)
    .eq("updated_at", row.updated_at)
    .select("id");
  if (!claimed || claimed.length === 0) return orderResponse(row, true);
  return orderResponse(await notify(admin, row, row.notification_status), true);
}

async function fileBytes(entry: FormDataEntryValue | null): Promise<{ bytes: Uint8Array; name: string } | null> {
  if (!(entry instanceof File) || entry.size === 0) return null;
  return { bytes: new Uint8Array(await entry.arrayBuffer()), name: entry.name };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "method_not_allowed", message: "Use POST." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      console.error("submit-design-order: Supabase environment is not configured");
      return retryable("Ordering is temporarily unavailable. Please try again shortly.");
    }

    if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
      return json({ success: false, error: "too_large", message: "The attached files are too large." }, 413);
    }
    if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
      return invalid({ payload: "Send the order as form data." });
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return invalid({ payload: "The order could not be read." });
    }

    const rawPayload = form.get("payload");
    if (typeof rawPayload !== "string" || rawPayload.length > 300_000) return invalid({ payload: "Order details are missing." });
    let parsedPayload: unknown;
    try {
      parsedPayload = JSON.parse(rawPayload);
    } catch {
      return invalid({ payload: "Order details are not valid." });
    }
    const validated = validateOrderPayload(parsedPayload);
    if (!validated.ok) return invalid(validated.errors);
    const order = validated.value;
    const orderId = order.submission_id;

    // Validate every file before anything is stored.
    const uploads: { path: string; bytes: Uint8Array; contentType: string }[] = [];
    let csvPath: string | null = null;
    let pdfPath: string | null = null;
    let rowCount = 0;
    const artworkPaths: string[] = [];

    const csv = await fileBytes(form.get("csv"));
    if (csv) {
      const res = validateCsv(csv.bytes);
      if (!res.ok) return invalid(res.errors);
      rowCount = res.value.rowCount;
      csvPath = `${orderId}/customization.csv`;
      uploads.push({ path: csvPath, bytes: res.value.bytes, contentType: "text/csv; charset=utf-8" });
    }

    const pdf = await fileBytes(form.get("pdf"));
    if (pdf) {
      const res = validatePdf(pdf.bytes);
      if (!res.ok) return invalid(res.errors);
      pdfPath = `${orderId}/production.pdf`;
      uploads.push({ path: pdfPath, bytes: pdf.bytes, contentType: "application/pdf" });
    }

    const artworkEntries = form.getAll("artwork");
    if (artworkEntries.length > MAX_ARTWORK_FILES) return invalid({ artwork: `You can attach at most ${MAX_ARTWORK_FILES} artwork files.` });
    for (const [index, entry] of artworkEntries.entries()) {
      const art = await fileBytes(entry);
      if (!art) continue;
      const res = validateArtwork(art.bytes);
      if (!res.ok) return invalid(res.errors);
      const ext = res.value === "jpeg" ? "jpg" : res.value;
      const base = safeFileName(art.name.replace(/\.[^.]*$/, ""), "artwork");
      const path = `${orderId}/artwork/${String(index + 1).padStart(2, "0")}-${base}.${ext}`;
      artworkPaths.push(path);
      uploads.push({ path, bytes: art.bytes, contentType: CONTENT_TYPES[res.value] });
    }

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    // Idempotency: the browser sends the same submission id on every retry of one checkout.
    const existing = await admin.from("design_orders").select("*").eq("id", orderId).maybeSingle();
    if (existing.error) {
      console.error(`submit-design-order lookup failed: ${existing.error.message}`);
      return retryable("We could not save your order. Nothing was lost — please try again.");
    }
    if (existing.data) return await handleExisting(admin, existing.data as OrderRow);

    for (const file of uploads) {
      const { error } = await admin.storage.from(BUCKET).upload(file.path, file.bytes, { contentType: file.contentType, upsert: true });
      if (error) {
        console.error(`submit-design-order upload failed for ${file.path}: ${error.message}`);
        await admin.storage.from(BUCKET).remove(uploads.map((u) => u.path));
        return retryable("We could not save your files. Nothing was lost — please try again.");
      }
    }

    let saved: OrderRow | null = null;
    for (let attempt = 0; attempt < 5 && !saved; attempt++) {
      const { data, error } = await admin
        .from("design_orders")
        .insert({
          id: orderId,
          order_number: generateOrderNumber(),
          status: "new",
          school_or_company_name: order.school_or_company_name,
          contact_email: order.contact_email,
          phone: order.phone,
          delivery_area: order.delivery_area,
          product_code: order.product_code,
          product_name: order.product_name,
          quantity: order.quantity,
          unit_price: order.unit_price,
          total_amount: order.total_amount,
          design_config: order.design_config,
          customization_row_count: rowCount,
          csv_path: csvPath,
          pdf_path: pdfPath,
          artwork_paths: artworkPaths,
          notification_status: "pending",
        })
        .select("*")
        .single();
      if (!error) {
        saved = data as OrderRow;
        break;
      }
      if (error.code === "23505") {
        // Either the same submission arrived twice at once, or the order number collided.
        const again = await admin.from("design_orders").select("*").eq("id", orderId).maybeSingle();
        if (again.data) return await handleExisting(admin, again.data as OrderRow);
        continue;
      }
      console.error(`submit-design-order insert failed: ${error.code} ${error.message}`);
      break;
    }
    if (!saved) {
      await admin.storage.from(BUCKET).remove(uploads.map((u) => u.path));
      return retryable("We could not save your order. Nothing was lost — please try again.");
    }

    return orderResponse(await notify(admin, saved, "pending"), false);
  } catch (err) {
    console.error("submit-design-order unexpected error:", err);
    return retryable("Something went wrong. Please try again.");
  }
});
