import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { liveSite } from '@/lib/testCheckout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
interface Review { order: { id: string; order_number: string; total_amount: number; status: string }; amount_minor: number }
interface PaymentRow { id: string; order_number: string; amount_minor: number; status: string; stripe_payment_intent_id: string | null; live_test_id?: string | null }
async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('manage-order-payments', { body });
  if (error || data?.error) throw new Error(data?.error || 'Payment management is restricted to authorized operators, or is temporarily unavailable.');
  return data;
}
export default function Payments() {
  const { user, loading } = useAuth();
  const client = useQueryClient();
  const [source, setSource] = useState('design_orders');
  const [orderId, setOrderId] = useState(() => new URLSearchParams(window.location.search).get('design') || '');
  const [kind, setKind] = useState(orderId ? 'group' : 'individual');
  const [review, setReview] = useState<Review | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [testLink, setTestLink] = useState('');
  const [testError, setTestError] = useState('');
  const list = useQuery({ queryKey: ['managed-payments', user?.id], enabled: !!user, retry: false, queryFn: async () => await invoke({ action: 'list' }) as { payments: PaymentRow[]; checkout_ready?: boolean; internal_test_available?: boolean } });
  const liveTest = useMutation({ mutationFn: () => invoke({ action: 'live_test' }), onSuccess: data => {
    setTestLink(`/pay#${data.token}`); setTestError(''); client.invalidateQueries({ queryKey: ['managed-payments'] });
  }, onError: (e: Error) => setTestError(e.message) });
  const retryMail = useMutation({
    mutationFn: () => invoke({ action: 'retry_mail', order_id: orderId }),
    onError: () => setError('Check the test order ID and reconcile outstanding deliveries in Resend.'),
    onSuccess: () => setError(''),
  });
  const check = useMutation({ mutationFn: () => invoke({ action: 'review', source, order_id: orderId }), onSuccess: data => { setReview(data); setError(''); }, onError: (e: Error) => setError(e.message) });
  const approve = useMutation({ mutationFn: () => invoke({ action: 'approve', source, order_id: orderId, order_kind: kind, expected_amount_minor: review!.amount_minor }), onSuccess: data => {
    setLink(`${window.location.origin}/pay#${data.token}`); setReview(null); setError(''); client.invalidateQueries({ queryKey: ['managed-payments'] });
  }, onError: (e: Error) => setError(e.message) });
  const reset = () => { retryMail.reset(); setReview(null); setLink(''); setError(''); };
  const busy = retryMail.isPending || check.isPending || approve.isPending;
  return <main className="min-h-screen px-4 py-20 bg-background"><div className="mx-auto max-w-3xl space-y-6">
    <Link to="/" className="text-primary underline">Back to UniformConnect</Link>
    <h1 className="text-3xl font-bold">Order payments</h1>
    <p className="text-muted-foreground">{liveSite ? 'Live payments. Customers pay real money.' : 'Test mode only.'} Review an existing order and explicitly approve its full AED total before sending a payment link.</p>
    {loading ? <p>Checking sign-in…</p> : !user ? <p>Sign in with an authorized payment operator account. <Link to="/auth" className="underline">Sign in</Link></p> : list.isLoading ? <p>Checking payment access…</p> : list.error ? <p role="alert">{list.error.message}</p> : <>
      {liveSite && list.data?.checkout_ready === false && <p role="status" className="rounded border p-3">Live payments are not switched on yet. Orders can be reviewed, but no payment link can be created.</p>}
      {liveSite && (list.data?.internal_test_available || testLink) && <Card className="border-destructive"><CardHeader><CardTitle>Internal live test · AED 5.00</CardTitle></CardHeader><CardContent className="space-y-3">
        <p>Charges a real card AED 5.00 through the live checkout, to prove payment, confirmation and emails work before customers can pay. Only this account can start and pay it.</p>
        <p className="text-sm text-muted-foreground">It is marked INTERNAL TEST everywhere, is not a uniform order and never goes to production or delivery. You can refund it in Stripe afterwards.</p>
        {testLink
          ? <><p role="status">Test created. Stay signed in and pay from this browser.</p><Button asChild><Link to={testLink}>Open the test payment page</Link></Button></>
          : <Button disabled={liveTest.isPending} onClick={() => liveTest.mutate()}>{liveTest.isPending ? 'Creating…' : 'Start AED 5.00 internal test'}</Button>}
        {testError && <p role="alert" className="text-destructive">{testError}</p>}
      </CardContent></Card>}
      <Card><CardHeader><CardTitle>Approve an order for payment</CardTitle></CardHeader><CardContent className="space-y-4">
        <label className="block">Order source<select className="block w-full border rounded p-2 bg-background" value={source} disabled={busy} onChange={e => { setSource(e.target.value); reset(); }}><option value="design_orders">Design Lab</option><option value="orders">Company product orders</option></select></label>
        <label className="block">Order ID<input className="block w-full border rounded p-2" value={orderId} disabled={busy} onChange={e => { setOrderId(e.target.value); reset(); }} placeholder="Existing order UUID" /></label>
        <label className="block">Payment type<select className="block w-full border rounded p-2 bg-background" value={kind} disabled={busy} onChange={e => setKind(e.target.value)}><option value="individual">Individual payment</option><option value="group">Group order · Organizer pays total</option></select></label>
        <Button disabled={busy || !orderId} onClick={() => { setReview(null); check.mutate(); }}>{check.isPending ? 'Reviewing…' : 'Review order amount'}</Button>
        {!liveSite && source === 'design_orders' && <div><Button variant="outline" disabled={busy || !orderId} onClick={() => retryMail.mutate()}>Retry pending test emails</Button>
          {retryMail.isSuccess && <p role="status">No outstanding test emails for this order.</p>}</div>}
        {review && <div className="rounded border p-4 space-y-3"><p>Order <strong>{review.order.order_number}</strong> · AED {(review.amount_minor / 100).toFixed(2)}</p><p className="text-sm">By approving, you confirm the uniform order, artwork and final total have been checked. The customer cannot change this amount.</p><Button disabled={busy} onClick={() => approve.mutate()}>{approve.isPending ? 'Approving…' : liveSite ? 'Approve and create payment link' : 'Approve and create test payment link'}</Button></div>}
        {link && <label className="block">{liveSite ? 'Private payment link — send it only to this customer' : 'Private test link — open in this signed-in preview'}<input className="block w-full border rounded p-2" readOnly value={link} onFocus={e => e.target.select()} /><small>Keep this link private. It is shown once and is not stored in readable form.</small></label>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </CardContent></Card>
      <Card><CardHeader><CardTitle>Payment records</CardTitle></CardHeader><CardContent className="space-y-3">
        {list.data?.payments.length === 0 && <p>No approved payment requests yet.</p>}
        {list.data?.payments.map(p => <div key={p.id} className="border rounded p-3 break-words"><strong>{p.order_number}</strong>{p.live_test_id && ' · INTERNAL TEST'} · AED {(p.amount_minor / 100).toFixed(2)} · {p.status}{p.stripe_payment_intent_id && <p className="text-sm">Stripe reference: {p.stripe_payment_intent_id}</p>}</div>)}
        <Button variant="outline" onClick={() => list.refetch()}>Refresh records</Button>
      </CardContent></Card>
    </>}
  </div></main>;
}
