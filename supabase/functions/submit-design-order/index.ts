import { roster } from "./roster.ts";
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
import { liveReady, paymentOperator } from "../_shared/payments/runtime.ts";
import { directToken, routeTestOrder, storefront, testInbox } from "../_shared/payments/sandbox.ts";
import { amountMinor, hashToken, checkoutConfigured } from "../_shared/payments/model.ts";
import { flushTestMail, type OrderRow, signedLinks, summaryTable } from "./notifications.ts";
import { ADMIN_RECIPIENTS, sendEmail } from "./email.ts";

const BUCKET = "design-orders";
const MAX_REQUEST_BYTES = MAX_CSV_BYTES + MAX_PDF_BYTES + MAX_ARTWORK_FILES * MAX_ARTWORK_BYTES + 1024 * 1024;
const PENDING_GRACE_MS = 2 * 60 * 1000;

type NotificationStatus = OrderRow["notification_status"];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Cache-Control": "no-store", "Content-Type": "application/json" } });

const invalid = (fields: Record<string, string>) =>
  json({ success: false, error: "validation_failed", message: Object.values(fields)[0], fields }, 400);

const retryable = (message: string) => json({ success: false, error: "temporary_failure", retryable: true, message }, 500);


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

const orderResponse = (row: OrderRow, duplicate: boolean, token: string | null = null) =>
  json({
    success: true,
    duplicate,
    // Present only when this order can be paid online straight away.
    ...(token ? { token } : {}),
    order_id: row.id,
    order_number: row.order_number,
    status: row.status,
    notification_status: row.notification_status,
    message: token ? "Your order is saved. Continue to secure payment to confirm it." : notificationMessage(row.notification_status),
  });

