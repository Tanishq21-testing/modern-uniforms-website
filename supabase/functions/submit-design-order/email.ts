// Email sending for Design Lab orders. Kept apart from the request handler so it can be
// tested with a stand-in mail provider (no real email is ever sent by the tests).

/** The team inboxes that hear about every saved order. Nobody else is ever copied. */
export const ADMIN_RECIPIENTS = ["premparsram@gmail.com", "info@uniformconnectuae.com"];

/** Resend only accepts senders on this verified domain; any other sender is rejected with a 403. */
export const SENDER_DOMAIN = "uniformconnectuae.com";
export const DEFAULT_SENDER_EMAIL = `no-reply@${SENDER_DOMAIN}`;
export const DEFAULT_SENDER_NAME = "UniformConnect";

/**
 * The "from" line for order emails. A configured address is used only when it is on the
 * verified domain; a mailbox elsewhere (for example a gmail.com address) cannot send through
 * Resend, so the verified no-reply address is used instead.
 */
export function resolveSender(configuredEmail?: string | null, configuredName?: string | null): string {
  const email = (configuredEmail ?? "").trim().toLowerCase();
  const onVerifiedDomain = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)*uniformconnectuae\.com$/.test(email);
  const name = (configuredName ?? "").replace(/[<>"\r\n]/g, "").trim() || DEFAULT_SENDER_NAME;
  return `${name} <${onVerifiedDomain ? email : DEFAULT_SENDER_EMAIL}>`;
}

export type EmailArgs = { to: string[]; subject: string; html: string; replyTo?: string; idempotencyKey?: string };
export type EmailDeps = { fetch: typeof fetch; env: (name: string) => string | undefined };

const realDeps: EmailDeps = { fetch: (input, init) => fetch(input, init), env: (name) => Deno.env.get(name) };

/** Sends one email through Resend. Returns null on success, or the provider's own failure text. */
export async function sendEmail(args: EmailArgs, deps: EmailDeps = realDeps): Promise<string | null> {
  const apiKey = deps.env("RESEND_API_KEY");
  if (!apiKey) return "RESEND_API_KEY is not configured";
  try {
    const res = await deps.fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { ...(args.idempotencyKey ? { "Idempotency-Key": args.idempotencyKey } : {}), Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: resolveSender(deps.env("RESEND_FROM_EMAIL"), deps.env("RESEND_FROM_NAME")),
        to: args.to,
        subject: args.subject,
        html: args.html,
        ...(args.replyTo ? { reply_to: [args.replyTo] } : {}),
      }),
    });
    if (res.ok) return null;
    return `Resend ${res.status}: ${(await res.text()).slice(0, 300)}`;
  } catch (err) {
    return `Resend request failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}
