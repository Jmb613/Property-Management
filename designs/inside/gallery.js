const $ = s => document.querySelector(s);
let i = Math.max(0, LAYOUTS.findIndex(l => l[0] === location.hash.slice(1)));
function show() {
  const [id, name, about] = LAYOUTS[i];
  $('#name').textContent = `${i + 1} of ${LAYOUTS.length}: ${name}`;
  $('#about').textContent = about;
  $('#pick').value = i;
  $('#frame').contentWindow.location.replace(`app.html?layout=${id}`);
  history.replaceState(null, '', '#' + id);
}
LAYOUTS.forEach((l, n) => $('#pick').add(new Option(`${n + 1}. ${l[1]}`, n)));
const move = d => { i = (i + d + LAYOUTS.length) % LAYOUTS.length; show(); };
$('#prev').onclick = () => move(-1);
$('#next').onclick = () => move(1);
$('#pick').onchange = e => { i = +e.target.value; show(); };
addEventListener('keydown', e => { if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); });
show();
