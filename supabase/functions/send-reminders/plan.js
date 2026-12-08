// Decides which emails are due on a given day. Pure function, so it can be tested.
const at = (d) => new Date(d + 'T12:00:00Z');
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => iso(new Date(at(d).getTime() + n * 864e5));
const daysBetween = (a, b) => Math.round((at(b) - at(a)) / 864e5);
const nice = (d) => at(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const usd = (n) => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cents = (list) => list.reduce((t, r) => t + Math.round(Number(r.amount) * 100), 0);
const firstOfNextMonth = (d) => { const x = at(d); return iso(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 1, 12))); };

const NOT_NOTICE = 'This is a courtesy reminder only. It is not a legal notice or demand, and it does not change your lease, your rights or any deadline.';

export function receiptEmail(r) {
  return {
    subject: `Rent receipt no. ${r.number}: ${usd(r.amount)} received ${nice(r.received_on)}`,
    text: `RENT RECEIPT no. ${r.number}

Date received: ${nice(r.received_on)}
Amount: ${usd(r.amount)}
Premises: ${r.premises}
Period paid for: ${r.period}
Paid by: ${r.method.replace(/_/g, ' ')}${r.reference ? ' ' + r.reference : ''}
Received from: ${r.tenant_name}

Electronically signed: ${r.signer_name}
Title: ${r.signer_title}

This receipt acknowledges the payment above. Keep it for your records.`,
  };
}

export function plan({ today, owner, site, tenants, charges, payments }) {
  const out = [];
  for (const t of tenants) {
    // A payment hold usually means something is in dispute, so nothing is sent automatically.
    if (!t.active || t.hold_payments) continue;
    const mine = charges.filter((c) => c.tenant_id === t.id && !c.voided);
    const paid = cents(payments.filter((p) => p.tenant_id === t.id && p.status === 'confirmed'));
    const rent = Math.round(Number(t.monthly_rent) * 100);
    const sign = `\n\nSee your account: ${site}\nQuestions: reply to this email.`;

    const next = firstOfNextMonth(today);
    const away = daysBetween(today, next);
    const posted = mine.some((c) => c.kind === 'rent' && c.period === next);
    const balance = cents(mine) - paid;
    if (rent > 0 && away <= 3 && (!t.lease_end || t.lease_end >= next) && (posted ? balance > 0 : balance > -rent)) {
      out.push({ tenant_id: t.id, kind: 'rent_due', ref: next, to: t.email,
        subject: `Rent due ${nice(next)}`,
        text: `Hello ${t.full_name},\n\nYour monthly rent of ${usd(t.monthly_rent)} is due on ${nice(next)}. If you have already paid, thank you, and no action is needed.\n\n${NOT_NOTICE}${sign}` });
    }

    if (t.lease_end) {
      const left = daysBetween(today, t.lease_end);
      if (left >= 0 && left <= 90) {
        out.push({ tenant_id: t.id, kind: 'lease_tenant', ref: t.lease_end, to: t.email,
          subject: `Your lease ends ${nice(t.lease_end)}`,
          text: `Hello ${t.full_name},\n\nOur records show your lease ends on ${nice(t.lease_end)}. Please contact us about renewal.\n\nThis is not an offer to renew and not a notice of non-renewal or of a rent change. ${NOT_NOTICE}${sign}` });
      }
      if (left >= 0 && left <= 120) {
        out.push({ tenant_id: t.id, kind: 'lease_owner', ref: t.lease_end, to: owner,
          subject: `Action needed: ${t.full_name}'s lease ends ${nice(t.lease_end)}`,
          text: `${t.full_name}'s lease ends on ${nice(t.lease_end)}.\n\nSend any renewal offer or notice by ${nice(addDays(t.lease_end, -90))}${left < 90 ? ' (that date has PASSED)' : ''}.\n\n- Rent-stabilized: the renewal offer goes on form RTP-8, by mail or hand delivery, 90 to 150 days before expiry.\n- Otherwise: written notice under RPL 226-c if not renewing or raising rent 5% or more.\n\nThe automatic tenant email is not that notice.\n\n${site}` });
      }
    }

    // RPL 235-e(d): rent not received within five days needs a certified-mail notice.
    const cutoff = addDays(today, -6);
    const old = mine.filter((c) => c.kind === 'rent' && c.due_date <= cutoff);
    const overdue = cents(mine.filter((c) => c.due_date <= cutoff)) - paid;
    if (old.length && overdue > 0) {
      const latest = old.map((c) => c.due_date).sort().pop();
      if (daysBetween(latest, today) <= 35) {
        out.push({ tenant_id: t.id, kind: 'late_owner', ref: latest, to: owner,
          subject: `Send certified-mail late rent notice: ${t.full_name}`,
          text: `${t.full_name} shows ${usd(overdue / 100)} unpaid more than five days after ${nice(latest)}.\n\nFirst check for payments you received but have not confirmed. If rent is still missing, New York RPL 235-e(d) requires a written notice by certified mail. An email does not count.\n\n${site}` });
      }
    }
  }
  return out;
}
