// Sends the automatic emails through the owner's Gmail. Called daily by the database,
// or by an admin from Settings to send a test. Does its own authentication.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import nodemailer from "npm:nodemailer@6.9.16";
import { plan, receiptEmail } from "./plan.js";

const SITE = "https://jmb613.github.io/Property-Management/";
const cors = {
  "Access-Control-Allow-Origin": "https://jmb613.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: config, error } = await db.rpc("mail_config");
  if (error) return reply({ error: "configuration unavailable" }, 500);

  const scheduled = !!config.cron_key && req.headers.get("x-cron-key") === config.cron_key;
  if (!scheduled) {
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: me } = await user.rpc("whoami");
    if (!me?.admin) return reply({ error: "not allowed" }, 403);
  }
  if (!config.password) return reply({ error: "Email is not set up yet." }, 400);

  const { data: admins } = await db.from("admins").select("email").order("added_at").limit(1);
  const owner = admins?.[0]?.email;
  if (!owner) return reply({ error: "no owner" }, 500);
  const mail = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true, auth: { user: owner, pass: config.password },
  });
  const { data: settings } = await db.from("settings").select("*").eq("id", 1).single();
  const copy: string = settings?.copy_email || owner;
  // Everything that goes to a tenant is copied to the owner.
  const send = (to: string, subject: string, text: string) =>
    mail.sendMail({ from: `"Property Management" <${owner}>`, to, cc: to === owner ? undefined : copy, subject, text });

  if (!scheduled) { // admin button: one test message to the owner only
    try {
      await send(owner, "Test: automatic emails are working", `Automatic reminders are set up.\n\n${SITE}`);
      return reply({ ok: true, to: owner });
    } catch (_e) {
      return reply({ error: "Gmail refused the sign-in. Check the app password." }, 502);
    }
  }

  const body = await req.json().catch(() => ({}));
  let sent = 0, failed = 0;

  // Receipts wait until a signer name and title are saved.
  const { data: waiting, error: receiptError } = await db.from("receipts").select("*, tenants(email)").is("emailed_at", null).is("voided_at", null);
  if (receiptError) return reply({ error: "could not read" }, 500);
  for (const r of waiting) {
    const signer = r.signer_name || settings?.receipt_signer, title = r.signer_title || settings?.receipt_title;
    if (!signer || !title) continue;
    const claim = await db.from("receipts").update({ emailed_at: new Date().toISOString(), signer_name: signer, signer_title: title })
      .eq("id", r.id).is("emailed_at", null).select();
    if (claim.error || !claim.data.length) continue;
    const m = receiptEmail({ ...r, signer_name: signer, signer_title: title });
    try { await send(r.tenants.email, m.subject, m.text); sent++; }
    catch (_e) { failed++; await db.from("receipts").update({ emailed_at: null }).eq("id", r.id); }
  }
  if (body.receipts_only) return reply({ sent, failed });

  const [t, c, p] = await Promise.all([
    db.from("tenants").select("*"), db.from("charges").select("*").limit(50000), db.from("payments").select("*").limit(50000),
  ]);
  if (t.error || c.error || p.error) return reply({ error: "could not read" }, 500);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  for (const m of plan({ today, owner, site: SITE, tenants: t.data, charges: c.data, payments: p.data })) {
    // Claim first: the unique index stops the same email going out twice.
    const key = { tenant_id: m.tenant_id, kind: m.kind, ref: m.ref };
    const claim = await db.from("email_log").insert({ ...key, recipient: m.to });
    if (claim.error) continue;
    try { await send(m.to, m.subject, m.text); sent++; }
    catch (_e) { failed++; await db.from("email_log").delete().match(key); }
  }
  return reply({ sent, failed });
});
