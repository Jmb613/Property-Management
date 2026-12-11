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
// Which buildings the owner is looking at. Empty means all of them.
let picked = (() => { try { return JSON.parse(localStorage.getItem('buildings') || '[]'); } catch { return []; } })();
const savePicked = () => { try { localStorage.setItem('buildings', JSON.stringify(picked)); } catch { /* optional convenience */ } };

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  $('#nav').innerHTML = '';
  if (!session) {
    $('#who').innerHTML = '';
    document.body.dataset.view = 'login';
    const brand = window.BRAND || {};
    $('#app').innerHTML = html`<div class="signin"><div class="signin-hero"><div class="signin-art" aria-hidden="true"></div><h1>${brand.title || 'Welcome home.'}</h1><p>${brand.sub || 'Resident services for your building.'}</p></div><div class="card signin-box"><h2>Sign in</h2><p>Use the Google account your property manager has on file.</p><div id="gbtn">Loading Google sign-in…</div><p class="mut"><a href="privacy.html">Privacy policy</a></p></div></div>`;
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
  if (me.admin) return renderAdmin();
  return renderTenant();
}

/* ---------- tenant ---------- */
const PAGES = [['home', 'Home'], ['pay', 'Pay'], ['repairs', 'Repairs'], ['payments', 'Charges'], ['residence', 'Documents']];
const day = (d, opts = { month: 'short', day: 'numeric', year: 'numeric' }) => d ? new Date(String(d).slice(0, 10) + 'T12:00').toLocaleDateString('en-US', opts) : '';
const STAGE = { new: 0, scheduled: 1, in_progress: 1, done: 2, closed: 2 };
const daysUntil = d => Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
const addDays = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('en-CA'); };
const leaseBtn = (id, text) => html`<button type="button" class="small" data-act="viewLease" data-id="${id}">${text}</button>`;
const go = (page, text, cls = '') => html`<button type="button" class="${cls}" data-tab="${page}">${text}</button>`;

// Confirmed money pays the oldest charges first, so each month can say whether it is paid.
function ledger(charges, payments) {
  let money_ = Math.round(sum(payments.filter(x => x.status === 'confirmed')) * 100);
  return [...charges].sort((a, b) => a.due_date.localeCompare(b.due_date)).map(c => {
    const cents = Math.round(c.amount * 100), covered = Math.max(0, Math.min(cents, money_));
    money_ -= covered;
    return { ...c, owed: (cents - covered) / 100 };
  });
}

function repairCard(r) {
  const at = STAGE[r.status] ?? 0;
  return html`<article class="card"><h3>${r.title}</h3><div class="mut">Sent ${day(r.created_at)}${r.urgency === 'normal' ? '' : ', ' + r.urgency}</div>
    <ol class="track">${['Received', 'Scheduled', 'Fixed'].map((s, i) => html`<li class="${i <= at ? 'done' : ''}">${s}</li>`)}</ol>
    ${r.description ? html`<p class="pre">${r.description}</p>` : ''}${r.owner_reply ? html`<p class="pre"><b>Management:</b> ${r.owner_reply}</p>` : ''}</article>`;
}

