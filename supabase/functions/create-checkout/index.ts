// Starts a Stripe bank (ACH) payment for the signed-in tenant's full balance.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const SITE = "https://jmb613.github.io/Property-Management/";
const cors = {
  "Access-Control-Allow-Origin": "https://jmb613.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey) return reply({ error: "online payments not configured" }, 503);

  const auth = req.headers.get("Authorization") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: me } = await db.rpc("whoami"); // row-level security decides identity
  if (!me?.tenant_id) return reply({ error: "not a tenant" }, 403);

  const id = me.tenant_id;
  const [{ data: t }, { data: s }, { data: b }, { data: pending }] = await Promise.all([
    db.from("tenants").select("email,hold_payments").eq("id", id).single(),
    db.from("settings").select("online_payments_enabled").eq("id", 1).single(),
    db.from("tenant_balances").select("charged,paid").eq("tenant_id", id).single(),
    db.from("payments").select("amount").eq("tenant_id", id).eq("status", "processing"),
  ]);
  if (!t || !b || !pending || !s?.online_payments_enabled || t.hold_payments) return reply({ error: "unavailable" }, 403);
  const cents = Math.round((Number(b.charged) - Number(b.paid) - pending.reduce((a, p) => a + Number(p.amount), 0)) * 100);
  if (cents < 50) return reply({ error: "nothing due" }, 400);

  const body = new URLSearchParams({
    mode: "payment",
    "payment_method_types[0]": "us_bank_account",
    customer_email: t.email,
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][product_data][name]": "Rent and charges",
    "line_items[0][price_data][unit_amount]": String(cents),
    "line_items[0][quantity]": "1",
    "metadata[tenant_id]": id,
    success_url: SITE,
    cancel_url: SITE,
  });
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST", headers: { Authorization: `Bearer ${stripeKey}` }, body,
  });
  const session = await res.json();
  return res.ok ? reply({ url: session.url }) : reply({ error: "payment provider error" }, 502);
});
