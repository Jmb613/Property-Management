'use strict';
// Preview only: a made-up resident. Nothing is saved or sent.
const [ID, , , NAV] = LAYOUTS.find(l => l[0] === new URLSearchParams(location.search).get('layout')) || LAYOUTS[0];
document.documentElement.dataset.l = ID;
const S = {
  due: 350, sent: false, method: 'Zelle',
  repairs: [{ title: 'Kitchen sink is leaking', kind: 'Plumbing', when: 'Dec 5', step: 1, reply: 'The plumber is coming Thursday between 9 and 11 in the morning.' }],
  rows: [['Dec 3', 'Zelle payment', -2000], ['Dec 1', 'December rent', 2350], ['Nov 2', 'Check payment', -2350], ['Nov 1', 'November rent', 2350], ['Oct 1', 'Check payment', -2350], ['Oct 1', 'October rent', 2350]]
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => '$' + Math.abs(n).toLocaleString('en-US');
const due = () => money(S.due);
const last = () => S.repairs[S.repairs.length - 1];
const STEPS = ['Received', 'Scheduled', 'Fixed'];

// One icon family, drawn for this site
const PATHS = {
  home: 'M4 21V9l8-6 8 6v12M9 21v-7h6v7M2 21h20',
  pay: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M3 9h3V6M21 9h-3V6M3 15h3v3M21 15h-3v3',
  repairs: 'M14 6a4 4 0 0 0 5 5l-9 9a2.5 2.5 0 0 1-4-4l9-9zM19 11l2-3-2-1-1-2-3 1',
  history: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  help: 'M8 14a5 5 0 1 1 4-2l9 9h-4v-3h-3v-3l-2 0M7 8h.01'
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[k]}"/></svg>`;
const NAMES = { home: 'Home', pay: 'Pay rent', repairs: 'Repairs', history: 'Payments', help: 'Residence' };
const go = (to, inner, cls = '') => `<button class="${cls}" data-go="${to}">${inner}</button>`;
const fan = '<svg class="fan" viewBox="0 0 120 24" aria-hidden="true"><path d="M0 23h44M76 23h44M46 23a14 14 0 0 1 28 0M52 23a8 8 0 0 1 16 0M60 23V3M60 23 46 7M60 23 74 7M60 23 38 14M60 23 82 14"/></svg>';
const brand = `<div class="brand"><svg viewBox="0 0 32 36" aria-hidden="true"><path d="M2 34V14h5V8h5V2h8v6h5v6h5v20zM12 34V16M20 34V16M16 34V12"/></svg><span>48 Alder<small>Resident services</small></span></div>`;

const rows = r => `<ul class="rows">${r.map(([d, w, a]) => `<li><span>${w}<small>${d}</small></span><b class="${a < 0 ? 'in' : ''}">${a < 0 ? 'Paid ' : ''}${money(a)}</b></li>`).join('')}</ul>`;
const track = r => `<ol class="track">${STEPS.map((s, i) => `<li class="${i <= r.step ? 'done' : ''}">${s}</li>`).join('')}</ol>`;
const ticket = r => `<article class="panel"><h3>${esc(r.title)}</h3><small>${r.kind}, sent ${r.when}</small>${track(r)}<p>${r.reply || 'We have your request and will schedule it.'}</p></article>`;
const balance = () => `<section class="panel balance"><small>Due for December</small><p class="figure">${due()}</p><small>of $2,350 monthly rent</small>${go('pay', 'Pay rent', 'gold')}</section>`;
const repairNow = () => `<section class="panel"><h3>${esc(last().title)}</h3>${track(last())}<p>${last().reply || 'We have your request.'}</p>${go('repairs', 'View repair', 'quiet')}</section>`;
const actions = keys => `<div class="actions">${keys.map(k => go(k, icon(k) + `<span>${NAMES[k]}</span>`)).join('')}</div>`;

const SCREENS = {
  pay: () => `<h2>Pay rent</h2>${fan}<section class="panel balance"><small>Due now</small><p class="figure">${due()}</p></section>
    ${S.sent ? '<p class="panel">Thank you. Your payment will show as received once management confirms it.</p>' : `<p>Send your rent by Zelle, check or money order to the management office, then record it here.</p>
    <form data-f="pay"><div class="seg" role="group" aria-label="How you paid">${['Zelle', 'Check', 'Money order'].map(m => `<button type="button" data-m="${m}" class="${m === S.method ? 'on' : ''}">${m}</button>`).join('')}</div>
    <label>Amount<input inputmode="decimal" value="${S.due}"></label><label>Confirmation or check number<input></label><button class="gold">Record my payment</button></form>`}`,
  repairs: () => `<h2>Repairs</h2>${fan}<p class="warn">Gas smell, fire, flood or no heat? Call 911 if anyone is in danger, then the emergency line at (555) 010-0142. Do not wait on this form.</p>
    <form data-f="fix"><label>Type<select name="k"><option>Plumbing</option><option>Heat</option><option>Electrical</option><option>Appliance</option><option>Other</option></select></label><label>What is wrong?<input name="t" required></label><label>Details<textarea rows="3"></textarea></label><button class="gold">Send request</button></form>
    ${[...S.repairs].reverse().map(ticket).join('')}`,
  history: () => `<h2>Payments</h2>${fan}${rows(S.rows)}`,
  help: () => `<h2>Your residence</h2>${fan}<ul class="rows">${[['Address', '48 Alder Street, 2A'], ['Monthly rent', '$2,350'], ['Security deposit', '$2,350'], ['Lease ends', 'June 30, 2027'], ['Emergency line', '(555) 010-0142']].map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul>`
};

const building = () => {
  const win = [];
  for (let f = 0; f < 4; f++) for (let c = 0; c < 4; c++) win.push(`<rect class="${f === 2 && c === 1 ? 'lit' : ''}" x="${58 + c * 52}" y="${58 + f * 38}" width="28" height="26"/>`);
  return `<svg class="building" viewBox="0 0 320 240" role="img" aria-label="48 Alder Street, with apartment 2A lit"><path d="M40 232V44h40V28h40V14h80v14h40v16h40v188M10 232h300M144 232v-26a16 16 0 0 1 32 0v26M160 14V2M48 44v188M272 44v188"/>${win.join('')}</svg>`;
};
const gauge = () => {
  const paid = 1 - S.due / 2350, n = 31;
  return `<svg class="gauge" viewBox="0 0 300 160" role="img" aria-label="${Math.round(paid * 100)} percent of December rent paid">${Array.from({ length: n }, (_, i) => {
    const a = Math.PI * (1 - i / (n - 1)), c = Math.cos(a), s = Math.sin(a);
    return `<line class="${i / (n - 1) <= paid ? 'on' : ''}" x1="${150 + c * 96}" y1="${150 - s * 96}" x2="${150 + c * 142}" y2="${150 - s * 142}"/>`;
  }).join('')}<text x="150" y="128">${due()}</text><text class="s" x="150" y="150">left to pay</text></svg>`;
};

const HOME = {
  desk: () => `<h1>Good evening, Maya</h1><p class="mut">Apartment 2A</p>${balance()}<div class="two">${repairNow()}<section class="panel"><h3>Recent payments</h3>${rows(S.rows.slice(0, 3))}</section></div>`,
  lift: () => `<div class="indicator"><svg viewBox="0 0 200 104" aria-hidden="true"><path d="M8 100a92 92 0 0 1 184 0M22 100a78 78 0 0 1 156 0M100 100 62 38"/><circle cx="100" cy="100" r="6"/>${[['1', 26, 80], ['2', 56, 40], ['3', 100, 24], ['4', 144, 40], ['5', 174, 80]].map(([t, x, y]) => `<text x="${x}" y="${y + 6}">${t}</text>`).join('')}</svg><p>Floor 2, Ms. Rivera</p></div>
    <div class="floors">${[['pay', 'P', due() + ' due'], ['repairs', 'R', STEPS[last().step]], ['history', 'A', 'Last paid Dec 3'], ['help', '2A', 'Lease to June 2027']].map(([k, n, s]) => go(k, `<i>${n}</i><span>${NAMES[k]}<small>${s}</small></span>`)).join('')}</div>`,
  facade: () => `${building()}<h1>Welcome home, Maya</h1><p class="mut">48 Alder Street, apartment 2A</p>${balance()}${repairNow()}`,
  statement: () => `<small>Balance due</small><p class="figure">${due()}</p>${go('pay', 'Pay rent', 'gold')}
    <h3>Rent paid this year</h3><div class="bars">${'JFMAMJJASOND'.split('').map((m, i) => `<span><i style="height:${i === 11 ? 85 : 100}%" class="${i === 11 ? 'part' : ''}"></i>${m}</span>`).join('')}</div>
    <h3>Activity</h3>${rows(S.rows.slice(0, 4))}${repairNow()}`,
  card: () => `<div class="member">${fan}<p class="who">Maya Rivera</p><p class="unit">2A</p><small>48 Alder Street</small></div>${actions(['pay', 'repairs', 'history', 'help'])}${balance()}${repairNow()}`,
  concierge: () => `<h1>How may we help, Maya?</h1>${fan}<div class="tiles">${[['pay', due() + ' due'], ['repairs', last().kind + ': ' + STEPS[last().step].toLowerCase()], ['history', 'Receipts and balance'], ['help', 'Lease and contacts']].map(([k, s]) => go(k, `${icon(k)}<span>${NAMES[k]}</span><small>${s}</small>`)).join('')}</div><p class="mut">Emergency line (555) 010-0142</p>`,
  month: () => `<h1>December</h1><p class="mut">Apartment 2A</p><ol class="when">
    <li><time>Dec 1</time><div><h3>Rent posted</h3><p>$2,350</p></div></li>
    <li><time>Dec 3</time><div><h3>You paid $2,000</h3><p>Zelle, received</p></div></li>
    <li><time>Dec 5</time><div><h3>${esc(S.repairs[0].title)}</h3><p>Request sent</p></div></li>
    <li class="now"><time>Today</time><div><h3>${due()} still due</h3>${go('pay', 'Pay rent', 'gold')}</div></li>
    <li class="next"><time>Thu</time><div><h3>Plumber visit</h3><p>9 to 11 in the morning</p>${go('repairs', 'View repair', 'quiet')}</div></li>
    <li class="next"><time>Jan 1</time><div><h3>January rent</h3><p>$2,350</p></div></li></ol>`,
  rail: () => `<div class="title"><h1>Maya Rivera</h1><p class="mut">48 Alder Street, 2A</p></div>${balance()}${repairNow()}<section class="panel"><h3>Lease</h3><p>Ends June 30, 2027</p><div class="meter"><i style="width:44%"></i></div><small>205 days remaining</small></section>`,
  ticket: () => `<div class="stub"><div class="top">${fan}<h1>December rent</h1><p class="mut">Admit one resident: Maya Rivera, 2A</p><p class="figure">${due()}</p></div>${go('pay', 'Pay this balance', 'tear')}</div>${repairNow()}<section class="panel"><h3>Earlier months</h3>${rows(S.rows.slice(2, 6))}</section>`,
  sunburst: () => `${gauge()}${go('pay', 'Pay rent', 'gold')}<h3>${esc(last().title)}</h3>${track(last())}<p>${last().reply || 'We have your request.'}</p>${actions(['repairs', 'history', 'help'])}`
};

let screen = 'home';
const menu = () => `<nav class="menu">${Object.keys(NAMES).map(k => go(k, icon(k) + `<span>${k === 'pay' ? 'Pay' : NAMES[k]}</span>`, k === screen ? 'on' : '')).join('')}</nav>`;
function render() {
  const back = NAV === 'hub' && screen !== 'home' ? go('home', '‹ Back', 'back') : '';
  const main = `<main class="${screen}">${back}${screen === 'home' ? HOME[ID]() : SCREENS[screen]()}</main>`;
  const head = NAV === 'rail' ? '' : `<header>${brand}</header>`;
  const el = document.getElementById('p');
  el.className = 'nav-' + NAV;
  el.innerHTML = NAV === 'hub' ? head + main : NAV === 'tabs' ? head + main + menu() : head + menu() + main;
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-m]');
  if (m) { S.method = m.dataset.m; m.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === m)); return; }
  const b = e.target.closest('[data-go]');
  if (b) { screen = b.dataset.go; render(); scrollTo(0, 0); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.dataset.f === 'pay') S.sent = true;
  else S.repairs.push({ title: e.target.t.value, kind: e.target.k.value, when: 'today', step: 0 });
  render();
});
render();
