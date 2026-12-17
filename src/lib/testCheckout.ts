import { supabase } from '@/integrations/supabase/client';

export async function openTestCheckout(token: string) {
  let timeout: number | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(() => reject(new Error('Checkout took too long. Check payment status before retrying.')), 30000);
  });
  try {
    const { data, error } = await Promise.race([
      supabase.functions.invoke('order-payment', { body: { action: 'checkout', token } }),
      deadline,
    ]);
    if (error || typeof data?.url !== 'string' || !/^https:\/\/checkout\.stripe\.com\/(?:[cg]\/)?pay\/cs_test_/.test(data.url)) {
      throw new Error('Unable to open Stripe. Refresh the payment status before retrying.');
    }
    // A hosted Checkout page needs a top-level browsing context.
    if (window.self === window.top) window.location.assign(data.url);
    return data.url as string;
  } finally {
    window.clearTimeout(timeout);
  }
}
