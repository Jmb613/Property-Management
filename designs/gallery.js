const $ = s => document.querySelector(s);
let i = Math.max(0, THEMES.findIndex(t => t.id === location.hash.slice(1))), view = 'login';
function show() {
  const t = THEMES[i];
  $('#name').textContent = `${i + 1} of ${THEMES.length}: ${t.name}`;
  $('#about').textContent = t.about;
  $('#pick').value = i;
  document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  $('#frame').contentWindow.location.replace(`app.html?theme=${t.id}&view=${view}`);
  history.replaceState(null, '', '#' + t.id);
}
THEMES.forEach((t, n) => $('#pick').add(new Option(`${n + 1}. ${t.name}`, n)));
const move = d => { i = (i + d + THEMES.length) % THEMES.length; show(); };
$('#prev').onclick = () => move(-1);
$('#next').onclick = () => move(1);
$('#pick').onchange = e => { i = +e.target.value; show(); };
$('#views').onclick = e => { if (e.target.dataset.v) { view = e.target.dataset.v; show(); } };
addEventListener('keydown', e => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); });
addEventListener('message', e => { if (e.origin === location.origin && e.data?.goto === 'owner') { view = 'owner'; show(); } });
show();
