'use strict';
const sb = supabase.createClient(CONFIG.url, CONFIG.key, { auth: { flowType: 'pkce' } });
const $ = s => document.querySelector(s);

// Every interpolated value is HTML-escaped unless it is itself an html`` result.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(esc).join('') :
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const html = (s, ...v) => new Safe(s.reduce((a, p, i) => a + esc(v[i - 1]) + p));

const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const today = () => new Date().toLocaleDateString('en-CA');
const label = s => String(s || '').replace(/_/g, ' ');
const sum = a => Math.round(a.reduce((t, r) => t + Number(r.amount), 0) * 100) / 100;
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 5000); };
const check = ({ data, error }) => { if (error) throw error; return data; };

async function all(table, order = 'id', asc = true) { // pages past the 1,000-row API limit
  let out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select('*').order(order, { ascending: asc });
    if (order !== 'id' && table !== 'tenant_balances') q = q.order(table === 'settings' ? 'id' : table === 'admins' ? 'email' : 'id');
    const rows = check(await q.range(from, from + 999));
    out = out.concat(rows);
    if (rows.length < 1000) return out;
  }
}

const METHODS = ['check', 'money_order', 'cash', 'zelle', 'bank_transfer', 'other'];
const CATS = ['repairs', 'maintenance', 'property_tax', 'water_sewer', 'electric', 'gas_heat', 'insurance', 'mortgage_interest', 'mortgage_principal', 'management', 'legal_professional', 'supplies', 'capital_improvement', 'other'];
const NOT_DEDUCTIBLE = ['mortgage_principal', 'capital_improvement'];
const opts = (list, sel) => list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, label(o)]; return html`<option value="${v}" ${String(v) === String(sel ?? '') ? new Safe('selected') : ''}>${t}</option>`; });
const field = (name, text, type = 'text', value = '', extra = '') => html`<label>${text}<input name="${name}" type="${type}" value="${value}" ${new Safe(extra)}></label>`;
const select = (name, text, list, sel) => html`<label>${text}<select name="${name}">${opts(list, sel)}</select></label>`;
const area = (name, text, value = '') => html`<label class="wide">${text}<textarea name="${name}" rows="3">${value}</textarea></label>`;
const form = (action, body, button, id = '') => html`<form data-form="${action}" data-id="${id}">${body}<div class="wide"><button class="primary">${button}</button></div></form>`;
const table = (heads, rows, empty = 'Nothing yet.') => rows.length ? html`<div class="scroll"><table><thead><tr>${heads.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>` : html`<p class="mut">${empty}</p>`;
const btn = (act, id, text, cls = 'small') => html`<button type="button" class="${cls}" data-act="${act}" data-id="${id}">${text}</button>`;

let me = null, tab = 'overview', D = {}, year = new Date().getFullYear();

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  $('#nav').innerHTML = '';
  if (!session) {
    $('#who').innerHTML = '';
    document.body.dataset.view = 'login';
    const brand = window.BRAND || {};
    $('#app').innerHTML = html`<div class="signin"><div class="signin-hero"><div class="signin-art" aria-hidden="true"></div><h1>${brand.title || 'Your home, all in one place.'}</h1><p>${brand.sub || 'Check your balance, see your payments and ask for repairs.'}</p></div><div class="card signin-box"><h2>Sign in</h2><p>Use the Google account your property manager has on file.</p><div id="gbtn">Loading Google sign-in…</div></div></div>`;
    await googleButton();
    return;
  }
  $('#who').innerHTML = html`${session.user.email} <button class="small" data-act="logout">Sign out</button>`;
  me = check(await sb.rpc('whoami'));
  if (!me.admin && !me.tenant_id) {
    $('#app').innerHTML = html`<div class="card"><h2>No account yet</h2><p><b>${session.user.email}</b> isn't set up. Ask your property manager to add this exact address, or sign out and use another.</p></div>`;
    return;
  }
  await render();
}

