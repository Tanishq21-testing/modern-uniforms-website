import { supabase } from '@/integrations/supabase/client';

/** True only on the website's own domain, where payments are real. Everywhere else is test only. */
export const liveSite = ['https://uniformconnectuae.com', 'https://www.uniformconnectuae.com'].includes(window.location.origin);

// Only a Stripe-hosted page of the matching kind is ever opened: live sessions on the
// website, test sessions in the preview.
const HOSTED = liveSite
  ? /^https:\/\/checkout\.stripe\.com\/(?:[cg]\/)?pay\/cs_live_/
  : /^https:\/\/checkout\.stripe\.com\/(?:[cg]\/)?pay\/cs_test_/;

/** Whether online payment can start here right now. Any failure counts as "no". */
export async function checkoutReady(): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('order-payment', { body: { action: 'config' } });
    return !error && data?.checkout_ready === true;
  } catch {
    return false;
  }
}

export async function openCheckout(token: string) {
  let timeout: number | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = window.setTimeout(() => reject(new Error('Checkout took too long. Check payment status before retrying.')), 30000);
  });
  try {
    const { data, error } = await Promise.race([
      supabase.functions.invoke('order-payment', { body: { action: 'checkout', token } }),
      deadline,
    ]);
    if (error || typeof data?.url !== 'string' || !HOSTED.test(data.url)) {
      throw new Error('Unable to open Stripe. Refresh the payment status before retrying.');
    }
    // A hosted Checkout page needs a top-level browsing context.
    if (window.self === window.top) window.location.assign(data.url);
    return data.url as string;
  } finally {
    window.clearTimeout(timeout);
  }
}
export const openTestCheckout = openCheckout;
