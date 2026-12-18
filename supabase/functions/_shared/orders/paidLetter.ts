// Reserved for a future verified live webhook worker. Never accept evidence from a browser.
// Supply the signed Checkout event, its expanded intent's latest charge and the persisted order.
type Order = {
  id: string; order_number: string; is_test: boolean; contact_email: string;
  product_name: string; quantity: number; total_amount: number;
};
type Evidence = {
  event: { type: string; livemode: boolean; data: { object: {
    id: string; livemode: boolean; mode: string; payment_status: string; payment_intent: string;
    currency: string; amount_total: number;
  } } };
  payment: { design_order_id: string; environment: string; status: string;
    stripe_session_id: string; stripe_payment_intent_id: string; amount_minor: number; currency: string };
  charge: { livemode: boolean; payment_intent: string; captured: boolean; status: string;
    payment_method_details: { type: string }; amount_captured: number; currency: string;
    amount_refunded: number; created: number };
};

const escape = (s:string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

export function paidLetter(order:Order, { event, payment, charge }:Evidence) {
  const session = event.data.object;
  const amount = Math.round(order.total_amount * 100);
  if (order.is_test !== false || !order.id || !/^UC-[A-Z0-9-]+$/.test(order.order_number) ||
    !['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type) ||
    event.livemode !== true || session.livemode !== true || charge.livemode !== true ||
    session.mode !== 'payment' || session.payment_status !== 'paid' || !session.id.startsWith('cs_live_') ||
    payment.environment !== 'live' || payment.status !== 'paid' || payment.design_order_id !== order.id ||
    payment.stripe_session_id !== session.id || !session.payment_intent?.startsWith('pi_') ||
    session.payment_intent !== payment.stripe_payment_intent_id || charge.payment_intent !== session.payment_intent ||
    charge.captured !== true || charge.status !== 'succeeded' || charge.payment_method_details?.type !== 'card' ||
    charge.amount_refunded !== 0 || !Number.isSafeInteger(amount) || amount <= 0 ||
    [payment.amount_minor,session.amount_total,charge.amount_captured].some(v=>v!==amount) ||
    [session.currency,payment.currency,charge.currency].some(v=>v!=='aed')) return null;

  const number = order.order_number;
  const date = new Date(charge.created*1000).toLocaleDateString('en-GB',{timeZone:'Asia/Dubai',dateStyle:'long'});
  const total = 'AED '+(amount/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
  const site = 'https://uniformconnectuae.com';
  const rows = [
    ['Order number',number],['Garment',order.product_name],['Quantity',String(order.quantity)],
    ['Payment date',date],['Payment reference',session.payment_intent],['Amount paid',total],
  ].map(([label,value])=>`<tr><td style="padding:12px 0;border-bottom:1px solid #e2e8f0;color:#475569">${label}</td>
    <td align="right" style="width:56%;padding:12px 0;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere"><b>${escape(value)}</b></td></tr>`).join('');
  return {
    subject: `Thank you for your order! · ${number} · UniformConnect`,
    to:[order.contact_email],replyTo:'info@uniformconnectuae.com',
    idempotencyKey:'design-paid-'+order.id,
    html:`<!doctype html><html lang="en"><body style="margin:0;background:#f2f5f8;font:16px/1.55 Arial,sans-serif;color:#132137">
    <div style="display:none;max-height:0;overflow:hidden">Payment received for ${number}. Production is expected to take 4–6 weeks.</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px">
    <table role="presentation" width="100%" bgcolor="#ffffff" cellspacing="0" cellpadding="0" style="max-width:600px;border-top:5px solid #ef4343">
    <tr><td style="padding:24px 7%;border-bottom:1px solid #e2e8f0">
    <img height="48" style="display:block;max-width:100%;font-size:22px;font-weight:bold" alt="UniformConnect" src="${site}/lovable-uploads/7b06a816-98dc-4284-9f22-f5f23c2e2494.png"></td></tr>
    <tr><td style="padding:30px 7%">
    <b style="font-size:12px;letter-spacing:2px;color:#086791">PAYMENT RECEIVED</b>
    <h1 style="font-size:30px;line-height:1.15;margin:12px 0 18px">Thank you for your order!</h1>
    <p>We’ve received your payment of <b>${total}</b> for order <b>${number}</b>.</p>
    <p>Our team will now prepare your design for production. We expect to finish making your garments in <b>4–6 weeks</b>. Delivery time is separate.</p>
    <table width="100%" cellspacing="0" cellpadding="0" style="font-size:14px;line-height:1.45">${rows}</table>
    <p style="margin:28px 0"><a href="${site}/account/orders/${encodeURIComponent(order.id)}" style="display:inline-block;background:#132137;color:#fff;padding:13px 22px;border-radius:6px;text-decoration:none;font-weight:bold">Track your order →</a></p>
    <p>Questions about your order? Reply to this email and include <b>${number}</b> so we can help.</p>
    <b>The UniformConnect team</b></td></tr>
    <tr><td bgcolor="#132137" style="padding:20px 7%;border-top:3px solid #1ca0f2;color:white;font-size:13px">UniformConnect UAE &nbsp; · &nbsp; <a style="color:white" href="${site}">uniformconnectuae.com</a></td></tr>
    </table></td></tr></table></body></html>`,
  };
}

