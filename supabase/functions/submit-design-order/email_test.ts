import { assert, assertEquals } from "jsr:@std/assert@1";
import { ADMIN_RECIPIENTS, type EmailDeps, resolveSender, sendEmail } from "./email.ts";

type Sent = { url: string; auth: string | null; body: { from: string; to: string[]; subject: string; reply_to?: string[] } };

/** A stand-in mail provider: records what would be sent and answers like Resend. */
function mockProvider(env: Record<string, string>, reply: () => Response = () => new Response('{"id":"mock"}', { status: 200 })) {
  const sent: Sent[] = [];
  const deps: EmailDeps = {
    env: (name) => env[name],
    fetch: (input, init) => {
      sent.push({ url: String(input), auth: new Headers(init?.headers).get("authorization"), body: JSON.parse(String(init?.body)) });
      return Promise.resolve(reply());
    },
  };
  return { sent, deps };
}

Deno.test("team notifications go only to the two team inboxes", () => {
  assertEquals(ADMIN_RECIPIENTS, ["premparsram@gmail.com", "info@uniformconnectuae.com"]);
});

Deno.test("a sender outside the verified domain is replaced by the verified no-reply address", () => {
  assertEquals(resolveSender("someone@gmail.com", "UniformConnect"), "UniformConnect <no-reply@uniformconnectuae.com>");
  assertEquals(resolveSender("x@uniformconnectuae.com.evil.com", null), "UniformConnect <no-reply@uniformconnectuae.com>");
  assertEquals(resolveSender(undefined, undefined), "UniformConnect <no-reply@uniformconnectuae.com>");
  assertEquals(resolveSender("Orders@UniformConnectUAE.com", "Orders <desk>"), "Orders desk <orders@uniformconnectuae.com>");
});

Deno.test("an email is sent from the verified domain to exactly the given recipients", async () => {
  const { sent, deps } = mockProvider({ RESEND_API_KEY: "test-key", RESEND_FROM_EMAIL: "someone@gmail.com", RESEND_FROM_NAME: "UniformConnect" });
  assertEquals(await sendEmail({ to: ADMIN_RECIPIENTS, subject: "New order", html: "<p>x</p>", replyTo: "buyer@example.com" }, deps), null);
  assertEquals(await sendEmail({ to: ["buyer@example.com"], subject: "Thanks", html: "<p>x</p>" }, deps), null);
  assertEquals(sent.length, 2);
  assertEquals(sent[0].url, "https://api.resend.com/emails");
  assertEquals(sent[0].auth, "Bearer test-key");
  assertEquals(sent[0].body.from, "UniformConnect <no-reply@uniformconnectuae.com>");
  assertEquals(sent[0].body.to, ["premparsram@gmail.com", "info@uniformconnectuae.com"]);
  assertEquals(sent[0].body.reply_to, ["buyer@example.com"]);
  assertEquals(sent[1].body.to, ["buyer@example.com"]);
});

Deno.test("a provider failure is reported with its status and reason, without the key", async () => {
  const { deps } = mockProvider({ RESEND_API_KEY: "test-key" }, () => new Response('{"message":"The gmail.com domain is not verified"}', { status: 403 }));
  const error = await sendEmail({ to: ["buyer@example.com"], subject: "s", html: "h" }, deps);
  assert(error?.startsWith("Resend 403:") && error.includes("not verified") && !error.includes("test-key"));
  const down = mockProvider({ RESEND_API_KEY: "test-key" });
  down.deps.fetch = () => Promise.reject(new Error("network down"));
  assertEquals(await sendEmail({ to: ["buyer@example.com"], subject: "s", html: "h" }, down.deps), "Resend request failed: network down");
  assertEquals(await sendEmail({ to: ["buyer@example.com"], subject: "s", html: "h" }, mockProvider({}).deps), "RESEND_API_KEY is not configured");
});
