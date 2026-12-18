import { adminClient, json } from '../_shared/payments/runtime.ts';
import { testInbox } from '../_shared/payments/sandbox.ts';
import { sendEmail } from '../_shared/orders/email.ts';
import { escapeHtml } from '../_shared/orders/html.ts';
import type { SessionEvent } from '../_shared/payments/model.ts';

export async function studentWebhook(type:string,event:string,live:boolean,s:SessionEvent & {mode?:string}){
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(type) || s.payment_status!=='paid')
    return json({received:true});
  const id=s.metadata?.student_due;
  const pi=typeof s.payment_intent==='string'?s.payment_intent:s.payment_intent?.id;
  if(!id || s.mode!=='payment' || s.client_reference_id!==id || s.livemode!==live ||
    !s.id.startsWith(live?'cs_live_':'cs_test_') || s.currency!=='aed' || !pi?.startsWith('pi_'))
    return json({error:'Invalid session'},400);
  const db=adminClient();
  const result=await db.from('student_dues').select('email,amount,order_id,receipt_at,design_orders!inner(order_number)').eq('id',id).single();
  const row=result.data as unknown as null | {design_orders:{order_number:string};email:string;order_id:string;amount:number;receipt_at:string|null};
  if(!row || row.order_id!==s.metadata?.order_id || row.amount!==s.amount_total) return json({error:'Invalid reference'},400);
  const settled=await db.rpc('settle_student',{due:id,sid:s.id,amount_paid:s.amount_total,live,pi,evt:event});
  if(settled.error) throw settled.error;
  if(!row.receipt_at){
    const err=await sendEmail({to:[live?row.email:await testInbox(Deno.env.get('UC_TEST_INBOX'))],
      idempotencyKey:'student-paid-'+id,subject:(live?'':'[Sandbox] ')+'Thank you for your payment!',
      html:`<h1>Thank you for your payment!</h1><p>We received AED ${(row.amount/100).toFixed(2)} for your garment in order ${escapeHtml(row.design_orders.order_number)}.</p><p>Production starts once the whole group has paid. Follow progress in My Orders.</p><p>UniformConnect</p>`});
    if(err) throw Error('Receipt delivery pending');
    const saved=await db.from('student_dues').update({receipt_at:new Date().toISOString()}).eq('id',id);
    if(saved.error) throw saved.error;
  }
  return json({received:true});
}
