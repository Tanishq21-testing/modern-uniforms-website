import { hashToken } from './model.ts';

export const PREVIEW = 'https://id-preview--f5aceac0-3c9a-4a62-b9f5-1e0b1647c6e0.lovable.app';
export const storefront = (origin: string | null) =>
  origin === 'https://www.uniformconnectuae.com' || origin === 'https://uniformconnectuae.com';

export function isPreview(req: Request, enabled: string | undefined) {
  return enabled === 'true' && req.headers.get('origin') === PREVIEW;
}

// The request's origin only selects test or live behaviour. It never authorises anyone.
export function requestMode(req: Request, testEnabled: string | undefined): 'live' | 'sandbox' | null {
  if (storefront(req.headers.get('origin'))) return 'live';
  return isPreview(req, testEnabled) ? 'sandbox' : null;
}

const OWNER = 'f885b8bdfd8747b006110b8c84a2ef348578d789e115627a7e5e609a97cdcb1d';

/** The one account allowed to run the internal live test: the owner's own address, verified. */
export async function internalTester(user: { email?: string | null; email_confirmed_at?: string | null }) {
  const email = user.email?.trim().toLowerCase();
  return !!email && !!user.email_confirmed_at && await hashToken(email) === OWNER;
}

// Pin the owner's approved destination without putting their personal address in Git.
export async function testInbox(config: string | undefined) {
  const email = config?.trim().toLowerCase();
  if (!email || await hashToken(email) !== OWNER) {
    throw new Error('Approved sandbox inbox required');
  }
  return email;
}

// A retry for the same verified owner can recover the same private link.
// The database only holds its digest. Never use a public submission UUID as a token.
export async function directToken(owner: string, order: string, secret: string, scope = 'uc-test-checkout/v1/') {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, enc.encode(scope + owner + '/' + order));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

export function routeTestOrder(config: Record<string, unknown>, rows: number, files: number, quantity: number, total: number) {
  const items = config.decorations;
  if (!Array.isArray(items) || items.some(d => !d || !['art','initials','name-number','text','upload'].includes(d.kind)
    || !['right-chest','left-chest','left-sleeve','back-center','right-sleeve','inside-lining'].includes(d.placement))
    || files !== items.filter(d => d.kind === 'upload').length) {
    throw new Error('Check your decoration and artwork files.');
  }
  if (config.order_type === 'customized' && rows === quantity) return 'review';
  if (config.order_type !== 'standard' || rows !== 0) throw new Error('Include one customization row per garment.');
  return total * 100 <= 99999999 ? 'direct' : 'review';
}

export function canRetry(first: string, now = Date.now()) {
  const elapsed = now - Date.parse(first);
  return Number.isFinite(elapsed) && elapsed < 23 * 3600000;
}
