import { adminClient, json, liveReady, modeOf, operatorFor, stripeFor } from '../_shared/payments/runtime.ts';
import { PREVIEW, testInbox } from '../_shared/payments/sandbox.ts';
import { sendEmail } from '../_shared/orders/email.ts';
import { escapeHtml } from '../_shared/orders/html.ts';

export async function studentAction(req:Request, email:string, action:'invite'|'pay', id:string) {
  const mode=modeOf(req);
  if (!mode || (mode==='live' && !liveReady())) return json({error:'Checkout unavailable'},409);
  const test=mode==='sandbox';
  const db=adminClient();
  const site=test ? PREVIEW : req.headers.get('origin')!;
  const columns='id,email,amount,session_id,attempt,order_id,design_orders!inner(product_name,order_number,is_test)';
  if(action==='invite'){
    const operator=await operatorFor(req);
    if(!operator) return json({error:'Access denied'},403);
    const detail=await db.rpc('order_portal',{p_actor:operator.user.id,p_admin:true,p_order:id});
    if(detail.error || !detail.data?.stages?.approved || detail.data.stages.cancelled || detail.data.is_test!==test)
      return json({error:'Review required'},409);
    const batch=await db.from('student_dues').select('id,email,amount').eq('order_id',id)
      .is('invited_at',null).is('paid_at',null).order('id').limit(10);
    if(batch.error) throw batch.error;
    for(const due of batch.data){
      const error=await sendEmail({
        to:[test ? await testInbox(Deno.env.get('UC_TEST_INBOX')) : due.email],
        idempotencyKey:'student-invite-'+due.id,
        subject:(test?'[Sandbox] ':'')+'Your UniformConnect garment is ready for payment',
        html:`<h2>${escapeHtml(detail.data.company)} · ${escapeHtml(detail.data.order_number)}</h2>
        <p>1 × ${escapeHtml(detail.data.product)} · AED ${(due.amount/100).toFixed(2)}</p>
        <p>Sign in or create an account using the email that received this invitation. Verify your email, then open My Orders to pay. Production starts once everyone has paid.</p>
        <p><a href="${site}/account">Open My Orders</a></p>`
      });
      if(error) throw Error('Invitation delivery paused');
      const saved=await db.from('student_dues').update({invited_at:new Date().toISOString()}).eq('id',due.id);
      if(saved.error) throw saved.error;
      await new Promise(resolve=>setTimeout(resolve,600));
    }
    return json({more:batch.data.length===10});
  }
  const result=await db.from('student_dues').select(columns).eq('id',id).eq('email',email.toLowerCase()).is('paid_at',null).single();
  const due=result.data as unknown as null | {design_orders:{is_test:boolean;product_name:string;order_number:string};email:string;order_id:string;amount:number;attempt:number;session_id:string|null};
  if(!due || due.design_orders.is_test!==test) return json({error:'Unavailable'},403);
  const access=await db.rpc('student_open',{target:due.order_id});
  if(access.error || access.data!==true) return json({error:'Approval required'},403);
  const stripe=stripeFor(mode);
  let attempt=due.attempt;
  if(due.session_id){
    const prior=await stripe.checkout.sessions.retrieve(due.session_id);
    if(prior.status==='open' && prior.url) return json({url:prior.url});
    if(prior.status!=='expired') return json({error:'Awaiting confirmation'},409);
    attempt++;
  }
  // A stable key collapses simultaneous clicks. Only replace an expired Stripe session.
  const session=await stripe.checkout.sessions.create({
    mode:'payment',payment_method_types:['card'],client_reference_id:id,
    metadata:{student_due:id,order_id:due.order_id},customer_email:test ? await testInbox(Deno.env.get('UC_TEST_INBOX')) : due.email,
    line_items:[{quantity:1,price_data:{currency:'aed',unit_amount:due.amount,
      product_data:{name:due.design_orders.product_name+' · '+due.design_orders.order_number}}}],
    success_url:site+'/account',cancel_url:site+'/account'
  },{idempotencyKey:'student-'+id+'-'+attempt});
  if(!session.url || session.livemode===test || session.amount_total!==due.amount || session.currency!=='aed')
    throw Error('Unexpected checkout');
  let update=db.from('student_dues').update({session_id:session.id,attempt}).eq('id',id).is('paid_at',null);
  update=due.session_id ? update.eq('session_id',due.session_id) : update.is('session_id',null);
  const saved=await update.select('id').single();
  if(saved.error) return json({error:'Refresh checkout'},409);
  return json({url:session.url});
}
