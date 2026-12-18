import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { ArrowUpRight, Check, RefreshCw, Package, Users, Factory, CircleDollarSign, ClipboardList, Truck, Clock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { liveSite } from '@/lib/testCheckout';

type Person = { id:string; email:string; name?:string; company?:string; phone?:string; verified:boolean; created_at:string };
type Due = {id:string;number:string;product:string;size:string;amount:number;paid?:string;test:boolean;stages:Partial<Record<Stage,string>>};
type Order = {
  paid_count?:number|null; student_payments?:string[]|null;
  id:string; order_number:string; created_at:string; is_test:boolean; owner_id:string|null;
  product:string; product_code:string; company:string; email:string; phone:string; delivery_area:string;
  amount:number; quantity:number; unit_price:number; rows_count:number; has_pdf:boolean;
  review:boolean; payment:string; paid_at?:string; reviewed_at?:string; requested_at?:string;
  reference?:string; stages:Partial<Record<Stage,string>>;
};
type Data = { dues?:Due[]; admin:boolean; orders:Order[]; people:Person[]; schools:{name:string;created_at:string}[] };
type Detail = Order & { roster?:{email:string;size:string;paid?:string;invited?:string;reference?:string}[]; pdf?:string; csv?:string; artwork:(string|null)[]; design:unknown; notes?:{body:string;at:string}[] };
const steps = {approved:'Design approved',production:'In production',quality:'Quality check',dispatched:'Dispatched',delivered:'Delivered',cancelled:'Cancelled'};
type Stage = keyof typeof steps;
const flow:Stage[] = ['production','quality','dispatched','delivered'];
const money = (n:number) => 'AED ' + n.toLocaleString('en-AE',{maximumFractionDigits:2});
const stamp = (s?:string) => s ? new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Dubai',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}) : '—';
const dateKey = (s:string) => new Date(new Date(s).getTime()+4*3600000).toISOString().slice(0,10);
const spent = (orders:Order[]) => orders.reduce((n,o)=>n+(o.paid_at ? Math.round(o.amount*100) : 0),0)/100;
const approval = (o:Order) => o.reviewed_at || o.stages.approved;
const waiting = (o:Order) => o.review && !approval(o) && !o.stages.cancelled;
function stage(o:Order) {
  if (o.stages.cancelled) return 'Cancelled';
  const last = [...flow].reverse().find(s=>o.stages[s]);
  return last ? steps[last] : waiting(o) ? 'Awaiting design approval' : o.paid_at ? 'Ready for production' : 'Awaiting payment';
}
async function request<T>(body:Record<string,unknown>):Promise<T> {
  let {data,error}=await supabase.functions.invoke('order-portal',{body});
  if (error?.context?.status===401) {
    const {error:refreshError}=await supabase.auth.refreshSession();
    if (!refreshError) ({data,error}=await supabase.functions.invoke('order-portal',{body}));
  }
  if (error || !data || data.error) throw new Error(error?.context?.status===401 ?
    'Your sign-in session could not be verified. Sign in again and retry.' : error?.context?.status===403 ?
    'Access denied. Check that you are signed in with the correct verified account.' :
    'Unable to load or update this record. Refresh to check its current status.');
  return data;
}
const selectClass='rounded-md border bg-white px-3 py-2 text-sm';
const action='text-brand-red font-semibold hover:underline';
function Summary({orders,people}:{orders:Order[];people:Person[]}) {
  const [period,setPeriod]=useState(30);
  const today=dateKey(new Date().toISOString());
  const cutoff=period ? new Date(Date.parse(today)-(period-1)*86400000).toISOString().slice(0,10) : '';
  const placed=orders.filter(o=>dateKey(o.created_at)>=cutoff);
  const paid=orders.flatMap(o=>o.paid_count!=null
    ? (o.student_payments??[]).map(at=>({at,amount:o.unit_price}))
    : o.paid_at ? [{at:o.paid_at,amount:o.amount}] : []).filter(p=>dateKey(p.at)>=cutoff);
  const series:Record<string,{day:string;Orders:number;Revenue:number}>={};
  const bucket=(s:string)=>{
    const day=dateKey(s).slice(0,period?10:7);
    return series[day]??={day,Orders:0,Revenue:0};
  };
  if (period) for(let i=0;i<period;i++) bucket(new Date(Date.parse(cutoff)+i*86400000).toISOString());
  placed.forEach(o=>bucket(o.created_at).Orders++);
  paid.forEach(o=>bucket(o.at).Revenue+=o.amount);
  const chart=Object.values(series).sort((a,b)=>a.day.localeCompare(b.day));
  const metrics = [
    ['Verified revenue',money(paid.reduce((sum,p)=>sum+Math.round(p.amount*100),0)/100),CircleDollarSign],
    ['Orders',placed.length,Package],
    ['Awaiting approval',placed.filter(waiting).length,ClipboardList],
    ['Awaiting payment',placed.filter(o=>!o.paid_at&&!waiting(o)&&!o.stages.cancelled).length,Clock],
    ['In production',placed.filter(o=>stage(o)==='In production').length,Factory],
    ['Completed',placed.filter(o=>o.stages.delivered).length,Truck],
    ['Registered customers · all time',people.length,Users],
  ] as const;
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-500">Orders by date received · Revenue by date paid</p>
      <select className={selectClass} aria-label="Date range" value={period} onChange={e=>setPeriod(+e.target.value)}>
        <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={0}>All time</option>
      </select>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {metrics.map(([label,value,Icon],i)=><Card key={label} className={'p-5 '+(i===0?'bg-slate-950 text-white sm:col-span-2':'')}>
        <div className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><Icon size={18} className={i?'text-brand-red':'text-rose-300'}/></div>
        <p className="mt-4 text-3xl font-bold tracking-tight">{value}</p>
      </Card>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">{['Revenue','Orders'].map(key=><Card key={key} className="min-w-0 p-5">
      <h2 className="mb-5 font-semibold">{key==='Revenue'?'Verified revenue (AED)':'Order volume'}</h2>
      {chart.length ? <ResponsiveContainer width="100%" height={210}><BarChart data={chart}>
        <CartesianGrid vertical={false} stroke="#eee"/><XAxis dataKey="day" tickFormatter={s=>period?s.slice(5):s} minTickGap={25} fontSize={11}/>
        <YAxis allowDecimals={false} width={54} fontSize={11}/><Tooltip/><Bar dataKey={key} fill={key==='Revenue'?'#d23438':'#233348'} radius={[4,4,0,0]}/>
      </BarChart></ResponsiveContainer> : <p>No activity yet.</p>}
    </Card>)}</div>
  </>;
}

function OrderPreview({id}:{id:string}) {
  const {user}=useAuth();
  const [show,toggle]=useState(false);
  const preview=useQuery({queryKey:['portal',user?.id,false,id],queryFn:()=>request<Detail>({admin:false,order:id}),
    enabled:show,staleTime:240000,gcTime:0,retry:false});
  return <div className="mt-2">
    <button className="text-sm font-medium underline" aria-expanded={show} onClick={()=>toggle(!show)}>{show?'Hide preview':'Preview design'}</button>
    {show && (preview.data?.pdf ? <iframe title="Design preview" src={preview.data.pdf+'#toolbar=0&view=FitH'} className="mt-2 h-80 w-full rounded border" referrerPolicy="no-referrer"/> :
      <p>{preview.isLoading?'Loading preview…':'Preview unavailable'}</p>)}
  </div>;
}

function Orders({orders,people,admin}:{orders:Order[];people:Person[];admin:boolean}) {
  const [q,search]=useState('');
  const [filter,setFilter]=useState('');
  const [payment,setPayment]=useState('');
  const names=new Map(people.map(p=>[p.id,p.name]));
  const rows=orders.filter(o=>(!filter||stage(o)===filter)&&(!payment||payment===o.payment)&&
    [o.id,o.order_number,o.company,o.product,o.email,names.get(o.owner_id)].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  const link=(o:Order)=>(admin?'/admin':'/account')+'/orders/'+o.id;
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <Input className="min-w-48 flex-1 bg-white" aria-label="Search orders" placeholder="Search order, customer or product" value={q} onChange={e=>search(e.target.value)}/>
      <select className={selectClass} aria-label="Stage" onChange={e=>setFilter(e.target.value)}><option value="">All stages</option>
        {[...new Set(orders.map(stage))].map(s=><option key={s}>{s}</option>)}</select>
      <select className={selectClass} aria-label="Payment" onChange={e=>setPayment(e.target.value)}><option value="">All payments</option>
        {[...new Set(orders.map(o=>o.payment))].map(s=><option key={s}>{s}</option>)}</select>
    </div>
    {!rows.length ? <Card className="p-8 text-center">No matching orders.</Card> : admin ?
      <Card className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-slate-100"><tr>{['Order / UAE date','Customer','Product','Total','Payment','Production'].map(x=><th key={x} className="p-4">{x}</th>)}</tr></thead>
        <tbody>{rows.map(o=><tr key={o.id} className="border-t hover:bg-slate-50">
          <td className="p-4 whitespace-nowrap"><Link className={action} to={link(o)}>{o.order_number}</Link><div>{stamp(o.created_at)}</div></td>
          <td className="p-4">{names.get(o.owner_id)||o.company}<div>{o.email}</div><small>{o.company}</small></td>
          <td className="p-4">{o.quantity} × {o.product}</td><td className="p-4 whitespace-nowrap">{money(o.amount)}</td>
          <td className="p-4 capitalize">{o.paid_count!=null?o.paid_count+'/'+o.quantity+' paid':o.payment}</td><td className="p-4">{stage(o)}</td>
        </tr>)}</tbody>
      </table></Card> : rows.map(o=><Card key={o.id} className="p-5">
        <div className="flex flex-wrap justify-between gap-3"><Link className={action} to={link(o)}>{o.order_number} ↗</Link><span>{stamp(o.created_at)}</span></div>
        <h2 className="mt-3 text-lg font-semibold">{o.quantity} × {o.product}</h2>
        <p>{money(o.amount)} · Payment {o.paid_count!=null?o.paid_count+'/'+o.quantity+' paid':o.payment} · {stage(o)}</p>
        <Link className={action} to={link(o)}>View design &amp; tracking</Link>
        {o.has_pdf && <OrderPreview id={o.id}/>}
      </Card>)}
  </div>;
}

function Customers({people,orders}:{people:Person[];orders:Order[]}) {
  const [q,search]=useState('');
  const [filter,set]=useState('');
  const rows=people.filter(p=>(!filter||(filter==='verified')===p.verified)&&
    [p.name,p.email,p.phone,p.company].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  return <>
    <div className="flex flex-wrap gap-3">
      <Input className="flex-1 min-w-48 bg-white" placeholder="Search name, email, phone or company" aria-label="Search customers" onChange={e=>search(e.target.value)}/>
      <select className={selectClass} aria-label="Customer filter" onChange={e=>set(e.target.value)}><option value="">All registrations</option><option value="verified">Verified</option><option value="pending">Unconfirmed</option></select>
    </div>
    <Card className="divide-y">{rows.map(p=><Link key={p.id} className="grid gap-2 p-4 hover:bg-slate-50 md:grid-cols-3" to={'/admin/customers/'+p.id}>
      <div><b>{p.name||p.email}</b><p>{p.email}</p></div><div>{p.company||'—'}<p>{p.phone}</p></div>
      <div>Joined {stamp(p.created_at)}<p className="text-sm text-slate-500">{p.verified?'Verified':'Unconfirmed'} · {orders.filter(o=>o.owner_id===p.id).length} orders ↗</p></div>
    </Link>)}{!rows.length&&<p className="p-6">No matching customers.</p>}</Card>
  </>;
}

function Tracking({o}:{o:Order}) {
  const timeline:[string,string?][]=[['Order received',o.created_at]];
  if(o.review) timeline.push(['Awaiting design approval',o.created_at],['Design approved',approval(o)]);
  timeline.push(['Awaiting payment',o.requested_at || (o.review ? approval(o) : o.created_at)],['Payment confirmed',o.paid_at]);
  for(const key of flow) timeline.push([steps[key],o.stages[key]]);
  if(o.stages.cancelled) timeline.push(['Cancelled',o.stages.cancelled]);
  return <Card className="p-6"><h2 className="mb-5 text-lg font-semibold">Order tracking</h2><ol>
    {timeline.filter(([,time])=>time||!o.stages.cancelled).map(([label,time])=><li key={label} className="relative ml-2 border-l pb-5 pl-6 last:border-transparent">
      <span className={'absolute -left-2 top-1 flex h-4 w-4 items-center justify-center rounded-full '+(time?'bg-emerald-700 text-white':'bg-slate-200')}>{time&&<Check size={12}/>}</span>
      <b className={time?'':'text-slate-500'}>{label}</b><p className="text-sm text-slate-500">{stamp(time)}</p>
    </li>)}
  </ol></Card>;
}

function StudentItem({due}:{due:Due}) {
  const pay=useMutation({mutationFn:async()=>{
    const {url}=await request<{url:string}>({student:'pay',id:due.id});
    if(new URL(url).origin!=='https://checkout.stripe.com') throw Error('Unable to verify checkout');
    window.location.assign(url);
  }});
  const current=[...flow].reverse().find(key=>due.stages[key]);
  return <Card className="space-y-3 p-5">
    <p className="text-sm text-slate-500">Group order · {due.number}</p>
    <h2 className="text-lg font-semibold">1 × {due.product} · Size {due.size}</h2>
    {due.paid ? <><p className="font-semibold text-emerald-700">{money(due.amount/100)} paid · {stamp(due.paid)}</p>
      <p>{current ? steps[current]+' · '+stamp(due.stages[current]) : 'Production begins once all students have paid.'}</p></> :
      <Button disabled={pay.isPending || due.test===liveSite} onClick={()=>pay.mutate()}>
        {pay.isPending ? 'Opening Stripe…' : 'Pay '+money(due.amount/100)+' with Stripe'}</Button>}
    {pay.error && <p role="alert">Refresh to check your payment. If you already paid, wait for Stripe confirmation.</p>}
  </Card>;
}

function Collection({o,admin}:{o:Detail;admin:boolean}) {
  const client=useQueryClient();
  const [unpaid,setUnpaid]=useState(false);
  const invite=useMutation({mutationFn:async()=>{
    let more=true;
    while(more){
      more=(await request<{more:boolean}>({student:'invite',id:o.id})).more;
      await client.invalidateQueries({queryKey:['portal']});
    }
  },onError:()=>client.invalidateQueries({queryKey:['portal']})});
  const paid=o.paid_count??0;
  const remaining=o.roster?.filter(r=>!r.invited&&!r.paid).length??0;
  return <Card className="space-y-3 p-5">
    <h2 className="font-semibold">Student payments · {paid} of {o.quantity} paid</h2>
    <progress className="w-full accent-emerald-700" value={paid} max={o.quantity}/>
    <p>{money(paid*o.unit_price)} received · {money((o.quantity-paid)*o.unit_price)} outstanding</p>
    {admin && !o.stages.cancelled && o.stages.approved && remaining>0 && <Button disabled={invite.isPending || o.is_test===liveSite}
      onClick={()=>{if(window.confirm('Send '+remaining+' payment invitations'+(o.is_test?' to the sandbox inbox':' to the listed students')+'?')) invite.mutate();}}>
      {invite.isPending?'Sending…':'Send '+remaining+' invitations'}</Button>}
    {invite.error && <p role="alert">Sending paused. Refresh and resume the remaining invitations.</p>}
    <label className="block"><input type="checkbox" checked={unpaid} onChange={e=>setUnpaid(e.target.checked)}/> Show unpaid only</label>
    <ul className="max-h-80 divide-y overflow-auto text-sm">{o.roster?.filter(r=>!unpaid||!r.paid).map(r=>
      <li key={r.email} className="flex flex-wrap justify-between gap-2 py-3">
        <span>{r.email} · {r.size}</span><span>{r.paid?'Paid · '+stamp(r.paid):r.invited?'Invited · '+stamp(r.invited):'Not invited'}</span>
        {r.reference && <small>{r.reference}</small>}
      </li>)}</ul>
  </Card>;
}

function Management({o}:{o:Detail}) {
  const client=useQueryClient();
  const [note,write]=useState('');
  const save=useMutation({
    mutationFn:(change:{stage?:Stage;note?:string})=>request({order:o.id,admin:true,...change}),
    onSuccess:async()=>{write('');await client.invalidateQueries({queryKey:['portal']});},
  });
  const closed=o.stages.delivered||o.stages.cancelled;
  const next=waiting(o) ? (o.is_test && o.paid_count==null ? undefined : 'approved') : flow.find(s=>!o.stages[s]);
  const active=['approved','pending'].includes(o.payment);
  return <Card className="space-y-4 p-5">
    <h2 className="font-semibold">{o.is_test?'Simulated tracking only · No fulfillment':'Manage fulfillment'}</h2>
    {!closed && <div className="flex flex-wrap gap-3">
      {o.paid_count==null && o.is_test !== liveSite && !active && !o.paid_at && <Button asChild><Link to={'/payments?design='+o.id}>Review &amp; approve payment</Link></Button>}
      {next && (next==='approved'||(!o.is_test && o.paid_count==null)||o.paid_at) && <Button disabled={save.isPending} onClick={()=>save.mutate({stage:next})}>Mark {steps[next].toLowerCase()}</Button>}
      {!active && !(o.paid_count!=null && approval(o)) && <Button variant="outline" disabled={save.isPending} onClick={()=>{
        if(window.confirm('Cancel tracking for '+o.order_number+'? This does not refund a payment.')) save.mutate({stage:'cancelled'});
      }}>Cancel order</Button>}
    </div>}
    {!closed && active && <p>Payment session active. Wait for Stripe confirmation or expiry.</p>}
    {!o.is_test && o.paid_count==null && !o.paid_at && <p>No verified payment. Updating fulfillment does not confirm payment.</p>}
    <h3 className="font-semibold">Private notes</h3>
    {o.notes?.map((n,i)=><div key={i} className="rounded bg-slate-50 p-3"><p className="whitespace-pre-wrap">{n.body}</p><small>{stamp(n.at)}</small></div>)}
    <textarea aria-label="Private admin note" placeholder="Only administrators can see this note" className="w-full rounded border p-3" maxLength={2000} value={note} onChange={e=>write(e.target.value)}/>
    <Button disabled={save.isPending||!note.trim()} onClick={()=>save.mutate({note:note.trim()})}>Add private note</Button>
    {save.error && <p role="alert">{save.error.message}</p>}
  </Card>;
}

function OrderPage({id,admin,uid,people}:{id:string;admin:boolean;uid:string;people:Person[]}) {
  const detail=useQuery({queryKey:['portal',uid,admin,id],queryFn:()=>request<Detail>({admin,order:id}),refetchInterval:30000,retry:false,gcTime:0});
  if(detail.error) return <p role="alert">{detail.error.message}</p>;
  const o=detail.data;
  if(!o) return <p>Loading order…</p>;
  return <>
    <Link className={action} to={admin?'/admin/orders':'/account'}>← All orders</Link>
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <div className="min-w-0 space-y-5">
        <Card className="space-y-2 p-5">
          <p className="text-sm font-semibold text-brand-red">{o.is_test?'SANDBOX · ':''}{o.order_number} · {stamp(o.created_at)}</p>
          <h2 className="text-2xl font-bold">{o.quantity} × {o.product}</h2>
          <p>{o.product_code} · {money(o.unit_price)} each · {money(o.amount)} total</p>
          <p>{people.find(p=>p.id===o.owner_id)?.name} · {o.company} · {o.email} · {o.phone} · {o.delivery_area}</p>
          <p>Payment <b>{o.payment}</b> {o.reference && <span>· {o.reference}</span>}</p>
          <p>{stage(o)} · {o.rows_count ? o.rows_count+' customizations' : 'Standard design'}</p>
          {admin && <small>Order ID {o.id}</small>}
        </Card>
        {o.roster && <Collection o={o} admin={admin}/>}
        <Card className="space-y-4 p-5">
          <h2 className="font-semibold">Design preview</h2>
          {o.pdf ? <>
            <a className={action} href={o.pdf} target="_blank" rel="noreferrer">Open four-view PDF ↗</a>
            <iframe className="w-full rounded border" height="520" title="Four-view production sheet" src={o.pdf+'#toolbar=0&view=FitH'} referrerPolicy="no-referrer"/>
          </> : <p>Preview unavailable. Refresh or contact UniformConnect.</p>}
          {admin && <div className="flex flex-wrap gap-4">
            {o.csv && <a className={action} href={o.csv} target="_blank" rel="noreferrer">Customization CSV ↗</a>}
            {o.artwork.map((url,i)=>url?<a className={action} key={i} href={url} target="_blank" rel="noreferrer">Artwork {i+1} ↗</a>:<span key={i}>Artwork unavailable</span>)}
          </div>}
          {admin && <details><summary className="cursor-pointer font-medium">Saved design details</summary><pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(o.design,null,2)}</pre></details>}
        </Card>
        {admin && <Management o={o}/>}
      </div>
      <div><Tracking o={o}/></div>
    </div>
  </>;
}

export default function Portal({admin=false}:{admin?:boolean}) {
  const {user,loading,signOut}=useAuth();
  const {section=admin?'overview':'orders',id}=useParams();
  const [environment,setEnvironment]=useState<'test'|'real'>();
  const sandbox=environment ? environment==='test' : window.location.hostname.endsWith('.lovable.app');
  const query=useQuery({queryKey:['portal',user?.id,admin],enabled:!!user,queryFn:()=>request<Data>({admin}),refetchInterval:30000,gcTime:0,retry:false});
  const client=useQueryClient();
  const root=admin?'/admin':'/account';
  const menus=admin ? [['overview','Overview'],['orders','Orders'],['customers','Customers'],['schools','School Partnerships']] :
    [['orders','My Orders'],['profile','My Profile']];
  const data=query.data;
  const orders=(data?.orders||[]).filter(o=>o.is_test===sandbox);
  const dues=(data?.dues||[]).filter(d=>d.test===sandbox);
  const people=(data?.people||[]).map(p=>{
    const recent=orders.find(o=>o.owner_id===p.id);
    return {...p,company:p.company||recent?.company,phone:p.phone||recent?.phone};
  });
  const person=people.find(p=>p.id===(admin?id:user?.id));
  const history=person?orders.filter(o=>o.owner_id===person.id):[];
  const detail=section==='orders' && !!id;
  return <main className="min-h-screen bg-slate-50 text-slate-900 [overflow-wrap:anywhere]">
    <header className="border-b bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
      <Link to="/" className="text-xl font-extrabold tracking-tight">Uniform<span className="text-brand-red">Connect</span></Link>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        {data?.admin && <Link className={action} to={admin?'/account':'/admin'}>{admin?'My account':'Admin'}</Link>}
        {!admin&&<Link to="/products">My Products</Link>}
        <Button asChild><Link to="/designlab">Start a design <ArrowUpRight size={16}/></Link></Button>
        {user&&<button onClick={()=>signOut()}>Sign out</button>}
      </div>
    </div></header>
    <div className="mx-auto max-w-7xl space-y-5 px-5 py-8">
      {loading ? <p>Checking session…</p> : !user ? <Link className={action} to="/auth">Sign in to continue</Link> :
        query.error ? <p role="alert">{query.error.message}</p> : !data ? <p>Loading records…</p> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="mb-2 text-xs font-bold uppercase tracking-widest text-brand-red">{admin?'Administration':'My account'} · UAE time</p>
            <h1 className="text-3xl font-bold tracking-tight">{detail?'Order details':menus.find(([key])=>key===section)?.[1]||'Dashboard'}</h1></div>
          <div className="flex items-center gap-3">
            {!detail && section!=='schools' && (admin||sandbox||data.orders.some(o=>o.is_test)||data.dues?.some(d=>d.test)) &&
              <select className={selectClass} aria-label="Order environment" value={sandbox?'test':'real'} onChange={e=>setEnvironment(e.target.value==='test'?'test':'real')}>
                <option value="real">Real orders</option><option value="test">Sandbox orders</option>
              </select>}
            <Button variant="outline" aria-label="Refresh records" onClick={()=>client.invalidateQueries({queryKey:['portal']})}><RefreshCw size={16}/></Button>
          </div>
        </div>
        <nav className="flex flex-wrap gap-2 border-b">{menus.map(([key,label])=><Link key={key} className={'border-b-2 px-3 py-3 text-sm font-semibold '+(section===key?'border-brand-red text-brand-red':'border-transparent text-slate-600')} to={root+'/'+key}>{label}</Link>)}</nav>
        {sandbox&&!detail&&section!=='schools'&&<p className="rounded-lg bg-amber-100 p-3 text-sm">Sandbox · Simulated amounts only. No manufacturing or delivery.</p>}
        {detail ? <OrderPage key={user.id+id+admin} uid={user.id} id={id} admin={admin} people={people}/> :
          admin && section==='overview' ? <Summary orders={orders} people={people}/> :
          section==='orders' ? <>
            {!admin && dues.map(d=><StudentItem key={d.id} due={d}/>)}
            {(admin||orders.length>0||!dues.length) && <Orders key={String(sandbox)} orders={orders} people={people} admin={admin}/>}
          </> :
          section==='customers' && admin && !id ? <Customers people={people} orders={orders}/> :
          (section==='profile'&&!admin || section==='customers'&&admin) && person ? <>
            <Card className="space-y-2 p-5"><h2 className="text-xl font-bold">{person.name||person.email}</h2>
              <p>{person.email} · {person.phone||'No phone on file'} · {person.company||'No company on file'}</p>
              <p>Joined {stamp(person.created_at)} · {person.verified?'Verified':'Unconfirmed'}</p>
              <p className="font-semibold">{money(spent(history))} paid · {history.length} orders</p>
            </Card>
            {admin&&<Orders key={person.id+String(sandbox)} orders={history} people={people} admin/>}
          </> : section==='schools' && admin ? <Card className="space-y-4 p-6">
            <h2 className="text-xl font-bold">School directory</h2>
            <div className="flex flex-wrap gap-4"><Link className={action} to="/schools/login">School sign-in ↗</Link>
              <Link className={action} to="/schools/fairgreen-portal-demo">Fairgreen demo ↗</Link></div>
            <p className="text-sm">The existing school portal uses its own school login.</p>
            {data.schools.map(s=><div key={s.name+s.created_at} className="flex justify-between border-t pt-3"><b>{s.name}</b><span>{stamp(s.created_at)}</span></div>)}
          </Card> : <p>Record unavailable.</p>}
      </>}
    </div>
  </main>;
}