// Google's own button. Google returns a signed ID token that Supabase verifies; no secret or password here.
async function googleButton() {
  for (let i = 0; i < 100 && !window.google?.accounts; i++) await new Promise(r => setTimeout(r, 100));
  if (!window.google?.accounts) { $('#gbtn').textContent = 'Google sign-in did not load. Open this page in Safari or Chrome and refresh.'; return; }
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashed = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  google.accounts.id.initialize({
    client_id: CONFIG.googleClientId, nonce: hashed,
    callback: async ({ credential }) => {
      try { check(await sb.auth.signInWithIdToken({ provider: 'google', token: credential, nonce })); await boot(); }
      catch (e) { fail(e); }
    }
  });
  $('#gbtn').textContent = '';
  google.accounts.id.renderButton($('#gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', width: 260 });
}

async function render() {
  document.body.dataset.view = me.admin ? 'admin' : 'tenant';
  document.body.dataset.tab = tab;
  if (me.admin) return renderAdmin();
  return renderTenant();
}

/* ---------- tenant ---------- */
async function renderTenant() {
  const [t, units, props, charges, payments, repairs, settings] = await Promise.all([
    all('tenants'), all('units'), all('properties'), all('charges', 'due_date', false),
    all('payments', 'paid_on', false), all('repair_requests', 'created_at', false), all('settings')]);
  const me_ = t[0], s = settings[0] || {}, u = units[0], p = props[0];
  D = { tenant: me_ };
  const live = charges.filter(c => !c.voided);
  const bal = sum(live) - sum(payments.filter(x => x.status === 'confirmed'));
  const processing = sum(payments.filter(x => x.status === 'processing'));
  const canPay = s.online_payments_enabled && !me_.hold_payments && bal - processing >= 0.5;
  $('#app').innerHTML = html`
  <h2>${me_.full_name}</h2><p class="mut">${p?.name} · Unit ${u?.label} · Monthly rent ${money(me_.monthly_rent)}</p>
  <div class="card balance"><div class="mut">${bal < 0 ? 'Credit' : 'Balance due'}</div><div class="big">${money(Math.abs(bal))}</div>
    ${processing ? html`<p class="mut">${money(processing)} is processing.</p>` : ''}
    ${canPay ? html`<p><button class="primary" data-act="pay">Pay ${money(bal - processing)} from bank account</button></p>` : ''}
    ${me_.hold_payments ? html`<p>Please contact management before sending a payment.</p>` : html`<p class="pre">${s.payment_instructions || 'Contact management for how to pay.'}</p>
    <details><summary>I sent a payment</summary>${form('report', [field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01"'), field('paid_on', 'Date sent', 'date', today(), 'required'), select('method', 'How', METHODS), field('reference', 'Check / confirmation number')], 'Send to management')}<p class="mut">It counts once management confirms it was received.</p></details>`}
  </div>
  <h2>Repairs</h2>
  <div class="card">${s.emergency_phone ? html`<p class="bad">Emergency (gas, fire, flood, no heat)? Call 911 if in danger, then ${s.emergency_phone}. Don't rely on this form.</p>` : html`<p class="bad">In an emergency call 911 or phone management. Don't rely on this form.</p>`}
    <details><summary>New repair request</summary>${form('repair', [field('title', 'What is wrong?', 'text', '', 'required maxlength="150"'), select('urgency', 'Urgency', ['normal', 'urgent', 'emergency']), area('description', 'Details')], 'Submit request')}</details></div>
  ${repairs.map(r => html`<div class="card"><h3>${r.title}</h3><div class="mut">${r.created_at.slice(0, 10)} · ${label(r.status)} · ${r.urgency}</div><p class="pre">${r.description}</p>${r.owner_reply ? html`<p class="pre"><b>Management:</b> ${r.owner_reply}</p>` : ''}</div>`)}
  <h2>Charges</h2><div class="card">${table(['Due', 'For', 'Amount'], live.map(c => html`<tr><td>${c.due_date}</td><td>${c.description || label(c.kind)}</td><td class="num">${money(c.amount)}</td></tr>`))}</div>
  <h2>Payments</h2><div class="card">${table(['Date', 'How', 'Status', 'Amount'], payments.map(x => html`<tr><td>${x.paid_on}</td><td>${label(x.method)}</td><td>${x.status === 'reported' ? 'awaiting confirmation' : x.status}</td><td class="num">${money(x.amount)}</td></tr>`))}</div>`;
}

/* ---------- admin ---------- */
const TABS = ['overview', 'tenants', 'money', 'expenses', 'repairs', 'compliance', 'reports', 'handover', 'settings'];
async function renderAdmin() {
  const names = ['properties', 'units', 'tenants', 'tenant_balances', 'charges', 'payments', 'expenses', 'repair_requests', 'repair_notes', 'compliance_items', 'handover_questions', 'settings', 'admins'];
  const orders = { properties: 'name', units: 'label', tenants: 'full_name', tenant_balances: 'tenant_id', charges: 'due_date', payments: 'paid_on', expenses: 'created_at', repair_requests: 'created_at', repair_notes: 'request_id', compliance_items: 'due_date', handover_questions: 'sort', admins: 'email' };
  const res = await Promise.all(names.map(async n => {
    if (n === 'repair_notes' || n === 'admins' || n === 'tenant_balances') return check(await sb.from(n).select('*'));
    return all(n, orders[n], !['charges', 'payments', 'expenses', 'repair_requests'].includes(n));
  }));
  D = Object.fromEntries(names.map((n, i) => [n, res[i]]));
  $('#nav').innerHTML = html`${TABS.map(t => html`<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`)}`;
  $('#app').innerHTML = VIEWS[tab]();
}

const by = (list, id, key = 'id') => list.find(x => x[key] === id);
const propName = id => by(D.properties, id)?.name || 'All / unassigned';
const unitName = id => { const u = by(D.units, id); return u ? `${propName(u.property_id)} #${u.label}` : 'No unit'; };
const tName = id => by(D.tenants, id)?.full_name || '?';
const balance = id => { const b = by(D.tenant_balances, id, 'tenant_id'); return b ? Math.round((b.charged - b.paid) * 100) / 100 : 0; };
const propOpts = () => [['', 'All / not specific'], ...D.properties.map(p => [p.id, p.name])];
const unitOpts = () => D.units.map(u => [u.id, unitName(u.id)]);
const tenantOpts = () => D.tenants.map(t => [t.id, `${t.full_name} (${unitName(t.unit_id)})${t.active ? '' : ' - moved out'}`]);

const tenantFields = t => [field('full_name', 'Legal name', 'text', t.full_name, 'required'), field('email', 'Google account email', 'email', t.email, 'required'), field('phone', 'Phone', 'tel', t.phone),
  select('unit_id', 'Unit', unitOpts(), t.unit_id), field('monthly_rent', 'Monthly rent', 'number', t.monthly_rent, 'required min="0" step="0.01"'), field('security_deposit', 'Security deposit held', 'number', t.security_deposit ?? 0, 'min="0" step="0.01"'),
  field('lease_start', 'Lease start', 'date', t.lease_start), field('lease_end', 'Lease end', 'date', t.lease_end)];

const expenseTable = list => table(['Paid / due', 'Property', 'Category', 'Vendor', 'Amount', ''], list.map(e => html`<tr><td>${e.paid_on || html`<span class="bad">due ${e.due_date || '?'}</span>`}</td><td>${propName(e.property_id)}</td><td>${label(e.category)}<div class="mut">${e.note}</div></td><td>${e.vendor}</td><td class="num">${money(e.amount)}</td><td class="row">${e.paid_on ? '' : btn('paid', e.id, 'Mark paid')}${btn('delExpense', e.id, 'Delete')}</td></tr>`));

function totals() {
  const y = String(year);
  const inc = D.payments.filter(p => p.status === 'confirmed' && p.paid_on.startsWith(y));
  const exp = D.expenses.filter(e => e.paid_on?.startsWith(y));
  return { inc, exp };
}

const VIEWS = {
  overview() {
    const month = today().slice(0, 7);
    const got = D.payments.filter(p => p.status === 'confirmed' && p.paid_on.startsWith(month));
    const spent = D.expenses.filter(e => e.paid_on?.startsWith(month));
    const owing = D.tenants.filter(t => balance(t.id) > 0);
    const reported = D.payments.filter(p => p.status === 'reported');
    const open = D.repair_requests.filter(r => !['done', 'closed'].includes(r.status));
    const soon = new Date(Date.now() + 45 * 864e5).toLocaleDateString('en-CA');
    const due = D.compliance_items.filter(c => !c.done && c.due_date <= soon);
    const bills = D.expenses.filter(e => !e.paid_on);
    return html`<h2>This month</h2><div class="grid stats">
      <div class="card"><div class="mut">Collected</div><div class="big">${money(sum(got))}</div></div>
      <div class="card"><div class="mut">Expenses paid</div><div class="big">${money(sum(spent))}</div></div>
      <div class="card"><div class="mut">Owed by tenants</div><div class="big">${money(owing.reduce((a, t) => a + balance(t.id), 0))}</div></div>
      <div class="card"><div class="mut">Open repairs</div><div class="big">${open.length}</div></div></div>
    ${!D.properties.length ? html`<div class="card"><h3>Start here</h3><p>Settings: add a building and its units. Tenants: add each tenant. Money: post this month's rent.</p></div>` : ''}
    <h2>Needs attention</h2>
    <div class="card"><h3>Filings and deadlines (next 45 days)</h3>${table(['Due', 'Item'], due.map(c => html`<tr><td class="${c.due_date < today() ? 'bad' : ''}">${c.due_date}</td><td>${c.title}</td></tr>`))}</div>
    <div class="card"><h3>Payments to confirm</h3>${paymentTable(reported)}</div>
    <div class="card"><h3>Unpaid bills</h3>${expenseTable(bills)}</div>
    <div class="card"><h3>Balances owed</h3>${table(['Tenant', 'Unit', 'Owes'], owing.map(t => html`<tr><td>${t.full_name}</td><td>${unitName(t.unit_id)}</td><td class="num">${money(balance(t.id))}</td></tr>`))}</div>`;
  },
  tenants() {
    return html`<h2>Tenants</h2><div class="card"><details><summary>Add a tenant</summary>${D.units.length ? form('addTenant', tenantFields({}), 'Create account') : html`<p>Add a building and unit under Settings first.</p>`}</details></div>
    ${D.tenants.map(t => html`<div class="card"><h3>${t.full_name} ${t.active ? '' : html`<span class="bad">(moved out)</span>`}</h3>
      <div class="mut">${unitName(t.unit_id)} · ${t.email} · rent ${money(t.monthly_rent)} · deposit ${money(t.security_deposit)} · balance ${money(balance(t.id))}${t.lease_end ? ` · lease ends ${t.lease_end}` : ''}</div>
      ${t.hold_payments ? html`<p class="bad">Payment hold is ON</p>` : ''}
      <div class="row">${btn('hold', t.id, t.hold_payments ? 'Lift payment hold' : 'Put payment hold')}${btn('active', t.id, t.active ? 'Mark moved out' : 'Reactivate')}</div>
      <details><summary class="mut">Edit</summary>${form('editTenant', tenantFields(t), 'Save', t.id)}</details></div>`)}`;
  },
  money() {
    return html`<h2>Rent and payments</h2>
    <div class="card"><h3>Post monthly rent</h3><p class="mut">Charges every active tenant once for the month. Safe to press twice. Full month, no proration.</p>${form('postRent', field('month', 'Month', 'month', today().slice(0, 7), 'required'), 'Post rent')}</div>
    <div class="card"><details><summary>Record a payment received</summary>${form('addPayment', [select('tenant_id', 'Tenant', tenantOpts()), field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01"'), field('paid_on', 'Date received', 'date', today(), 'required'), select('method', 'How', METHODS), field('reference', 'Check / money order number')], 'Record')}<p class="mut">Don't record security deposits here; they aren't income. Enter them on the tenant.</p></details></div>
    <div class="card"><details><summary>Add a charge (utility, late fee, opening balance)</summary>${form('addCharge', [select('tenant_id', 'Tenant', tenantOpts()), select('kind', 'Type', ['utility', 'late_fee', 'other']), field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01"'), field('due_date', 'Due', 'date', today(), 'required'), field('description', 'Description')], 'Add charge')}<p class="mut">NY late fee limit: lesser of $50 or 5% of monthly rent, only after a 5-day grace period.</p></details></div>
    <div class="card"><h3>Payments</h3>${paymentTable(D.payments)}</div>
    <div class="card"><h3>Charges</h3>${table(['Due', 'Tenant', 'For', 'Amount', ''], D.charges.map(c => html`<tr><td>${c.due_date}</td><td>${tName(c.tenant_id)}</td><td>${c.description || label(c.kind)}</td><td class="num">${money(c.amount)}</td><td>${c.voided ? 'void' : btn('voidCharge', c.id, 'Void')}</td></tr>`))}</div>`;
  },
  expenses() {
    return html`<h2>Expenses and bills</h2><div class="card"><details open><summary>Add a bill or expense</summary>${form('addExpense', [select('property_id', 'Property', propOpts()), select('category', 'Category', CATS), field('vendor', 'Paid to'), field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01"'), field('due_date', 'Due date', 'date'), field('paid_on', 'Paid on (blank if unpaid)', 'date'), field('note', 'Note')], 'Save')}</details></div><div class="card">${expenseTable(D.expenses)}</div>`;
  },
  repairs() {
    const rank = r => (['done', 'closed'].includes(r.status) ? 10 : 0) + { emergency: 0, urgent: 1, normal: 2 }[r.urgency];
    return html`<h2>Repair docket</h2>${[...D.repair_requests].sort((a, b) => rank(a) - rank(b)).map(r => html`<div class="card"><h3>${r.title}</h3>
      <div class="mut"><span class="${r.urgency === 'normal' ? '' : 'bad'}">${r.urgency}</span> · ${unitName(r.unit_id)} · ${tName(r.tenant_id)} · ${r.created_at.slice(0, 10)} · ${label(r.status)}</div><p class="pre">${r.description}</p>
      <details><summary class="mut">Update</summary>${form('repairUpdate', [select('status', 'Status', ['new', 'scheduled', 'in_progress', 'done', 'closed'], r.status), area('owner_reply', 'Reply (tenant sees this)', r.owner_reply), area('note', 'Private note (only admins)', by(D.repair_notes, r.id, 'request_id')?.note)], 'Save', r.id)}</details></div>`)}
      ${D.repair_requests.length ? '' : html`<p class="mut">No requests yet.</p>`}`;
  },
  compliance() {
    return html`<h2>Compliance calendar</h2><p class="mut">Starter list assumes New York City residential buildings. Confirm what applies to each building; it is not complete. Marking a repeating item done creates the next one.</p>
    <div class="card"><details><summary>Add an item</summary>${form('addCompliance', [field('title', 'What', 'text', '', 'required'), field('due_date', 'Due', 'date', '', 'required'), select('recurrence', 'Repeats', ['none', 'monthly', 'quarterly', 'annual']), select('property_id', 'Property', propOpts()), field('notes', 'Notes')], 'Add')}</details></div>
    ${D.compliance_items.map(c => html`<div class="card"><h3>${c.title}</h3><div class="mut"><span class="${!c.done && c.due_date < today() ? 'bad' : ''}">${c.done ? 'Done · ' : ''}due ${c.due_date}</span> · ${c.recurrence} · ${propName(c.property_id)}</div><p>${c.notes}</p>
      <div class="row">${c.done ? '' : btn('done', c.id, 'Mark done')}${btn('delCompliance', c.id, 'Remove')}${/^https:\/\//.test(c.source_url || '') ? html`<a href="${c.source_url}" target="_blank" rel="noopener noreferrer">Official source</a>` : ''}</div></div>`)}`;
  },
  reports() {
    const { inc, exp } = totals();
    const years = [...new Set([new Date().getFullYear(), ...D.payments.map(p => +p.paid_on.slice(0, 4)), ...D.expenses.filter(e => e.paid_on).map(e => +e.paid_on.slice(0, 4))])].sort().reverse();
    const groups = [...D.properties.map(p => [p.id, p.name]), [null, 'Not tied to a building']];
    return html`<h2>Income and expense report</h2><p class="mut">Cash basis, for your accountant. This is not a tax return.</p>
    <div class="row"><select id="year" aria-label="Year">${opts(years.map(y => [y, y]), year)}</select>${btn('csv', '', 'Download CSV', '')}</div>
    ${groups.map(([id, name]) => {
      const i = inc.filter(x => (x.property_id || null) === id), e = exp.filter(x => (x.property_id || null) === id);
      if (!i.length && !e.length) return '';
      const ded = e.filter(x => !NOT_DEDUCTIBLE.includes(x.category)), non = e.filter(x => NOT_DEDUCTIBLE.includes(x.category));
      const rows = list => CATS.map(c => [c, sum(list.filter(x => x.category === c))]).filter(r => r[1]).map(([c, v]) => html`<tr><td>${label(c)}</td><td class="num">${money(v)}</td></tr>`);
      return html`<div class="card"><h3>${name}</h3><table><tbody><tr><td><b>Income collected</b></td><td class="num"><b>${money(sum(i))}</b></td></tr>${rows(ded)}<tr><td><b>Net before depreciation</b></td><td class="num"><b>${money(sum(i) - sum(ded))}</b></td></tr></tbody></table>
        ${non.length ? html`<p class="mut">Paid but not deducted above (accountant handles):</p><table><tbody>${rows(non)}</tbody></table>` : ''}</div>`;
    })}
    ${inc.length || exp.length ? '' : html`<p class="mut">No money recorded for ${year}.</p>`}`;
  },
  handover() {
    const areas = [...new Set(D.handover_questions.map(q => q.area))];
    const left = D.handover_questions.filter(q => !q.answer).length;
    return html`<h2>Handover from Dad</h2><p class="mut">${left} of ${D.handover_questions.length} unanswered. Take one area per sitting. Don't type passwords or account numbers here.</p>
    ${areas.map(a => html`<h2>${a}</h2>${D.handover_questions.filter(q => q.area === a).map(q => html`<div class="card"><h3>${q.question}</h3>${form('answer', area('answer', 'Answer', q.answer), 'Save', q.id)}</div>`)}`)}
    <div class="card">${form('addQuestion', [field('area', 'Area', 'text', '', 'required'), field('question', 'Question', 'text', '', 'required')], 'Add question')}</div>`;
  },
  settings() {
    const s = D.settings[0] || {};
    return html`<h2>Buildings and units</h2><div class="card">${table(['Building', 'Address', 'Units'], D.properties.map(p => html`<tr><td>${p.name}</td><td>${p.address}</td><td>${D.units.filter(u => u.property_id === p.id).map(u => u.label).join(', ')}</td></tr>`))}
      <details><summary>Add a building</summary>${form('addProperty', [field('name', 'Short name', 'text', '', 'required'), field('address', 'Address')], 'Add')}</details>
      <details><summary>Add units</summary>${form('addUnits', [select('property_id', 'Building', D.properties.map(p => [p.id, p.name])), field('labels', 'Unit numbers, separated by commas', 'text', '', 'required')], 'Add')}</details></div>
    <h2>Tenant portal</h2><div class="card">${form('settings', [area('payment_instructions', 'How to pay (tenants see this)', s.payment_instructions), field('emergency_phone', 'Emergency phone', 'tel', s.emergency_phone), select('online_payments_enabled', 'Online bank payments (needs Stripe setup)', [['false', 'Off'], ['true', 'On']], s.online_payments_enabled)], 'Save')}</div>
    <h2>Admins</h2><div class="card"><p class="mut">Admins see and change everything.</p>${table(['Google email'], D.admins.map(a => html`<tr><td>${a.email}</td></tr>`))}${form('addAdmin', field('email', 'Add admin (Google email)', 'email', '', 'required'), 'Add')}</div>`;
  }
};
function paymentTable(list) {
  return table(['Date', 'Tenant', 'How', 'Status', 'Amount', ''], list.map(p => html`<tr><td>${p.paid_on}</td><td>${tName(p.tenant_id)}</td><td>${label(p.method)} <span class="mut">${p.reference}</span></td><td>${p.status}</td><td class="num">${money(p.amount)}</td><td class="row">${p.status === 'reported' ? btn('confirm', p.id, 'Confirm received') : ''}${p.status !== 'void' ? btn('voidPay', p.id, 'Void') : ''}</td></tr>`));
}

function downloadCsv() {
  const { inc, exp } = totals();
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const rows = [['date', 'type', 'property', 'category', 'who', 'amount', 'reference_or_note'],
    ...inc.map(p => [p.paid_on, 'income', propName(p.property_id), p.method, tName(p.tenant_id), p.amount, p.reference]),
    ...exp.map(e => [e.paid_on, 'expense', propName(e.property_id), e.category, e.vendor, e.amount, e.note])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `ledger-${year}.csv`; a.click(); URL.revokeObjectURL(a.href);
}

/* ---------- actions ---------- */
const upd = async (t, id, v) => check(await sb.from(t).update(v).eq('id', id).select().single());
const ins = async (t, v) => check(await sb.from(t).insert(v));
const clean = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() === '' ? null : x.trim()]));
const tenantValues = v => ({ ...v, email: v.email.toLowerCase(), security_deposit: v.security_deposit ?? 0 });

const FORMS = {
  report: v => ins('payments', { ...v, tenant_id: D.tenant.id, status: 'reported' }),
  repair: v => ins('repair_requests', { ...v, tenant_id: D.tenant.id }),
  addTenant: v => ins('tenants', tenantValues(v)),
  editTenant: (v, id) => upd('tenants', id, tenantValues(v)),
  postRent: async v => { const n = check(await sb.rpc('post_rent', { month: v.month + '-01' })); return `Posted ${n} rent charge(s).`; },
  addPayment: v => ins('payments', v),
  addCharge: v => ins('charges', v),
  addExpense: v => ins('expenses', v),
  addCompliance: v => ins('compliance_items', v),
  repairUpdate: async ({ note, ...v }, id) => { await upd('repair_requests', id, { ...v, completed_at: v.status === 'done' ? new Date().toISOString() : null }); check(await sb.from('repair_notes').upsert({ request_id: id, note })); },
  answer: (v, id) => upd('handover_questions', id, v),
  addQuestion: v => ins('handover_questions', { ...v, sort: 100 }),
  addProperty: v => ins('properties', v),
  addUnits: v => ins('units', v.labels.split(',').map(l => l.trim()).filter(Boolean).map(l => ({ property_id: v.property_id, label: l }))),
  settings: v => upd('settings', 1, { ...v, online_payments_enabled: v.online_payments_enabled === 'true' }),
  addAdmin: v => { if (!confirm(`Give ${v.email} full access to everything?`)) return 'Cancelled.'; return ins('admins', { email: v.email.toLowerCase() }); }
};

const ACTS = {
  logout: async () => { await sb.auth.signOut(); location.reload(); },
  pay: async () => { const { data, error } = await sb.functions.invoke('create-checkout'); if (error || !data?.url) throw new Error('Online payment is not available right now.'); location.href = data.url; },
  hold: id => upd('tenants', id, { hold_payments: !by(D.tenants, id).hold_payments }),
  active: id => confirm('Change this tenant\'s portal access?') && upd('tenants', id, { active: !by(D.tenants, id).active }),
  confirm: id => upd('payments', id, { status: 'confirmed' }),
  voidPay: id => confirm('Void this payment? It stays in the record but no longer counts.') && upd('payments', id, { status: 'void' }),
  voidCharge: id => confirm('Void this charge?') && upd('charges', id, { voided: true }),
  paid: id => upd('expenses', id, { paid_on: today() }),
  delExpense: async id => confirm('Delete this expense?') && check(await sb.from('expenses').delete().eq('id', id)),
  done: id => upd('compliance_items', id, { done: true, done_at: new Date().toISOString() }),
  delCompliance: async id => confirm('Remove this item?') && check(await sb.from('compliance_items').delete().eq('id', id)),
  csv: async () => downloadCsv()
};

const fail = e => toast(e.code === '23505' ? 'That already exists.' : e.message || 'Something went wrong.');
document.addEventListener('submit', async ev => {
  const f = ev.target.closest('[data-form]'); if (!f) return;
  ev.preventDefault();
  const b = f.querySelector('button'); b.disabled = true;
  try {
    const msg = await FORMS[f.dataset.form](clean(Object.fromEntries(new FormData(f))), f.dataset.id);
    toast(typeof msg === 'string' ? msg : 'Saved.'); await render();
  } catch (e) { fail(e); b.disabled = false; }
});
document.addEventListener('click', async ev => {
  const t = ev.target.closest('[data-tab]'), a = ev.target.closest('[data-act]');
  try {
    if (t) { tab = t.dataset.tab; await render(); }
    else if (a) { a.disabled = true; await ACTS[a.dataset.act](a.dataset.id); a.disabled = false; if (!['logout', 'pay', 'csv'].includes(a.dataset.act)) await render(); }
  } catch (e) { if (a) a.disabled = false; fail(e); }
});
document.addEventListener('change', async ev => { if (ev.target.id === 'year') { year = +ev.target.value; await render(); } });
boot().catch(e => { $('#app').textContent = 'Could not load: ' + e.message; });
