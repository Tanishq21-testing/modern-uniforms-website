// Emails for a confirmed live payment: the customer's payment letter and the team's notice.
// Called only by the signed Stripe webhook, after the payment is stored as paid.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type Stripe from "npm:stripe@18.5.0";
import { ADMIN_RECIPIENTS, type EmailArgs, sendEmail } from "./email.ts";
import { paidLetter } from "./paidLetter.ts";
import { escapeHtml } from "./html.ts";

type Evidence = Parameters<typeof paidLetter>[1];
type PaidOrder = Parameters<typeof paidLetter>[0] & { school_or_company_name: string; phone: string };

/** The two messages owed for a paid live order. The customer letter is null unless every proof of payment matches. */
export function livePaidMessages(order: PaidOrder, evidence: Evidence): { customer: EmailArgs | null; team: EmailArgs | null } {
  const customer = paidLetter(order, evidence);
  const { payment } = evidence;
  if (order.is_test || payment.environment !== "live" || payment.status !== "paid" || payment.design_order_id !== order.id) {
    return { customer: null, team: null };
  }
  const amount = `AED ${(Number(payment.amount_minor) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const line = (label: string, value: string) =>
    `<tr><td style="padding:8px;border:1px solid #ddd;font-weight:bold;">${label}</td><td style="padding:8px;border:1px solid #ddd;">${escapeHtml(value)}</td></tr>`;
  return {
    customer,
    team: {
      to: ADMIN_RECIPIENTS,
      replyTo: order.contact_email,
      idempotencyKey: "design-paid-team-" + order.id,
      subject: `Payment received · ${order.order_number} · ${amount}`,
      html: `<h1>Payment received</h1><p>Stripe confirmed a live card payment for this Design Lab order.</p>
        <table style="border-collapse:collapse;width:100%;max-width:600px;">${[
          line("Order number", order.order_number), line("School / company", order.school_or_company_name),
          line("Email", order.contact_email), line("Phone", order.phone),
          line("Product", `${order.quantity} × ${order.product_name}`), line("Amount paid", amount),
          line("Stripe reference", payment.stripe_payment_intent_id),
        ].join("")}</table>
        <p>${customer ? "The customer has been sent their payment confirmation." : "<b>The customer's payment confirmation was NOT sent automatically.</b> Please check this payment in Stripe and confirm with the customer."}</p>`,
    },
  };
}

/**
 * Sends whichever paid emails are still owed and records each one, so a repeated Stripe
 * delivery never sends a second copy. Throws when a send fails, so Stripe delivers again.
 */
export async function sendLivePaidMail(admin: SupabaseClient, stripe: Stripe, event: Stripe.Event, paymentId: string) {
  const { data: payment, error } = await admin.from("order_payments").select("*").eq("id", paymentId).single();
  if (error || !payment) throw new Error("Payment unavailable");
  if (payment.environment !== "live" || payment.status !== "paid" || !payment.design_order_id) return;
  if (payment.receipt_sent_at && payment.team_notified_at) return;
  const found = await admin.from("design_orders").select("*").eq("id", payment.design_order_id).single();
  if (found.error || !found.data) throw new Error("Order unavailable");
  const intent = await stripe.paymentIntents.retrieve(payment.stripe_payment_intent_id, { expand: ["latest_charge"] });
  const charge = intent.latest_charge;
  if (!charge || typeof charge === "string") throw new Error("Charge unavailable");
  const mail = livePaidMessages(found.data as PaidOrder, { event, payment, charge } as unknown as Evidence);
  const stamp = async (column: "receipt_sent_at" | "team_notified_at") => {
    const saved = await admin.from("order_payments").update({ [column]: new Date().toISOString() }).eq("id", paymentId).is(column, null);
    if (saved.error) throw saved.error;
  };
  if (!payment.receipt_sent_at) {
    if (!mail.customer) console.error(`Order ${payment.order_number}: payment letter withheld, payment evidence did not match`);
    else {
      const failure = await sendEmail(mail.customer);
      if (failure) throw new Error(`Customer payment letter: ${failure}`);
      await stamp("receipt_sent_at");
    }
  }
  if (!payment.team_notified_at && mail.team) {
    const failure = await sendEmail(mail.team);
    if (failure) throw new Error(`Team payment notice: ${failure}`);
    await stamp("team_notified_at");
  }
}
