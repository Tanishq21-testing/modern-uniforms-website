import { paidLetter } from './paidLetter.ts';

Deno.test('Paid letter requires a matching captured live card payment',()=>{
  const o={id:'sample',order_number:'UC-261217-SAMPLE',is_test:false,contact_email:'sample@example.invalid',product_name:'Heavyweight Pullover Hoodie',quantity:25,total_amount:3000};
  const session={id:'cs_live_example',payment_intent:'pi_example',mode:'payment',payment_status:'paid',currency:'aed',amount_total:300000,livemode:true};
  const event={type:'checkout.session.completed',livemode:true,data:{object:session}};
  const charge={payment_intent:'pi_example',captured:true,status:'succeeded',payment_method_details:{type:'card'},amount_captured:300000,currency:'aed',amount_refunded:0,created:1797490822,livemode:true};
  const payment={status:'paid',environment:'live',design_order_id:o.id,stripe_session_id:session.id,stripe_payment_intent_id:'pi_example',currency:'aed',amount_minor:300000};
  const evidence={event,charge,payment};
  const letter=paidLetter(o,evidence);
  if(!letter || !letter.html.includes('4–6 weeks') || !letter.html.includes('AED 3,000.00')) throw Error('Missing receipt');
  if(paidLetter({...o,is_test:true},evidence) || paidLetter(o,{...evidence,event:{...event,livemode:false}}) ||
     paidLetter(o,{...evidence,payment:{...payment,design_order_id:'other'}})) throw Error('Invalid order');
  for(const change of [{captured:false},{amount_captured:0},{currency:'usd'},{amount_refunded:1},{payment_intent:'pi_other'},{payment_method_details:{type:'bank'}}]){
    if(paidLetter(o,{...evidence,charge:{...charge,...change}})) throw Error('Invalid charge');
  }
});
