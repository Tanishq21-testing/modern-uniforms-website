import { supabase } from '@/integrations/supabase/client';

export async function openTestCheckout(token: string) {
  const { data, error } = await supabase.functions.invoke('order-payment', { body: { action: 'checkout', token } });
  if (error || typeof data?.url !== 'string' || !data.url.startsWith('https://checkout.stripe.com/')) {
    throw new Error('Unable to open Stripe. Refresh the payment status before retrying.');
  }
  window.location.assign(data.url);
}