async function renderTenant() {
  const [t, units, props, charges, payments, repairs, settings, receipts, documents] = await Promise.all([
    all('tenants'), all('units'), all('properties'), all('charges', 'due_date', false),
    all('payments', 'paid_on', false), all('repair_requests', 'created_at', false), all('settings'), all('receipts', 'number', false), all('documents', 'uploaded_at', false)]);
  const who = t[0], s = settings[0] || {}, u = units[0], p = props[0];
  D = { tenant: who, receipts, documents };
  const page = PAGES.some(x => x[0] === tab) ? tab : 'home';
  const live = charges.filter(c => !c.voided);
  const bal = Math.round((sum(live) - sum(payments.filter(x => x.status === 'confirmed'))) * 100) / 100;
  const waiting = sum(payments.filter(x => x.status === 'reported' || x.status === 'processing'));
  const processing = sum(payments.filter(x => x.status === 'processing'));
  const canPay = s.online_payments_enabled && !who.hold_payments && bal - processing >= 0.5;
  const now = new Date(), thisMonth = today().slice(0, 7);
  const months = ledger(live, payments);
  const monthName = now.toLocaleDateString('en-US', { month: 'long' });
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextIso = next.toLocaleDateString('en-CA');
  const nextRent = who.monthly_rent > 0 && (!who.lease_end || who.lease_end >= nextIso) && !live.some(c => c.kind === 'rent' && c.due_date >= nextIso);
  const billed = months.some(c => c.due_date.startsWith(thisMonth));

  const state = bal > 0 ? (waiting >= bal ? ['wait', 'Payment sent, waiting to be confirmed'] : ['due', 'Due now'])
    : billed ? ['ok', `${monthName} is paid`] : ['ok', 'Nothing due right now'];
  const status = html`<section class="card status ${state[0]}">
    <div class="state">${state[1]}</div>
    <div class="amount">${money(bal > 0 ? bal : 0)}</div>
    ${bal < 0 ? html`<p>You have a ${money(-bal)} credit.</p>` : ''}
    ${waiting && state[0] === 'due' ? html`<p class="mut">${money(waiting)} sent, waiting to be confirmed.</p>` : ''}
    ${nextRent ? html`<p class="mut">Next rent: ${money(who.monthly_rent)} on ${day(nextIso, { month: 'long', day: 'numeric' })}. To pay ahead, ask management first.</p>` : ''}
    ${state[0] === 'due' ? go('pay', 'Pay rent', 'primary wide-btn') : ''}
  </section>`;

  const year_ = now.getFullYear();
  const bars = Array.from({ length: 12 }, (_, i) => {
    const key = `${year_}-${String(i + 1).padStart(2, '0')}`, rows = months.filter(c => c.due_date.startsWith(key));
    const total = sum(rows), owed = sum(rows.map(r => ({ amount: r.owed })));
    const kind = !rows.length ? 'none' : owed === 0 ? 'ok' : owed < total ? 'part' : 'due';
    const name = new Date(year_, i, 1).toLocaleDateString('en-US', { month: 'short' });
    const says = { none: 'no charge', ok: 'paid', part: 'partly paid', due: 'not paid' }[kind];
    return html`<li class="${kind}${key === thisMonth ? ' current' : ''}" title="${name}: ${says}"><i aria-hidden="true">${{ none: '–', ok: '✓', part: '½', due: '!' }[kind]}</i><span>${name}</span><span class="sr">${says}</span></li>`;
  });

  const activity = [
    ...live.map(c => ({ date: c.due_date, what: c.description || label(c.kind), amount: money(c.amount), cls: '' })),
    ...payments.filter(x => x.status !== 'void').map(x => ({ date: x.paid_on, what: `Payment by ${label(x.method)}`, amount: money(x.amount), cls: x.status === 'confirmed' ? 'paid' : 'pending', note: x.status === 'confirmed' ? 'received' : x.status === 'processing' ? 'processing' : 'waiting to be confirmed' }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  const list = rows => rows.length ? html`<ul class="rows">${rows.map(r => html`<li><span>${r.what}<small>${day(r.date)}${r.note ? ', ' + r.note : ''}</small></span><b class="${r.cls}">${r.amount}</b></li>`)}</ul>` : html`<p class="mut">Nothing yet.</p>`;

  const open = repairs.filter(r => STAGE[r.status] < 2);
  const emergency = s.emergency_phone ? html`<p class="warn">Gas, fire, flood or no heat? Call 911 if anyone is in danger, then ${s.emergency_phone}. Don't rely on this form.</p>` : html`<p class="warn">In an emergency call 911 or phone management. Don't rely on this form.</p>`;

  const left = who.lease_end ? daysUntil(who.lease_end) : null;
  const reminder = left !== null && left >= 0 && left <= 90 ? html`<div class="card remind"><h3>Your lease ends ${day(who.lease_end)}</h3><p>${left === 0 ? 'That is today.' : left === 1 ? 'That is tomorrow.' : `That is in ${left} days.`} Please contact management about renewal.</p><p class="mut">A courtesy reminder, not a legal notice.</p></div>` : '';
  const views = {
    home: () => html`${reminder}<div class="cols"><div>${status}<h2>${year_} rent</h2><ul class="year">${bars}</ul></div>
      <div><h2>Repairs</h2>${open.length ? open.slice(0, 2).map(repairCard) : html`<p class="mut">No open repairs.</p>`}${go('repairs', 'Report a problem')}
      <h2>Recent activity</h2>${list(activity.slice(0, 4))}</div></div>`,
    pay: () => html`<div class="cols"><div>${status}${canPay ? html`<p><button class="primary wide-btn" data-act="pay">Pay ${money(bal - processing)} from bank account</button></p>` : ''}</div>
      <div>${who.hold_payments ? html`<p class="card">Please contact management before sending a payment.</p>` : html`<h2>How to pay</h2><p class="pre">${s.payment_instructions || 'Contact management for how to pay.'}</p>
      <h2>Tell us you paid</h2><div class="card">${form('report', [field('amount', 'Amount', 'number', bal > 0 ? (bal - waiting > 0 ? (bal - waiting).toFixed(2) : '') : '', 'required min="0.01" step="0.01" inputmode="decimal"'), field('paid_on', 'Date sent', 'date', today(), 'required'), select('method', 'How', METHODS), field('reference', 'Check or confirmation number')], 'Send to management')}<p class="mut">It counts once management confirms it arrived.</p></div>`}</div></div>`,
    repairs: () => html`<div class="cols"><div><h2>New request</h2>${emergency}<div class="card">${form('repair', [field('title', 'What is wrong?', 'text', '', 'required maxlength="150"'), select('urgency', 'Urgency', ['normal', 'urgent', 'emergency']), area('description', 'Details')], 'Send request')}</div></div>
      <div><h2>Your requests</h2>${repairs.length ? repairs.map(repairCard) : html`<p class="mut">No requests yet.</p>`}</div></div>`,
    payments: () => html`<h2>Charges and payments</h2><div class="card">${list(activity)}</div>${D.receipts.length ? html`<h2>Receipts</h2><div class="card">${receiptList(D.receipts)}</div>` : ''}`,
    residence: () => html`<h2>Lease and documents</h2><div class="card">${who.lease_file || documents.length ? html`<ul class="rows">${who.lease_file ? html`<li><span>My lease</span>${leaseBtn(who.id, 'View')}</li>` : ''}${documents.map(d => html`<li><span>${d.title}<small>${day(d.uploaded_at)}</small></span>${btn('viewDoc', d.id, 'View')}</li>`)}</ul>` : html`<p class="mut">Nothing has been uploaded yet.</p>`}</div><h2>Your residence</h2><div class="card"><ul class="rows">${[['Name', who.full_name], ['Building', p?.name], ['Unit', u?.label], ['Monthly rent', money(who.monthly_rent)], ['Security deposit', money(who.security_deposit)], ['Lease ends', day(who.lease_end)], ['Emergency phone', s.emergency_phone]].filter(x => x[1]).map(([k, v]) => html`<li><span>${k}</span><b>${v}</b></li>`)}</ul></div>`
  };
  $('#nav').innerHTML = html`${PAGES.map(([k, v]) => go(k, v, k === page ? 'on' : ''))}`;
  $('#app').innerHTML = html`${page === 'home' ? html`<p class="hello">${who.full_name}<span class="mut">${p?.name}, unit ${u?.label}</span></p>` : ''}${views[page]()}`;
}

/* ---------- admin ---------- */
const TABS = ['overview', 'tenants', 'money', 'expenses', 'repairs', 'compliance', 'reports', 'handover', 'settings'];
async function renderAdmin() {
  const names = ['properties', 'units', 'tenants', 'tenant_balances', 'charges', 'payments', 'expenses', 'repair_requests', 'repair_notes', 'compliance_items', 'handover_questions', 'settings', 'admins', 'receipts', 'documents'];
  const orders = { properties: 'name', units: 'label', tenants: 'full_name', tenant_balances: 'tenant_id', charges: 'due_date', payments: 'paid_on', expenses: 'created_at', repair_requests: 'created_at', repair_notes: 'request_id', compliance_items: 'due_date', handover_questions: 'sort', admins: 'email', receipts: 'number', documents: 'uploaded_at' };
  const res = await Promise.all(names.map(async n => {
    if (n === 'repair_notes' || n === 'admins' || n === 'tenant_balances') return check(await sb.from(n).select('*'));
    return all(n, orders[n], !['charges', 'payments', 'expenses', 'repair_requests'].includes(n));
  }));
  D = Object.fromEntries(names.map((n, i) => [n, res[i]]));
  D.mailReady = (await sb.rpc('mail_ready')).data === true;
  D.allProperties = D.properties; D.allUnits = D.units;
  picked = picked.filter(id => D.properties.some(p => p.id === id));
  if (picked.length) { // everything below follows the buildings chosen at the top
    const inB = id => picked.includes(id);
    D.properties = D.properties.filter(p => inB(p.id));
    D.units = D.units.filter(u => inB(u.property_id));
    const unitIds = new Set(D.units.map(u => u.id));
    D.tenants = D.tenants.filter(t => unitIds.has(t.unit_id));
    const tenantIds = new Set(D.tenants.map(t => t.id));
    for (const n of ['tenant_balances', 'charges', 'payments', 'receipts', 'repair_requests', 'documents']) D[n] = D[n].filter(x => tenantIds.has(x.tenant_id));
    D.expenses = D.expenses.filter(e => inB(e.property_id));
    D.compliance_items = D.compliance_items.filter(c => !c.property_id || inB(c.property_id));
  }
  const bar = D.allProperties.length > 1 ? html`<div class="filter" role="group" aria-label="Buildings"><span class="mut">Buildings</span>${D.allProperties.map(p => html`<button type="button" class="small chip${picked.includes(p.id) ? ' on' : ''}" aria-pressed="${picked.includes(p.id)}" data-act="pick" data-id="${p.id}">${p.name}</button>`)}${picked.length ? btn('pickAll', '', 'Show all') : html`<span class="mut">Showing all</span>`}</div>` : '';
  $('#nav').innerHTML = html`${TABS.map(t => html`<button data-tab="${t}" class="${t === tab ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`)}`;
  $('#app').innerHTML = html`${bar}${VIEWS[tab]()}`;
}

const by = (list, id, key = 'id') => list.find(x => x[key] === id);
const propName = id => by(D.properties, id)?.name || 'All / unassigned';
const unitName = id => { const u = by(D.units, id); return u ? `${propName(u.property_id)} #${u.label}` : 'No unit'; };
const tName = id => by(D.tenants, id)?.full_name || '?';
const balance = id => { const b = by(D.tenant_balances, id, 'tenant_id'); return b ? Math.round((b.charged - b.paid) * 100) / 100 : 0; };
const propOpts = () => [['', 'All / not specific'], ...D.allProperties.map(p => [p.id, p.name])];
const unitOpts = () => D.allUnits.map(u => [u.id, `${by(D.allProperties, u.property_id)?.name || ''} #${u.label}`]);
const tenantOpts = () => D.tenants.map(t => [t.id, `${t.full_name} (${unitName(t.unit_id)})${t.active ? '' : ' - moved out'}`]);

const tenantFields = t => [field('full_name', 'Legal name', 'text', t.full_name, 'required'), field('email', 'Google account email', 'email', t.email, 'required'), field('phone', 'Phone', 'tel', t.phone),
  select('unit_id', 'Unit', unitOpts(), t.unit_id), field('monthly_rent', 'Monthly rent', 'number', t.monthly_rent, 'required min="0" step="0.01"'), field('security_deposit', 'Security deposit held', 'number', t.security_deposit ?? 0, 'min="0" step="0.01"'),
  field('lease_start', 'Lease start', 'date', t.lease_start), field('lease_end', 'Lease end', 'date', t.lease_end)];

const paymentFields = () => [field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01" inputmode="decimal"'), field('paid_on', 'Date received', 'date', today(), 'required'),
  select('method', 'Cash or check?', METHODS, 'cash'), field('reference', 'Check / money order number'),
  html`<label>Photo of the check or cash (optional)<input name="photo" type="file" accept="image/jpeg,image/png,application/pdf"></label>`];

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
    const ending = D.tenants.filter(t => t.active && t.lease_end && daysUntil(t.lease_end) <= 150).sort((a, b) => a.lease_end.localeCompare(b.lease_end));
    return html`<h2>This month</h2><div class="grid stats">
      <div class="card"><div class="mut">Collected</div><div class="big">${money(sum(got))}</div></div>
      <div class="card"><div class="mut">Expenses paid</div><div class="big">${money(sum(spent))}</div></div>
      <div class="card"><div class="mut">Owed by tenants</div><div class="big">${money(owing.reduce((a, t) => a + balance(t.id), 0))}</div></div>
      <div class="card"><div class="mut">Open repairs</div><div class="big">${open.length}</div></div></div>
    ${!D.allProperties.length ? html`<div class="card"><h3>Start here</h3><p>Settings: add a building and its units. Tenants: add each tenant. Money: post this month's rent.</p></div>` : ''}
    <h2>Needs attention</h2>
    <div class="card"><h3>Leases ending (next 150 days)</h3>${table(['Tenant', 'Lease ends', 'Send renewal or notice by', ''], ending.map(t => { const by_ = addDays(t.lease_end, -90); return html`<tr><td>${t.full_name}</td><td>${t.lease_end}</td><td class="${by_ < today() ? 'bad' : ''}">${by_}${by_ < today() ? ' (passed)' : ''}</td><td><a href="mailto:${t.email}?subject=${encodeURIComponent('Your lease ends ' + day(t.lease_end))}&body=${encodeURIComponent(`Hello ${t.full_name},\n\nThis is a reminder that your lease ends on ${day(t.lease_end)}. Please contact me about renewal.\n\nThank you`)}">Email reminder</a></td></tr>`; }), 'No leases ending soon.')}<p class="mut">The 90-day date is a safety rule, not legal advice. A reminder is not a legal notice.</p></div>
    <div class="card"><h3>Filings and deadlines (next 45 days)</h3>${table(['Due', 'Item'], due.map(c => html`<tr><td class="${c.due_date < today() ? 'bad' : ''}">${c.due_date}</td><td>${c.title}</td></tr>`))}</div>
    <div class="card"><h3>Payments to confirm</h3>${paymentTable(reported)}</div>
    <div class="card"><h3>Unpaid bills</h3>${expenseTable(bills)}</div>
    <div class="card"><h3>Balances owed</h3>${table(['Tenant', 'Unit', 'Owes'], owing.map(t => html`<tr><td>${t.full_name}</td><td>${unitName(t.unit_id)}</td><td class="num">${money(balance(t.id))}</td></tr>`))}</div>`;
  },
  tenants() {
    return html`<h2>Tenants</h2><div class="card"><details><summary>Add a tenant</summary>${D.allUnits.length ? form('addTenant', tenantFields({}), 'Create account') : html`<p>Add a building and unit under Settings first.</p>`}</details></div>
    ${D.tenants.map(t => html`<div class="card"><h3>${t.full_name} ${t.active ? '' : html`<span class="bad">(moved out)</span>`}</h3>
      <div class="mut">${unitName(t.unit_id)} · ${t.email} · rent ${money(t.monthly_rent)} · deposit ${money(t.security_deposit)} · balance ${money(balance(t.id))}${t.lease_end ? ` · lease ends ${t.lease_end}` : ''}</div>
      ${t.hold_payments ? html`<p class="bad">Payment hold is ON</p>` : ''}
      <div class="row">${btn('hold', t.id, t.hold_payments ? 'Lift payment hold' : 'Put payment hold')}${btn('active', t.id, t.active ? 'Mark moved out' : 'Reactivate')}</div>
      <div class="lease">${t.lease_file ? leaseBtn(t.id, 'View lease') : html`<span class="mut">No lease uploaded.</span>`}<label>${t.lease_file ? 'Replace lease' : 'Upload lease'} (PDF or photo)<input type="file" accept="application/pdf,image/jpeg,image/png" data-lease="${t.id}"></label></div>
      <div class="docs"><h4>Documents tenant can see</h4>${D.documents.filter(d => d.tenant_id === t.id).map(d => html`<div class="row"><span>${d.title}</span>${btn('viewDoc', d.id, 'View')}${btn('delDoc', d.id, 'Delete')}</div>`)}
        <details><summary>Upload a document</summary>${form('addDoc', [field('title', 'Name (for example House rules)', 'text', '', 'required maxlength="150"'), html`<label>File (PDF or photo, up to 15 MB)<input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required></label>`], 'Upload', t.id)}</details></div>
      <details><summary>Add cash or check payment</summary>${form('addPayment', paymentFields(), 'Save payment', t.id)}</details>
      <details><summary class="mut">Edit</summary>${form('editTenant', tenantFields(t), 'Save', t.id)}</details></div>`)}`;
  },
  money() {
    return html`<h2>Rent and payments</h2>
    <div class="card"><h3>Post monthly rent</h3><p class="mut">Charges every active tenant once for the month. Safe to press twice. Full month, no proration.</p>${form('postRent', field('month', 'Month', 'month', today().slice(0, 7), 'required'), 'Post rent')}</div>
    <div class="card"><details><summary>Add cash or check payment</summary>${form('addPayment', [select('tenant_id', 'Tenant', tenantOpts()), ...paymentFields()], 'Save payment')}<p class="mut">Don't record security deposits here; they aren't income. Enter them on the tenant.</p></details></div>
    <div class="card"><details><summary>Add a charge (utility, late fee, opening balance)</summary>${form('addCharge', [select('tenant_id', 'Tenant', tenantOpts()), select('kind', 'Type', ['utility', 'late_fee', 'other']), field('amount', 'Amount', 'number', '', 'required min="0.01" step="0.01"'), field('due_date', 'Due', 'date', today(), 'required'), field('description', 'Description')], 'Add charge')}<p class="mut">NY late fee limit: lesser of $50 or 5% of monthly rent, only after a 5-day grace period.</p></details></div>
    <div class="card"><h3>Payments</h3>${paymentTable(D.payments)}</div>
    <div class="card"><h3>Receipts</h3>${D.settings[0]?.receipt_signer && D.settings[0]?.receipt_title ? html`<p class="mut">Made and emailed when a payment is recorded or confirmed. Cash handed to you in person: also print, sign and hand it over right then.</p>` : html`<p class="bad">Receipts are not being emailed. Add your name and title in Settings.</p>`}${receiptList([...D.receipts].reverse())}</div>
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
    return html`<h2>Automatic emails</h2><div class="card"><p class="${D.mailReady ? '' : 'bad'}">${D.mailReady ? 'On. Sent each morning from your Gmail.' : 'Off until you add a Google app password.'}</p>
    <p class="mut">Tenants: rent 3 days before the 1st, and lease ending 90 days ahead. You: lease deadline 120 days ahead, and unpaid rent after 5 days. Nothing goes to a tenant on payment hold.</p>
    ${form('mailPassword', html`<label>Google app password (16 letters)<input name="password" type="password" autocomplete="off" required></label>`, 'Save password')}
    <p><a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">Create the app password</a></p>
    ${D.mailReady ? html`<p>${btn('testMail', '', 'Send test email')}</p>` : ''}</div>
    <h2>Receipts and copies</h2><div class="card">${form('receiptSettings', [field('receipt_signer', 'Your name, as it signs receipts', 'text', s.receipt_signer, 'required'), field('receipt_title', 'Your title (for example Managing Agent)', 'text', s.receipt_title, 'required'), field('copy_email', 'Send copies of tenant emails to (blank = your admin Gmail)', 'email', s.copy_email)], 'Save')}<p class="mut">Saving your name signs each receipt electronically with it.</p></div>
    <h2>Buildings and units</h2><div class="card">${table(['Building', 'Address', 'Units'], D.allProperties.map(p => html`<tr><td>${p.name}</td><td>${p.address}</td><td>${D.allUnits.filter(u => u.property_id === p.id).map(u => u.label).join(', ')}</td></tr>`))}
      <details><summary>Add a building</summary>${form('addProperty', [field('name', 'Short name', 'text', '', 'required'), field('address', 'Address')], 'Add')}</details>
      <details><summary>Add units</summary>${form('addUnits', [select('property_id', 'Building', D.allProperties.map(p => [p.id, p.name])), field('labels', 'Unit numbers, separated by commas', 'text', '', 'required')], 'Add')}</details></div>
    <h2>Tenant portal</h2><div class="card">${form('settings', [area('payment_instructions', 'How to pay (tenants see this)', s.payment_instructions), field('emergency_phone', 'Emergency phone', 'tel', s.emergency_phone), select('online_payments_enabled', 'Online bank payments (needs Stripe setup)', [['false', 'Off'], ['true', 'On']], s.online_payments_enabled)], 'Save')}</div>
    <h2>Admins</h2><div class="card"><p class="mut">Admins see and change everything.</p>${table(['Google email'], D.admins.map(a => html`<tr><td>${a.email}</td></tr>`))}${form('addAdmin', field('email', 'Add admin (Google email)', 'email', '', 'required'), 'Add')}</div>`;
  }
};
const receiptList = rows => rows.length ? html`<ul class="rows">${rows.map(r => html`<li><span>No. ${r.number}, ${r.tenant_name}<small>${money(r.amount)} on ${day(r.received_on)}, ${r.voided_at ? 'VOID' : r.emailed_at ? 'emailed' : 'not emailed yet'}</small></span><button type="button" class="small" data-act="viewReceipt" data-id="${r.id}">View</button></li>`)}</ul>` : html`<p class="mut">No receipts yet.</p>`;

function paymentTable(list) {
  return table(['Date', 'Tenant', 'How', 'Status', 'Amount', ''], list.map(p => html`<tr><td>${p.paid_on}</td><td>${tName(p.tenant_id)}</td><td>${label(p.method)} <span class="mut">${p.reference}</span></td><td>${p.status}</td><td class="num">${money(p.amount)}</td><td class="row">${p.status === 'reported' ? btn('confirm', p.id, 'Confirm received') : ''}${p.proof_file ? btn('viewProof', p.id, 'Photo') : ''}${p.status !== 'void' ? btn('voidPay', p.id, 'Void') : ''}</td></tr>`));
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
const clean = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x !== 'string' ? x : x.trim() === '' ? null : x.trim()]));
const tenantValues = v => ({ ...v, email: v.email.toLowerCase(), security_deposit: v.security_deposit ?? 0 });

