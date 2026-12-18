import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { escapeHtml } from "./html.ts";
import { sendEmail } from "./email.ts";
import { canRetry, testInbox } from "../payments/sandbox.ts";

const BUCKET = "design-orders";
const SIGNED_LINK_SECONDS = 60 * 60 * 24 * 7;
const money = (n: number) => `AED ${Number(n).toLocaleString("en-AE")}`;

type NotificationStatus = "pending" | "sent" | "admin_failed" | "customer_failed" | "failed";

export type OrderRow = {
  student_roster?: unknown;
  checkout_draft?: boolean;
  customer_id?: string | null;
  id: string;
  is_test: boolean;
  test_owner: string | null;
  test_fingerprint: string | null;
  direct_token_hash: string | null;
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

const rowHtml = (label: string, value: string) =>
  `<tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${escapeHtml(label)}</td><td style="padding:8px;border:1px solid #ddd;">${value}</td></tr>`;

export function summaryTable(row: OrderRow, withContact: boolean): string {
  const rows = [
    rowHtml("Order number", escapeHtml(row.order_number)),
    rowHtml("School / company", escapeHtml(row.school_or_company_name)),
    ...(withContact ? [rowHtml("Email", escapeHtml(row.contact_email)), rowHtml("Phone", escapeHtml(row.phone))] : []),
    rowHtml("Delivery area", escapeHtml(row.delivery_area)),
    rowHtml("Product", `${escapeHtml(row.product_code)} – ${escapeHtml(row.product_name)}`),
    rowHtml("Quantity", escapeHtml(row.quantity)),
    rowHtml("Price per piece", escapeHtml(money(row.unit_price))),
    rowHtml(row.is_test ? "Test total" : "Total estimate", escapeHtml(money(row.total_amount))),
    rowHtml("Customization rows", escapeHtml(row.customization_row_count)),
  ];
  return `<table style="border-collapse:collapse;width:100%;max-width:600px;">${rows.join("")}</table>`;
}

export async function signedLinks(admin: SupabaseClient, row: OrderRow): Promise<string> {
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


type Kind = "received" | "internal" | "paid";
type Body = { subject: string; html: string };
type Job = { kind: Kind; payment_id: string | null; body: Body | null; first_attempt: string | null };

function branded(title: string, content: string): Body {
  return {
    subject: "[TEST] UniformConnect · " + title,
    html: `<div style="max-width:600px;margin:auto;font:16px/1.55 Arial,sans-serif;color:#132137">
      <div style="background:#132137;color:white;padding:22px;font-size:22px"><b>UniformConnect</b></div>
      <p style="background:#fff2cb;padding:12px"><b>TEST ONLY · No real payment, production or delivery</b></p>
      <h2>${escapeHtml(title)}</h2>${content}
      <p style="color:#667085">UniformConnect UAE · Design Lab</p></div>`,
  };
}

async function render(admin: SupabaseClient, row: OrderRow, job: Job): Promise<Body> {
  if (job.kind === "internal") {
    return branded("Internal order copy · " + row.order_number,
      `<p>Sandbox only. Do not manufacture. Order ID ${escapeHtml(row.id)}</p>${summaryTable(row, true)}${await signedLinks(admin, row)}`);
  }
  if (job.kind === "received") {
    const state = row.direct_token_hash ? "Awaiting payment" : "Awaiting manual review";
    return branded("Thank you for your order · " + row.order_number,
      `<p>We saved your Design Lab order. Payment status when saved <b>${state}</b>.</p>${summaryTable(row, false)}`);
  }
  const { data: p, error } = await admin.from("order_payments")
    .select("amount_minor,stripe_payment_intent_id,paid_at")
    .eq("id", job.payment_id).eq("design_order_id", row.id).eq("currency", "aed")
    .eq("environment", "sandbox").eq("status", "paid").single();
  if (error || row.status !== "test_paid" || !p?.paid_at || !p.stripe_payment_intent_id ||
    Number(p.amount_minor) !== Number(row.total_amount) * 100) throw new Error("Payment evidence required");
  const date = new Date(p.paid_at).toISOString().slice(0, 19).replace("T", " ");
  return branded("Thank you for your order! · " + row.order_number,
    `<p>We received your test payment of <b>AED ${(Number(p.amount_minor) / 100).toFixed(2)}</b>.</p>
    <p>Payment reference <b>${escapeHtml(p.stripe_payment_intent_id)}</b><br>Confirmed ${date} UTC</p>
    <p>Keep this reference for your records. Your test is complete. No further action is needed.</p>`);
}

// Each recipient gets one immutable message. Compare-and-set the first rendering,
// then let Resend deduplicate simultaneous workers and lost responses by key.
export async function flushTestMail(admin: SupabaseClient, orderId: string) {
  const { data, error } = await admin.from("design_orders").select("*").eq("id", orderId).single();
  if (error || !data) throw new Error("Order unavailable");
  const row = data as OrderRow;
  if (!row.is_test) return;
  const jobs = await admin.from("design_test_mail").select("kind,payment_id,body,first_attempt")
    .eq("design_order_id", orderId).is("sent_at", null);
  if (jobs.error) throw jobs.error;
  const inbox = await testInbox(Deno.env.get("UC_TEST_INBOX"));
  for (const job of (jobs.data as Job[]).filter(j=>!row.direct_token_hash || j.kind==="paid").sort((a,b) => Number(a.kind === "paid") - Number(b.kind === "paid"))) {
    const match = { design_order_id: orderId, kind: job.kind };
    if (!job.body) {
      const frozen = await admin.from("design_test_mail")
        .update({ first_attempt: new Date().toISOString(), body: await render(admin, row, job) })
        .match(match).is("first_attempt", null).select("body,first_attempt").maybeSingle();
      if (frozen.error || !frozen.data) throw new Error("Mail in progress. Retry safely.");
      Object.assign(job, frozen.data);
    }
    if (!job.first_attempt || !job.body || !canRetry(job.first_attempt)) throw new Error("Reconcile delivery in Resend before retry");
    const failure = await sendEmail({
      subject: job.body.subject, html: job.body.html, to: [inbox],
      idempotencyKey: `uc-test/${orderId}/${job.kind}`,
    });
    if (failure) throw new Error("Sandbox email pending");
    const sent = await admin.from("design_test_mail").update({ sent_at: new Date().toISOString() })
      .match(match).is("sent_at", null);
    if (sent.error) throw sent.error;
  }
  if (row.notification_status !== "sent") {
    const updated = await admin.from("design_orders").update({ notification_status: "sent" }).eq("id", orderId).eq("is_test", true);
    if (updated.error) throw updated.error;
  }
}

