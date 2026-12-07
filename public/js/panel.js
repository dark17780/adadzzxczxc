// Pantalla 2. Con servidor, el chat y las colas son reales entre usuarios conectados.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const MODOS = { '4v4': ['Versus', 8, 4], '5v5': ['Versus', 10, 5], '1v1': ['Duelo', 2, 2] };
const rango = m => m >= 2000 ? 'VETERAN' : m >= 1500 ? 'SOLDIER' : 'NOVICE';
const foto = (j, g = '') => j.avatar ? `<img class="foto ${g}" src="${esc(j.avatar)}" alt="">` : `<span class="foto ${g}">${esc([...j.name][0] || '?')}</span>`;
let demo = false, local, enCurso = false;
const previo = {};

// Solo actualiza si cambió (evita parpadeos)
const poner = (id, html) => { if (previo[id] === html) return false; previo[id] = html; $(id).innerHTML = html; return true; };

// Tarjetas de cola. Para poner imágenes: public/img/4v4.png, 5v5.png y 1v1.png
$('colas').innerHTML = Object.entries(MODOS).map(([m, [tipo, total, col]]) => `
  <article class="modo" data-m="${m}" style="--col:${col};padding:0">
    <div class="arte"><span>${m}</span><img src="img/${m}.png" alt="" onerror="this.remove()"></div>
    <div style="min-width:0">
      <div class="cabeza">
        <div><h3>${m}</h3><small>${tipo.toUpperCase()} · ${total} JUGADORES</small><br><small id="n-${m}"></small></div>
        <button type="button" class="unirse" data-m="${m}">Unirse</button>
      </div>
      <div class="huecos" id="h-${m}"></div>
    </div>
  </article>`).join('');

function pintar(e) {
  const yo = e.yo;
  poner('perfil', `${foto(yo, 'grande')}
    <div><h3>${esc(yo.name)}</h3><span class="rango">${rango(yo.mmr)}</span><br><span class="mmr-azul">${yo.mmr}</span> <small>MMR</small></div>
    <div class="cifras"><div><b>0</b><small>PARTIDAS</small></div><div><b>0</b><small>VICTORIAS</small></div><div><b>0</b><small>DERROTAS</small></div>
    ${yo.id ? `<a class="btn" target="_blank" rel="noopener" href="https://steamcommunity.com/profiles/${esc(yo.id)}">Ver perfil</a>` : ''}</div>`);

  const abajo = $('chat').scrollHeight - $('chat').scrollTop - $('chat').clientHeight < 40;
  const cambio = poner('chat', e.chat.map(c => `<div class="fila">${foto(c)}<p><b>${esc(c.name)}:</b> ${esc(c.texto)}</p><time>${new Date(c.hora).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</time></div>`).join('') || '<p class="dim">Todavía no hay mensajes.</p>');
  if (cambio && abajo) $('chat').scrollTop = $('chat').scrollHeight;

  $('total').textContent = `${e.online.length} ${e.online.length === 1 ? 'jugador' : 'jugadores'}`;
  poner('online', e.online.map(j => `<div class="fila">${foto(j)}<b>${esc(j.name)}</b><small>${rango(j.mmr)}</small><span class="der"><span class="mmr-azul">${j.mmr}</span> MMR</span></div>`).join(''));

  const miModo = Object.keys(MODOS).find(m => e.colas[m].some(j => j.id === yo.id));
  for (const [m, [, total]] of Object.entries(MODOS)) {
    const lista = e.colas[m], mapa = e.encontradas[m];
    $('n-' + m).textContent = mapa ? `Partida encontrada · ${mapa}` : `${lista.length}/${total} en cola`;
    poner('h-' + m, Array.from({ length: total }, (_, i) => {
      const j = lista[i];
      return j ? `<div class="hueco ${j.id === yo.id ? 'yo' : ''}">${foto(j)}<b>${esc(j.name)}${j.id === yo.id ? ' (tú)' : ''}</b><small>${j.mmr} MMR</small></div>` : '<div class="hueco">Buscando…</div>';
    }).join(''));
    const b = document.querySelector(`.unirse[data-m="${m}"]`);
    b.textContent = miModo === m ? 'Salir de cola' : 'Unirse';
    b.disabled = Boolean(mapa) || Boolean(miModo && miModo !== m);
  }

}

async function pedir(ruta, datos) {
  if (demo) {
    if (ruta === 'api/chat') local.chat.push({ ...local.yo, texto: datos.texto, hora: Date.now() });
    if (ruta === 'api/cola') for (const m in MODOS) local.colas[m] = m === datos.modo ? [local.yo] : [];
    return pintar(local);
  }
  const r = await fetch(ruta, datos && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
  if (r.status === 401) return location.replace('index.html');
  if (!r.ok) throw new Error(r.status);
  pintar(await r.json());
}

const sinConexion = () => $('aviso').textContent = 'Sin conexión con el servidor. Reintentando…';

$('colas').onclick = ev => {
  const b = ev.target.closest('.unirse');
  if (b) pedir('api/cola', { modo: b.textContent === 'Unirse' ? b.dataset.m : null }).catch(sinConexion);
};
$('form').onsubmit = ev => {
  ev.preventDefault();
  const texto = $('texto').value.trim();
  if (!texto) return;
  $('texto').value = '';
  pedir('api/chat', { texto }).catch(sinConexion);
};

(async () => {
  try {
    const { user } = await (await fetch('api/me')).json();
    if (!user) return location.replace('index.html');
  } catch {
    demo = true;
    const yo = { id: '', name: 'Invitado', mmr: 1000 };
    local = { yo, online: [yo], ranking: [yo], chat: [], colas: { '4v4': [], '5v5': [], '1v1': [] }, encontradas: {},
      historial: [{ modo: '4v4', mapa: 'Dead Center (ejemplo)', marcador: '1842 – 1510' }, { modo: '1v1', mapa: 'The Parish (ejemplo)', marcador: '610 – 575' }] };
    $('salir').href = 'index.html';
    $('aviso').textContent = 'Modo demostración: el chat y la cola solo se ven en este equipo.';
    return pintar(local);
  }
  const ciclo = async () => {
    if (enCurso) return;
    enCurso = true;
    try { await pedir('api/estado'); $('aviso').textContent = ''; } catch { sinConexion(); }
    enCurso = false;
  };
  ciclo();
  setInterval(ciclo, 2000);
})();
