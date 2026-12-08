'use strict';
// Preview only: made-up tenant, nothing is saved or sent.
const T = THEMES.find(t => t.id === new URLSearchParams(location.search).get('theme')) || THEMES[0];
document.documentElement.dataset.t = T.id;
document.getElementById('fonts').href = 'https://fonts.googleapis.com/css2?' + T.fonts.map(f => 'family=' + f).join('&') + '&display=swap';

const S = {
  due: 350, sent: false,
  repairs: [{ title: 'Kitchen sink is leaking', when: 'Dec 5', step: 1, reply: 'The plumber is coming Thursday morning.' }],
  rows: [['Dec 3', 'Zelle payment', -2000], ['Dec 1', 'December rent', 2350], ['Nov 2', 'Check payment', -2350], ['Nov 1', 'November rent', 2350]]
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => '$' + Math.abs(n).toLocaleString('en-US');
const due = () => money(S.due);
const go = (to, label, cls = '') => `<button class="${cls}" data-go="${to}">${label}</button>`;
const last = () => S.repairs[S.repairs.length - 1];
const STEPS = ['Received', 'Scheduled', 'Fixed'];
const status = r => STEPS[r.step];
const list = rows => `<ul class="rows">${rows.map(([d, w, a]) => `<li><span>${w}<small>${d}</small></span><b class="${a < 0 ? 'in' : ''}">${a < 0 ? '−' : ''}${money(a)}</b></li>`).join('')}</ul>`;
const track = r => `<ol class="track">${STEPS.map((s, i) => `<li class="${i <= r.step ? 'done' : ''}">${s}</li>`).join('')}</ol>`;
const ticket = r => `<article class="ticket"><h3>${esc(r.title)}</h3><small>Sent ${r.when}</small>${track(r)}${r.reply ? `<p>${r.reply}</p>` : ''}</article>`;

// Shared screens
const SCREENS = {
  pay: () => `<h2>Pay rent</h2><p class="big">${due()}</p><p>December balance for Unit 2A.</p>
    <p>Pay by check, money order or Zelle to the management office, then tell us below.</p>
    ${S.sent ? '<p class="ok">Thanks. We will mark it paid once it arrives.</p>' : `<form data-f="pay"><label>Amount<input name="a" inputmode="decimal" value="${S.due}"></label><label>How you paid<select><option>Zelle</option><option>Check</option><option>Money order</option></select></label><label>Confirmation or check number<input></label><button class="main">I sent this payment</button></form>`}`,
  repairs: room => `<h2>Repairs</h2><p class="warn">Gas smell, fire, flood or no heat? Call 911 if you are in danger, then (555) 010-0142. Do not rely on this form.</p>
    <form data-f="fix"><label>What is wrong?<input name="t" required value="${room ? room + ': ' : ''}"></label><label>Details<textarea rows="3"></textarea></label><button class="main">Send request</button></form>
    ${[...S.repairs].reverse().map(ticket).join('')}`,
  history: () => `<h2>Payments</h2>${list(S.rows)}`,
  help: () => `<h2>Your home</h2><ul class="rows"><li><span>Address</span><b>48 Alder Street, 2A</b></li><li><span>Monthly rent</span><b>$2,350</b></li><li><span>Security deposit</span><b>$2,350</b></li><li><span>Lease ends</span><b>Jun 30, 2027</b></li><li><span>Emergency line</span><b>(555) 010-0142</b></li></ul>`
};
const TABS = [['home', 'Home'], ['pay', 'Pay'], ['repairs', 'Repairs'], ['history', 'History'], ['help', 'My home']];

// Twenty different home screens: [navigation style, home markup]
const rooms = [['Kitchen', 'k'], ['Living room', 'l'], ['Bathroom', 'b'], ['Bedroom', 'd']];
const cal = () => {
  const mark = { 1: 'rent', 3: 'paid', 5: 'fix', 7: 'today' };
  return `<div class="cal">${'SMTWTFS'.split('').map(d => `<i>${d}</i>`).join('')}<span></span><span></span>${Array.from({ length: 31 }, (_, i) => `<span class="${mark[i + 1] || ''}">${i + 1}</span>`).join('')}</div>`;
};
const HOME = {
  mono: ['top', () => `<div class="head"><h1>48 Alder / 2A</h1>${go('pay', 'Pay ' + due(), 'main')}</div>
    <div class="status">${go('pay', `<i class="dot amber"></i><span>December rent<small>${due()} still due</small></span>`)}${go('repairs', `<i class="dot blue"></i><span>${esc(last().title)}<small>${status(last())}</small></span>`)}${go('help', '<i class="dot green"></i><span>Lease<small>Active until Jun 2027</small></span>')}</div>
    <h3>Recent activity</h3>${list(S.rows.slice(0, 3))}`],
  concierge: ['hub', () => `<p class="crest">48 Alder Street</p><h1>Good evening, Maya.</h1><p class="letter">Your account shows <b>${due()}</b> remaining for December. ${last().reply || 'We have your repair request.'}</p>
    <nav class="menu">${go('pay', 'Settle your balance')}${go('repairs', 'Request a repair')}${go('history', 'View your statements')}${go('help', 'Your residence')}</nav>`],
  brownstone: ['bottom', () => `<h1>Welcome home, Maya</h1><div class="house"><div class="roof"></div><div class="floors">${['4A', '4B', '3A', '3B', '2A', '2B', '1A', '1B'].map(u => u === '2A' ? go('help', '2A', 'lit') : '<span></span>').join('')}</div><div class="door"></div></div>
    <div class="pair">${go('pay', `<b>${due()}</b>due for December`)}${go('repairs', `<b>${S.repairs.length} open</b>repair request`)}</div>`],
  blueprint: ['top', () => `<h1>Something broken? Tap the room.</h1><div class="plan">${rooms.map(([r, c]) => `<button class="${c}" data-go="repairs" data-room="${r}">${r}${r === 'Kitchen' ? '<em>Leak: plumber Thursday</em>' : ''}</button>`).join('')}</div>
    ${go('pay', `Rent due ${due()}. Pay now`, 'main wide')}`],
  bank: ['bottom', () => `<div class="card"><small>Balance due, Unit 2A</small><p class="big">${due()}</p><small>Maya Rivera</small></div>
    <div class="circles">${go('pay', '<i>$</i>Pay')}${go('repairs', '<i>+</i>Repair')}${go('history', '<i>≡</i>Statement')}${go('help', '<i>⌂</i>Lease')}</div><h3>Transactions</h3>${list(S.rows)}`],
  pocket: ['bottom', () => { const pct = Math.round(100 - S.due / 23.5); return `<h1>Hi Maya</h1><div class="ring" style="--p:${pct}"><div><b>${pct}%</b>of December paid</div></div>${go('pay', `Pay the last ${due()}`, 'main wide')}
    ${go('repairs', `<span>${esc(last().title)}<small>${status(last())}</small></span>`, 'banner')}`; }],
  block: ['hub', () => `<p class="who">Maya, Unit 2A</p>${go('pay', `<b>PAY</b><span>${due()} due</span>`, 'slab one')}${go('repairs', `<b>FIX</b><span>${esc(last().title)}: ${status(last())}</span>`, 'slab two')}<div class="pair">${go('history', 'Receipts')}${go('help', 'My lease')}</div>`],
  swiss: ['top', () => `<p>You owe</p><p class="giant">${due()}</p><p>December, 48 Alder Street, Unit 2A</p>${go('pay', 'Pay rent', 'main wide')}
    <div class="cols"><div><h3>Repair</h3><p>${esc(last().title)}. ${status(last())}.</p></div><div><h3>Lease</h3><p>Ends June 30, 2027.</p></div></div>`],
  ledger: ['top', () => { let b = S.due; return `<h1>Rent book</h1><p>Maya Rivera, 48 Alder Street 2A</p><table><tr><th>Date</th><th>Entry</th><th>Amount</th><th>Owing</th></tr>${S.rows.map(([d, w, a]) => { const bal = b; b -= a; return `<tr class="${a < 0 ? 'in' : ''}"><td>${d}</td><td>${w}</td><td>${a < 0 ? '−' : ''}${money(a)}</td><td>${money(bal)}</td></tr>`; }).join('')}</table>${go('pay', 'Add a payment', 'main wide')}`; }],
  aurora: ['bottom', () => `<h1>Your wallet</h1><div class="stack">${go('pay', `<small>Rent</small><b>${due()}</b><small>Tap to pay</small>`, 'pass a')}${go('repairs', `<small>Repair</small><b>${status(last())}</b><small>${esc(last().title)}</small>`, 'pass b')}${go('help', '<small>Resident pass</small><b>Unit 2A</b><small>48 Alder Street</small>', 'pass c')}</div>`],
  terminal: ['hub', () => `<pre>PROPERTY HUB
resident: maya rivera
unit    : 2A
balance : ${due()}
repair  : ${status(last()).toLowerCase()}</pre><nav class="menu">${go('pay', '[1] pay rent')}${go('repairs', '[2] report a problem')}${go('history', '[3] payment history')}${go('help', '[4] lease details')}</nav><p class="cursor">choose an option </p>`],
  magazine: ['top', () => `<div class="cover"><span>December</span><h1>At home on Alder Street</h1></div><p class="lead">${due()} remains on this month’s rent. ${go('pay', 'Pay it now', 'link')}</p><hr><h3>In your apartment</h3><p>${esc(last().title)}. ${last().reply || 'We have received it.'} ${go('repairs', 'Follow the repair', 'link')}</p>`],
  transit: ['bottom', () => `<div class="sign"><i>2A</i>48 Alder Street</div><h3>Your repair: ${esc(last().title)}</h3><ol class="line">${['Received', 'Scheduled', 'Fixed'].map((s, i) => `<li class="${i < last().step ? 'past' : i === last().step ? 'here' : ''}">${s}${i === last().step ? '<small>You are here</small>' : ''}</li>`).join('')}</ol>
    <div class="departs"><span>December rent</span><b>${due()}</b>${go('pay', 'Pay', 'main')}</div>`],
  bento: ['hub', () => `<div class="grid">${go('pay', `<small>Due now</small><b>${due()}</b>Pay rent`, 'a')}${go('repairs', `<small>${status(last())}</small>${esc(last().title)}`, 'b')}${go('history', '<small>Last paid</small><b>$2,000</b>Dec 3', 'c')}${go('help', '<small>Lease</small><b>205</b>days left', 'd')}${go('repairs', '+ New repair request', 'e')}</div>`],
  penthouse: ['hub', () => `<h1>Residence 2A</h1><p class="sub">Ms. Rivera</p><div class="dial">${go('pay', `<b>${due()}</b><small>due. Tap to pay</small>`)}</div><nav class="menu">${go('repairs', 'Maintenance')}${go('history', 'Accounts')}${go('help', 'The residence')}</nav>`],
  civic: ['hub', () => `<h1>Hello Maya. What do you need to do?</h1>${go('pay', `<i>1</i><span>Pay my rent<small>You owe ${due()}</small></span>`, 'q')}${go('repairs', '<i>2</i><span>Something is broken<small>Ask for a repair</small></span>', 'q')}${go('history', '<i>3</i><span>See what I paid<small>Your past payments</small></span>', 'q')}<a class="call">Call the office: (555) 010-0142</a>`],
  clay: ['hub', () => `<div class="chat"><p class="them">Hi Maya! I’m your building helper.</p><p class="them">You have <b>${due()}</b> left for December.</p><p class="them">Update on “${esc(last().title)}”: ${last().reply || status(last())}</p></div><div class="chips">${go('pay', 'Pay my rent')}${go('repairs', 'Something broke')}${go('history', 'What did I pay?')}${go('help', 'My lease')}</div>`],
  studio: ['side', () => `<h1>Updates</h1><ol class="feed"><li><b>${status(last())}: ${esc(last().title)}</b><p>${last().reply || 'We have your request.'}</p>${go('repairs', 'Open request')}</li><li><b>${due()} due for December</b><p>Rent posted Dec 1.</p>${go('pay', 'Pay', 'main')}</li><li><b>Payment received: $2,000</b><p>Zelle, Dec 3.</p>${go('history', 'See all')}</li></ol>`],
  bauhaus: ['bottom', () => `<h1>December</h1>${cal()}<ul class="key"><li class="rent">1: rent posted</li><li class="paid">3: you paid $2,000</li><li class="fix">5: sink reported</li></ul>${go('pay', `Pay the remaining ${due()}`, 'main wide')}`],
  deco: ['lift', () => `<h1>The Alder</h1><p class="sub">Where to, Ms. Rivera?</p><div class="lift">${[['pay', '4', 'Rent', due() + ' due'], ['repairs', '3', 'Repairs', status(last())], ['history', '2', 'Records', 'Your payments'], ['help', '1', 'Residence', 'Lease and contacts']].map(([to, n, t, s]) => go(to, `<i>${n}</i><span>${t}<small>${s}</small></span>`)).join('')}</div>`]
};

const [nav, home] = HOME[T.id];
let screen = 'home', room = '';
function render() {
  const tabs = `<nav class="tabs">${TABS.map(([k, v]) => go(k, v, k === screen ? 'on' : '')).join('')}</nav>`;
  const isHub = nav === 'hub' || nav === 'lift';
  const back = isHub && screen !== 'home' ? go('home', '‹ Back', 'back') : '';
  const main = `<main class="${screen}">${back}${screen === 'home' ? home() : SCREENS[screen](room)}</main>`;
  document.getElementById('p').className = 'nav-' + nav;
  document.getElementById('p').innerHTML = isHub ? main : nav === 'bottom' ? main + tabs : tabs + main;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (!b) return;
  screen = b.dataset.go; room = b.dataset.room || ''; render(); scrollTo(0, 0);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.dataset.f === 'pay') S.sent = true;
  else { S.repairs.push({ title: e.target.t.value, when: 'today', step: 0 }); room = ''; }
  render();
});
render();