/** Sends whichever emails are still owed for this order and records the outcome on the row. */
async function notify(admin: SupabaseClient, row: OrderRow, previous: NotificationStatus, payOnline = false): Promise<OrderRow> {
  const needAdmin = previous !== "customer_failed";
  const needCustomer = previous !== "admin_failed" && (!!row.csv_path || row.customization_row_count > 0);
  const errors: string[] = [];
  let adminFailed = false;
  let customerFailed = false;

  if (needAdmin) {
    const err = await sendEmail({
      to: ADMIN_RECIPIENTS,
      replyTo: row.contact_email,
      subject: `New Design Lab order ${row.order_number} – ${row.school_or_company_name}`,
      html: `<h1>New Design Lab order</h1>${payOnline ? "<p><b>Online payment:</b> the customer was sent to secure card payment. You will get a separate email when the payment is confirmed.</p>" : ""}${summaryTable(row, true)}${await signedLinks(admin, row)}`,
    });
    if (err) {
      adminFailed = true;
      errors.push(`admin: ${err}`);
    }
  }
  if (needCustomer) {
    const err = await sendEmail({
      to: [row.contact_email],
      idempotencyKey: "uc-ack-" + row.id,
      subject: row.student_roster ? "Thank you for your order!" : `We received your UniformConnect order ${row.order_number}`,
      html: `<h1>Thank you for your order</h1><p>We have received your Design Lab order. ${row.student_roster ? "After design approval, each student will receive a payment invitation. Every student must pay before production can begin. Follow progress in My Orders." : payOnline ? "Complete your secure online payment to confirm it. Production starts once your payment is received, and we will email you a payment confirmation." : "Our team will confirm artwork, sizing and delivery with you before any payment is taken."}</p>${summaryTable(row, false)}<p>Please quote <b>${escapeHtml(row.order_number)}</b> if you contact us.</p><p>UniformConnect</p>`,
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
async function handleExisting(admin: SupabaseClient, row: OrderRow, token: string | null): Promise<Response> {
  if (row.is_test) return json({ message: "Submission conflict." }, 409);
  if (row.notification_status === "sent") return orderResponse(row, true, token);
  const stalePending = row.notification_status === "pending" && Date.now() - new Date(row.updated_at).getTime() > PENDING_GRACE_MS;
  if (row.notification_status === "pending" && !stalePending) return orderResponse(row, true, token);
  // Claim the retry so two repeats cannot both send.
  const { data: claimed } = await admin
    .from("design_orders")
    .update({ notification_status: "pending", updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("notification_status", row.notification_status)
    .eq("updated_at", row.updated_at)
    .select("id");
  if (!claimed || claimed.length === 0) return orderResponse(row, true, token);
  return orderResponse(await notify(admin, row, row.notification_status, !!token), true, token);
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

    // Unpublished clients cannot fall back to sending real mail. The separate
    // multipart field also makes a preview fail closed against the old function.
    const sandbox = !storefront(req.headers.get("origin"));
    const operator = sandbox ? await paymentOperator(req) : null;
    if (sandbox && !operator) return json({ message: "Use the authorized preview and sign in as a test operator." }, 403);
    if (sandbox) {
      await testInbox(Deno.env.get("UC_TEST_INBOX"));
      if (!checkoutConfigured(Deno.env.get("STRIPE_SECRET_KEY") ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "")) {
        return json({ message: "Sandbox credentials are unavailable." }, 503);
      }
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

    // Only a website version that can open Stripe asks for online payment.
    const wantsCheckout = form.get("checkout") === "hosted";
    const rawPayload = form.get(sandbox ? "sandbox_payload" : "payload");
    if (typeof rawPayload !== "string" || rawPayload.length > 300_000) return invalid({ payload: "Order details are missing." });
    let parsedPayload: unknown;
    try {
      parsedPayload = JSON.parse(rawPayload);
    } catch {
      return invalid({ payload: "Order details are not valid." });
    }
    const validated = validateOrderPayload(parsedPayload, !sandbox);
    if (!validated.ok) return invalid(validated.errors);
    const order = validated.value;
    const orderId = order.submission_id;
    let customerId: string | null = operator?.user.id ?? null;
    if (!sandbox) {
      // Never associate an order by its editable delivery email or a client-supplied UID.
      const jwt = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
      if (jwt && jwt !== req.headers.get('apikey')) {
        const auth = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
        const { data: { user }, error } = await auth.auth.getUser(jwt);
        if (error || !user?.email_confirmed_at || user.is_anonymous) return json({ message: 'Please verify your account and sign in.' }, 403);
        customerId = user.id;
      }
      // Older anonymous storefront submissions remain unclaimed.
      if (!customerId && order.design_config.pricing_version !== undefined) return json({ message: 'Please sign in.' }, 401);
    }

    // Separate object prefixes keep simultaneous retries from overwriting or
    // deleting the winning order's files.
    const prefix = (sandbox ? "test/" : "") + orderId + "/" + crypto.randomUUID();
    // Validate every file before anything is stored.
    const uploads: { path: string; bytes: Uint8Array; contentType: string }[] = [];
    let csvPath: string | null = null;
    let rowCount = 0;
    const artworkPaths: string[] = [];

    const csv = await fileBytes(form.get("csv"));
    if (csv) {
      const res = validateCsv(csv.bytes);
      if (!res.ok) return invalid(res.errors);
      rowCount = res.value.rowCount;
      csvPath = `${prefix}/customization.csv`;
      uploads.push({ path: csvPath, bytes: res.value.bytes, contentType: "text/csv; charset=utf-8" });
    }

    const split = order.design_config.student_payments === true;
    let students: ReturnType<typeof roster> | null = null;
    if (split) {
      if (!customerId || !csv || order.design_config.order_type !== 'customized' || order.design_config.pricing_version !== 2)
        return invalid({csv:"Sign in and attach a customized order CSV."});
      if (!sandbox && !liveReady()) return invalid({csv:"Student checkout is not open yet."});
      try { students = roster(new TextDecoder().decode(csv.bytes), order.quantity); }
      catch (err) { return invalid({csv:(err as Error).message}); }
    }
    const direct = !sandbox && !csv && order.design_config.order_type === 'standard' && customerId &&
      wantsCheckout && order.total_amount * 100 <= 99999999 && liveReady();
    if (!sandbox && order.design_config.pricing_version === 2 && !csv && !direct)
      return invalid({pricing:"Online checkout is currently unavailable. Please contact UniformConnect."});
    if (direct) {
      try { routeTestOrder(order.design_config,0,form.getAll("artwork").length,order.quantity,order.total_amount); }
      catch { return invalid({design_config:"Check your design and uploaded files."}); }
    }
    // Every order must arrive with its production PDF; an order without one is never saved.
    const pdf = await fileBytes(form.get("pdf"));
    if (!pdf) return invalid({ pdf: "The production PDF is missing. Please try again." });
    const pdfCheck = validatePdf(pdf.bytes);
    if (!pdfCheck.ok) return invalid(pdfCheck.errors);
    const pdfPath = `${prefix}/production.pdf`;
    uploads.push({ path: pdfPath, bytes: pdf.bytes, contentType: "application/pdf" });

    const artworkEntries = form.getAll("artwork");
    if (artworkEntries.length > MAX_ARTWORK_FILES) return invalid({ artwork: `You can attach at most ${MAX_ARTWORK_FILES} artwork files.` });
    for (const [index, entry] of artworkEntries.entries()) {
      const art = await fileBytes(entry);
      if (!art) continue;
      const res = validateArtwork(art.bytes);
      if (!res.ok) return invalid(res.errors);
      const ext = res.value === "jpeg" ? "jpg" : res.value;
      const base = safeFileName(art.name.replace(/\.[^.]*$/, ""), "artwork");
      const path = `${prefix}/artwork/${String(index + 1).padStart(2, "0")}-${base}.${ext}`;
      artworkPaths.push(path);
      uploads.push({ path, bytes: art.bytes, contentType: CONTENT_TYPES[res.value] });
    }

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    let token: string | null = null;
    let fingerprint: string | null = null;
    if (operator) {
      try {
        const route = routeTestOrder(order.design_config, rowCount, artworkPaths.length, order.quantity, order.total_amount);
        if (route === "direct") token = await directToken(operator.user.id, orderId, serviceKey);
      } catch (error) {
        return invalid({ design_config: (error as Error).message });
      }
      // The generated PDF contains timestamps. Bind retries to the canonical
      // design, contact details, CSV and artwork bytes instead.
      const hashes = await Promise.all(uploads.filter(f => f.path !== pdfPath)
        .map(async f => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(f.bytes))))));
      fingerprint = await hashToken(JSON.stringify([order, hashes]));
    }
    // Live website only. A signed-in customer's standard order gets one private payment link once
    // live checkout is switched on. Orders with a customization list, very large totals and
    // older website versions keep the manual flow: the team approves before any payment link exists.
    const livePaymentToken = async (row: OrderRow): Promise<string | null> => {
      if (sandbox || !wantsCheckout || !customerId || !liveReady()) return null;
      if (row.customization_row_count !== 0 || row.csv_path || Number(row.total_amount) !== order.total_amount) return null;
      try {
        if (routeTestOrder(order.design_config, rowCount, artworkPaths.length, order.quantity, order.total_amount) !== "direct") return null;
        const live = await directToken(customerId, row.id, serviceKey!, "uc-live-checkout/v1/");
        const tokenHash = await hashToken(live);
        // A retry of the same order gets the same link back, never a second payment.
        const known = await admin.from("order_payments").select("status,environment").eq("token_hash", tokenHash).maybeSingle();
        if (known.error) return null;
        if (known.data) return known.data.environment === "live" && ["approved", "pending"].includes(known.data.status) ? live : null;
        if (!["new", "awaiting_payment"].includes(row.status)) return null;
        const created = await admin.from("order_payments").insert({
          design_order_id: row.id, order_number: row.order_number, order_kind: "group",
          amount_minor: amountMinor(row.total_amount), approval_source: "direct", environment: "live", token_hash: tokenHash,
        });
        if (created.error) {
          console.error(`Order ${row.order_number}: no online payment link (${created.error.code})`);
          return null;
        }
        return live;
      } catch {
        return null;
      }
    };
    async function finish(row: OrderRow, duplicate: boolean) {
      if (!operator && (row.is_test || (row.customer_id ?? null) !== customerId)) {
        return json({ message: 'Order unavailable.' }, 409);
      }
      if (!operator) {
        const pay = row.student_roster ? null : await livePaymentToken(row);
        if (row.checkout_draft || pay) {
          if (!pay) return retryable("Checkout unavailable or already paid. Check My Orders before retrying.");
          return orderResponse(row, duplicate, pay);
        }
        return duplicate ? handleExisting(admin, row, pay) : orderResponse(await notify(admin, row, "pending", !!pay), false, pay);
      }
      if (!row.is_test || row.test_owner !== operator.user.id || row.test_fingerprint !== fingerprint ||
          row.direct_token_hash !== (token ? await hashToken(token) : null)) {
        return json({ message: "The saved order differs from this submission. Check the order before continuing." }, 409);
      }
      try {
        await flushTestMail(admin, row.id);
      } catch {
        return retryable("Test order " + row.order_number + " saved. Email delivery is pending. Retry this same order.");
      }
      return json({ success: true, duplicate, order_number: row.order_number, order_id: row.id,
        status: row.status, test: true, token,
        message: token ? "Test order saved. Continue to Stripe." : "Test order saved for manual review." });
    }

    // Idempotency: the browser sends the same submission id on every retry of one checkout.
    const existing = await admin.from("design_orders").select("*").eq("id", orderId).maybeSingle();
    if (existing.error) {
      console.error(`submit-design-order lookup failed: ${existing.error.message}`);
      return retryable("We could not save your order. Nothing was lost — please try again.");
    }
    if (existing.data) return await finish(existing.data as OrderRow, true);

    for (const file of uploads) {
      const { error } = await admin.storage.from(BUCKET).upload(file.path, file.bytes, { contentType: file.contentType, upsert: false });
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
          student_roster: students, checkout_draft: !!direct,
          customer_id: customerId,
          order_number: (sandbox ? "TEST-" : "") + generateOrderNumber(),
          status: sandbox ? (token ? "test_awaiting_payment" : "test_review") : "new",
          ...(operator ? { is_test: true, test_owner: operator.user.id, test_fingerprint: fingerprint,
            direct_token_hash: token ? await hashToken(token) : null } : {}),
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
        if (again.data) {
          await admin.storage.from(BUCKET).remove(uploads.map(u => u.path));
          return await finish(again.data as OrderRow, true);
        }
        continue;
      }
      console.error(`submit-design-order insert failed: ${error.code} ${error.message}`);
      break;
    }
    if (!saved) {
      await admin.storage.from(BUCKET).remove(uploads.map((u) => u.path));
      return retryable("We could not save your order. Nothing was lost — please try again.");
    }

    return await finish(saved, false);
  } catch (err) {
    console.error("submit-design-order unexpected error:", err);
    return retryable("Something went wrong. Please try again.");
  }
});

