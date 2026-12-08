// Records Stripe results. No Supabase JWT: authenticity comes from Stripe's signature.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { verify } from "./verify.ts";

Deno.serve(async (req) => {
  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const body = await req.text();
  if (!secret || !(await verify(body, req.headers.get("stripe-signature") ?? "", secret))) {
    return new Response("bad signature", { status: 400 });
  }
  const event = JSON.parse(body);
  const o = event.data.object;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let error = null;

  if (event.type.startsWith("checkout.session.") && o.payment_intent && o.metadata?.tenant_id) {
    const status = event.type === "checkout.session.async_payment_failed" ? "void"
      : o.payment_status === "paid" ? "confirmed" : "processing";
    const row = {
      tenant_id: o.metadata.tenant_id, amount: o.amount_total / 100, method: "online",
      reference: o.id, status, stripe_payment_intent: o.payment_intent,
    };
    ({ error } = await db.from("payments").insert(row));
    if (error?.code === "23505") { // already recorded: only move it forward from processing
      error = null;
      if (status !== "processing") {
        ({ error } = await db.from("payments").update({ status })
          .eq("stripe_payment_intent", o.payment_intent).eq("status", "processing"));
      }
    }
  } else if (event.type === "charge.dispute.created" && o.payment_intent) {
    ({ error } = await db.from("payments").update({ status: "void", note: "Reversed or disputed by the bank" })
      .eq("stripe_payment_intent", o.payment_intent));
  }
  return error ? new Response("retry", { status: 500 }) : new Response("ok");
});