const FORMS = {
  report: async v => { await ins('payments', { ...v, tenant_id: D.tenant.id, status: 'reported' }); return 'Sent to management.'; },
  repair: async v => { await ins('repair_requests', { ...v, tenant_id: D.tenant.id }); return 'Request sent.'; },
  addTenant: v => ins('tenants', tenantValues(v)),
  editTenant: (v, id) => upd('tenants', id, tenantValues(v)),
  postRent: async v => { const n = check(await sb.rpc('post_rent', { month: v.month + '-01' })); return `Posted ${n} rent charge(s).`; },
  addDoc: async ({ title, file }, id) => {
    if (!file?.size) throw new Error('Choose a file.');
    if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB.');
    const ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[file.type];
    if (!ext) throw new Error('Use a PDF, JPG or PNG.');
    const path = `${id}/docs/${Date.now()}.${ext}`;
    check(await sb.storage.from('leases').upload(path, file, { contentType: file.type }));
    check(await sb.from('documents').insert({ tenant_id: id, title, file: path }));
    return 'Document uploaded. The tenant can see it now.';
  },
  addPayment: async ({ photo, ...v }, id) => {
    const tenant_id = v.tenant_id || id;
    let proof_file = null;
    if (photo?.size) {
      proof_file = `${tenant_id}/${Date.now()}.${photo.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'}`;
      check(await sb.storage.from('proofs').upload(proof_file, photo, { contentType: photo.type }));
    }
    await ins('payments', { ...v, tenant_id, proof_file });
    return 'Payment saved. It now shows on the tenant\'s account.';
  },
  addCharge: v => ins('charges', v),
  addExpense: v => ins('expenses', v),
  addCompliance: v => ins('compliance_items', v),
  repairUpdate: async ({ note, ...v }, id) => { await upd('repair_requests', id, { ...v, completed_at: v.status === 'done' ? new Date().toISOString() : null }); check(await sb.from('repair_notes').upsert({ request_id: id, note })); },
  answer: (v, id) => upd('handover_questions', id, v),
  addQuestion: v => ins('handover_questions', { ...v, sort: 100 }),
  addProperty: v => ins('properties', v),
  addUnits: v => ins('units', v.labels.split(',').map(l => l.trim()).filter(Boolean).map(l => ({ property_id: v.property_id, label: l }))),
  settings: v => upd('settings', 1, { ...v, online_payments_enabled: v.online_payments_enabled === 'true' }),
  receiptSettings: v => upd('settings', 1, v),
  mailPassword: async v => { check(await sb.rpc('set_mail_password', { password: v.password || '' })); return 'Saved. Now tap Send test email.'; },
  addAdmin: v => { if (!confirm(`Give ${v.email} full access to everything?`)) return 'Cancelled.'; return ins('admins', { email: v.email.toLowerCase() }); }
};

