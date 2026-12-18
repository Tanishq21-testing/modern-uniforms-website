import { liveSite, openCheckout } from '@/lib/testCheckout';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
interface PaymentInfo { order_number: string; order_kind: string; amount_minor: number; currency: string; status: string; environment: string; checkout_ready: boolean; internal_test?: boolean }
export default function PayOrder() {
  const location = useLocation();
  const success = location.pathname === '/pay/success';
  const cancelled = location.pathname === '/pay/cancel';
  const token = location.hash.slice(1);
  const valid = /^[a-f0-9]{64}$/.test(token);
  const [error, setError] = useState('');
  const payment = useQuery({ queryKey: ['order-payment', token], enabled: valid, retry: false,
    refetchInterval: query => success && query.state.data?.status === 'pending' && query.state.dataUpdateCount < 15 ? 2000 : false,
    queryFn: async () => {
    const { data, error } = await supabase.functions.invoke('order-payment', { body: { action: 'status', token } });
    if (error || data?.error) throw new Error(data?.error || (liveSite ? 'This payment link could not be opened. Check the link and try again, or contact our team.' : 'Use the authorized preview and sign in as a test operator. Check the private link and try again.'));
    return data.payment as PaymentInfo;
  } });
  const checkout = useMutation({ mutationFn: () => openCheckout(token), onError: (e: Error) => setError(e.message) });
  const info = payment.data;
  return <main className="min-h-screen bg-background px-4 py-20 flex justify-center items-start">
    <Card className="w-full max-w-lg">
      <CardHeader><p className="text-sm font-semibold text-primary">UniformConnect · {liveSite ? 'Secure payment' : 'Test payments'}</p><CardTitle>{info?.status === 'paid' ? (liveSite ? 'Payment received' : 'Test payment successful') : cancelled ? 'Checkout cancelled' : success ? (liveSite ? 'Checking your payment' : 'Check test payment status') : 'Pay your approved order'}</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">{liveSite ? 'Stripe securely handles your card payment in AED. We never see or store your card details.' : 'Stripe securely handles checkout. No real money is collected in test mode.'}</p>
        {cancelled && info?.status === 'pending' && <p>Your order is saved. Resume the same checkout when ready.</p>}
        {!valid && <p role="alert">Open the private payment link sent by our team.</p>}
        {payment.isLoading && valid && <p role="status">Loading approved order…</p>}
        {payment.error && <p role="alert">{payment.error.message}</p>}
        {info && <>
          {info.internal_test && <p role="note" className="rounded border border-destructive p-3 font-semibold text-destructive">INTERNAL TEST · Real AED 5.00 card payment. Not a uniform order: nothing will be made or delivered.</p>}
          <div className="rounded-lg border p-4 space-y-2"><p>Order <strong>{info.order_number}</strong></p><p>{info.order_kind === 'group' ? 'Group order · Organizer pays the total' : 'Individual payment'}</p><p className="text-3xl font-bold">AED {(info.amount_minor / 100).toFixed(2)}</p></div>
          <p role="status">{info.status === 'paid' ? 'Payment confirmed. Thank you!' : info.status === 'pending' ? 'Awaiting payment confirmation. Returning from checkout alone does not confirm payment.' : ['expired', 'failed', 'revoked'].includes(info.status) ? 'This checkout is no longer available. Please contact the team for a new link.' : info.checkout_ready ? (liveSite ? 'Approved and ready for payment.' : 'Approved and ready for test checkout.') : liveSite ? 'Order approved. Online payment is not available yet.' : 'Order approved. Test checkout is not yet enabled.'}</p>
          {!info.checkout_ready && info.status !== 'paid' && <p role="alert">{liveSite ? 'Online payment is not switched on yet. Our team will contact you about payment.' : 'Test checkout is disabled while payment credentials are being configured.'}</p>}
          {checkout.data && ['approved','pending'].includes(info.status) && info.checkout_ready
            ? <Button asChild className="w-full"><a href={checkout.data} target="_blank" rel="noopener noreferrer">Open Stripe in a new tab</a></Button>
            : ['approved', 'pending'].includes(info.status) && <Button className="w-full" disabled={checkout.isPending || !info.checkout_ready} onClick={() => { setError(''); checkout.mutate(); }}>{checkout.isPending ? 'Opening secure checkout…' : liveSite ? (cancelled ? 'Return to secure payment' : 'Pay securely with Stripe') : cancelled ? 'Retry Stripe checkout (test)' : 'Pay securely with Stripe (test)'}</Button>}
          <Button variant="outline" className="w-full" disabled={payment.isFetching} onClick={() => payment.refetch()}>Refresh payment status</Button>
        </>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <Link to="/" className="block text-center text-sm underline">Back to UniformConnect</Link>
      </CardContent>
    </Card>
  </main>;
}
