'use strict';
// Preview only: made-up data held in memory. Nothing here touches the real database.
(() => {
  const q = new URLSearchParams(location.search);
  const theme = THEMES.find(t => t.id === q.get('theme')) || THEMES[0];
  let view = ['login', 'owner', 'tenant'].includes(q.get('view')) ? q.get('view') : 'login';
  document.documentElement.dataset.theme = theme.id;
  document.body.className = `s-${theme.signin} l-${theme.nav} st-${theme.stats}`;
  document.getElementById('fonts').href = 'https://fonts.googleapis.com/css2?' + theme.fonts.map(f => 'family=' + f).join('&') + '&display=swap';
  window.BRAND = { title: theme.title, sub: theme.sub };
  window.CONFIG = { url: '', key: '', googleClientId: '' };

  const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  const month = day(0).slice(0, 8);
  const people = [['t1', 'Maya Rivera', 'u1', 'p1', 2350, 350], ['t2', 'Daniel Okafor', 'u2', 'p1', 2100, 2100], ['t3', 'Priya Shah', 'u3', 'p2', 2750, 0], ['t4', 'Leo Martin', 'u4', 'p2', 1980, 480]];
  const DB = {
    properties: [{ id: 'p1', name: '48 Alder Street', address: '48 Alder Street (sample)' }, { id: 'p2', name: 'The Linden', address: '210 Linden Avenue (sample)' }],
    units: [['u1', 'p1', '2A'], ['u2', 'p1', '3B'], ['u3', 'p2', '1F'], ['u4', 'p2', '4C']].map(([id, property_id, label]) => ({ id, property_id, label })),
    tenants: people.map(([id, full_name, unit_id, , rent]) => ({ id, full_name, unit_id, email: full_name.split(' ')[0].toLowerCase() + '@example.com', monthly_rent: rent, security_deposit: rent, active: true, hold_payments: false, lease_end: day(200) })),
    tenant_balances: people.map(([tenant_id, , , , rent, owes]) => ({ tenant_id, charged: rent, paid: rent - owes })),
    charges: people.map(([tenant_id, , , property_id, amount]) => ({ id: 'c' + tenant_id, tenant_id, property_id, kind: 'rent', description: 'Monthly rent', amount, due_date: month + '01', voided: false })),
    payments: people.filter(p => p[4] > p[5]).map(([tenant_id, , , property_id, rent, owes], i) => ({ id: 'y' + i, tenant_id, property_id, amount: rent - owes, paid_on: month + '0' + (i + 2), method: ['zelle', 'check', 'bank_transfer'][i], status: 'confirmed', reference: '10' + i }))
      .concat({ id: 'yr', tenant_id: 't4', property_id: 'p2', amount: 480, paid_on: day(0), method: 'zelle', status: 'reported' }),
    expenses: [['e1', 'p1', 'gas_heat', 'City Gas', 612, 4], ['e2', 'p2', 'repairs', 'Ace Plumbing', 340, 5], ['e3', 'p1', 'insurance', 'Harbor Insurance', 890, 2]].map(([id, property_id, category, vendor, amount, d]) => ({ id, property_id, category, vendor, amount, paid_on: month + '0' + d }))
      .concat({ id: 'e4', property_id: 'p2', category: 'water_sewer', vendor: 'Water Board', amount: 428, due_date: day(9), paid_on: null }),
    repair_requests: [{ id: 'r1', tenant_id: 't1', unit_id: 'u1', title: 'Kitchen sink is leaking', description: 'Water collects under the cabinet.', urgency: 'urgent', status: 'scheduled', owner_reply: 'The plumber is coming Thursday morning.', created_at: day(-2) }, { id: 'r2', tenant_id: 't3', unit_id: 'u3', title: 'Hallway light is out', description: 'Second floor landing.', urgency: 'normal', status: 'new', created_at: day(-1) }],
    repair_notes: [],
    compliance_items: [{ id: 'k1', title: 'Bed bug annual report', due_date: day(20), recurrence: 'annual', done: false, notes: 'Filing window closes at year end.' }, { id: 'k2', title: 'Property tax installment', due_date: day(25), recurrence: 'quarterly', done: false, notes: 'Pay online.' }],
    handover_questions: [{ id: 'q1', area: 'Rent', question: 'Where is rent deposited?', sort: 1 }, { id: 'q2', area: 'Repairs', question: 'Who do you call for heat?', sort: 2 }],
    settings: [{ id: 1, payment_instructions: 'Pay by check, money order or Zelle to the management office.', emergency_phone: '(555) 010-0142', online_payments_enabled: false }],
    admins: [{ email: 'owner@example.com' }],
    documents: [{ id: 'd1', tenant_id: 't1', title: 'House rules', file: 't1/docs/x.pdf', uploaded_at: day(-3) + 'T12:00:00Z' }, { id: 'd2', tenant_id: 't3', title: 'Parking agreement', file: 't3/docs/y.pdf', uploaded_at: day(-1) + 'T12:00:00Z' }],
    receipts: [{ id: 'rc1', number: 1, tenant_id: 't1', tenant_name: 'Maya Rivera', premises: '48 Alder Street (sample), Unit 2A', period: 'this month rent (part)', amount: 2000, method: 'money_order', reference: '100', received_on: month + '02', signer_name: 'Sample Owner', signer_title: 'Managing Agent', emailed_at: day(0) }]
  };

  let n = 0;
  function from(name) {
    const filters = []; let op = null, val = null, one = false;
    const run = () => {
      // The tenant preview shows one made-up tenant's records only.
      let rows = DB[name];
      const match = r => filters.every(([k, v]) => String(r[k]) === String(v));
      if (op === 'insert') [].concat(val).forEach(v => rows.push({ id: 'n' + (++n), created_at: day(0), status: name === 'repair_requests' ? 'new' : v.status || 'confirmed', ...v }));
      if (op === 'update') rows.filter(match).forEach(r => Object.assign(r, val));
      if (op === 'upsert') { const old = rows.find(r => r.request_id === val.request_id); old ? Object.assign(old, val) : rows.push({ ...val }); }
      if (op === 'delete') DB[name] = rows.filter(r => !match(r));
      let out = DB[name].filter(match);
      if (view === 'tenant') {
        if (name === 'tenants') out = out.filter(r => r.id === 't1');
        else if (name === 'units') out = out.filter(r => r.id === 'u1');
        else if (name === 'properties') out = out.filter(r => r.id === 'p1');
        else if (['charges', 'payments', 'repair_requests', 'receipts', 'documents'].includes(name)) out = out.filter(r => r.tenant_id === 't1');
      }
      return { data: one ? out[0] : out, error: null };
    };
    const o = {
      select: () => o, order: () => o, range: () => o, single: () => { one = true; return o; },
      eq: (k, v) => { filters.push([k, v]); return o; },
      insert: v => { op = 'insert'; val = v; return o; }, update: v => { op = 'update'; val = v; return o; },
      upsert: v => { op = 'upsert'; val = v; return o; }, delete: () => { op = 'delete'; return o; },
      then: (ok, no) => Promise.resolve(run()).then(ok, no)
    };
    return o;
  }

  const session = () => view === 'login' ? null : { user: { email: view === 'tenant' ? 'maya@example.com' : 'owner@example.com' } };
  window.supabase = {
    createClient: () => ({
      from,
      storage: { from: () => ({ upload: async () => ({ data: {}, error: null }), createSignedUrl: async () => ({ data: { signedUrl: 'about:blank' }, error: null }) }) },
      rpc: async (fn) => ({ data: fn === 'post_rent' ? 0 : fn === 'mail_ready' ? false : { admin: view === 'owner', tenant_id: view === 'tenant' ? 't1' : null }, error: null }),
      auth: { getSession: async () => ({ data: { session: session() } }), signOut: async () => ({}) },
      functions: { invoke: async () => ({ data: null, error: true }) }
    })
  };
  // Stand-in button: the preview never contacts Google.
  window.google = { accounts: { id: { initialize() {}, renderButton(el) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'primary'; b.textContent = 'Sign in with Google';
    b.onclick = () => parent.postMessage({ goto: 'owner' }, location.origin);
    el.append(b);
  } } } };
})();