async function openPrivate(bucket, path) {
  const tabbed = window.open('', '_blank');
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 120);
  if (error) { tabbed?.close(); throw error; }
  if (tabbed) { tabbed.opener = null; tabbed.location = data.signedUrl; } else location.href = data.signedUrl;
}

const ACTS = {
  logout: async () => { await sb.auth.signOut(); location.reload(); },
  // The file is private: a link that works for two minutes is made on each view.
  viewLease: async id => openPrivate('leases', me.admin ? by(D.tenants, id)?.lease_file : D.tenant.lease_file),
  viewDoc: async id => openPrivate('leases', by(D.documents, id)?.file),
  delDoc: async id => {
    const d = by(D.documents, id);
    if (!confirm(`Delete "${d.title}"? The tenant will no longer see it.`)) return;
    await sb.storage.from('leases').remove([d.file]);
    check(await sb.from('documents').delete().eq('id', id));
  },
  pick: id => { picked = picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]; savePicked(); },
  pickAll: () => { picked = []; savePicked(); },
  viewProof: async id => openPrivate('proofs', by(D.payments, id)?.proof_file),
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
  testMail: async () => {
    const { data, error } = await sb.functions.invoke('send-reminders');
    if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error || 'Could not send the test email.');
    toast(`Test email sent to ${data.to}.`);
  },
  viewReceipt: async id => {
    const r = D.receipts.find(x => x.id === id);
    const box = document.createElement('div');
    box.id = 'receipt';
    box.innerHTML = html`<div class="paper"><h2>Rent receipt no. ${r.number}${r.voided_at ? ' (VOID)' : ''}</h2>${[['Date received', day(r.received_on)], ['Amount', money(r.amount)], ['Premises', r.premises], ['Period paid for', r.period], ['Paid by', `${label(r.method)} ${r.reference || ''}`], ['Received from', r.tenant_name], ['Received by', r.signer_name || ''], ['Title', r.signer_title || '']].map(([k, v]) => html`<p><b>${k}:</b> ${v}</p>`)}<p class="sign">Signature</p><div class="noprint row"><button type="button" class="primary" data-print>Print</button><button type="button" data-close>Close</button></div></div>`;
    box.addEventListener('click', e => { if (e.target.closest('[data-print]')) print(); if (e.target.closest('[data-close]')) box.remove(); });
    document.body.append(box);
  },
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
    if (t) { tab = t.dataset.tab; await render(); scrollTo(0, 0); }
    else if (a) { a.disabled = true; await ACTS[a.dataset.act](a.dataset.id); a.disabled = false; if (!['logout', 'pay', 'csv', 'viewLease', 'viewDoc', 'viewProof', 'viewReceipt'].includes(a.dataset.act)) await render(); }
  } catch (e) { if (a) a.disabled = false; fail(e); }
});
document.addEventListener('change', async ev => {
  const input = ev.target.closest('[data-lease]'); if (!input?.files[0]) return;
  const file = input.files[0], id = input.dataset.lease;
  try {
    if (file.size > 15 * 1024 * 1024) throw new Error('That file is over 15 MB.');
    toast('Uploading…');
    const path = `${id}/${Date.now()}.${{ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[file.type] || 'pdf'}`;
    check(await sb.storage.from('leases').upload(path, file, { contentType: file.type }));
    await upd('tenants', id, { lease_file: path });
    toast('Lease saved.'); await render();
  } catch (e) { fail(e); input.value = ''; }
});
document.addEventListener('change', async ev => { if (ev.target.id === 'year') { year = +ev.target.value; await render(); } });
boot().catch(e => { $('#app').textContent = 'Could not load: ' + e.message; });
