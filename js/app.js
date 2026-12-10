import { db, uid, onLocalChange } from './db.js';
import { state as sync, onSync, syncNow, syncSoon, initSync, getConfig, setConfig, test as testSync, linkEnlace, leerEnlace } from './sync.js';
import { ESTADOS, estadoCentro, portal, mxn, corto, coordsDe, waLink } from './mx.js';

/* ---------------- utilidades ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<svg class="icon ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const app = $('#app');
const norm = p => { if (p.tipo === 'casa') p.tipo = 'renta'; if (p.tipo !== 'terreno' && !p.subtipo) p.subtipo = 'casa'; return p; };
const nombreTipo = p => p.tipo === 'terreno' ? 'Terreno en venta' : `${p.subtipo === 'depa' ? 'Depa' : 'Casa'} en ${p.tipo === 'renta' ? 'renta' : 'venta'}`;
const iconoTipo = p => p.tipo === 'terreno' ? 'land-plot' : p.subtipo === 'depa' ? 'building-2' : 'house';
const CREDITO = { si: 'Acepta crédito', no: 'Solo contado', '?': 'Crédito: preguntar' };
const ESTRENO = { nueva: 'A estrenar', usada: 'Usada' };
const SITIOS = ['Inmuebles24', 'Vivanuncios', 'Lamudi', 'Mercado Libre', 'Facebook', 'Propiedades.com', 'Instagram', 'WhatsApp', 'En la calle', 'Recomendación'];
const sitioDe = p => p.sitio || (p.link ? portal(p.link) : '');
const ESTATUS = [['por-ver', 'Por ver'], ['contactada', 'Contactamos'], ['visitada', 'Ya la visitamos'], ['descartada', 'Descartada']];
const estatusTxt = v => (ESTATUS.find(e => e[0] === v) || ESTATUS[0])[1];
const MASC = { si: 'Acepta mascotas', no: 'Sin mascotas', '?': 'Mascotas: preguntar' };
const AMUEB = { si: 'Amueblada', semi: 'Semiamueblada', no: 'Sin amueblar' };
const TILES = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const ATTR = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>';

let props = [];
const urls = new Map(); // photoId -> objectURL
const F = { estado: 'todos', tipo: 'todo', sub: 'todo', q: '', min: '', max: '', rec: 0, mascotas: false, amueblada: false, fav: false, descartadas: false, orden: 'reciente' };
let mapa = null;

function toast(msg, icon = 'check') {
  const t = $('#toast');
  t.innerHTML = ic(icon, 'sm') + `<span>${esc(msg)}</span>`;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2400);
}
async function photoURL(id) {
  if (!id) return null;
  if (urls.has(id)) return urls.get(id);
  const ph = await db.getPhoto(id);
  if (!ph) return null;
  const u = URL.createObjectURL(ph.blob);
  urls.set(id, u);
  return u;
}
async function hydrateImgs(root = app) {
  for (const img of $$('img[data-ph]', root)) {
    const u = await photoURL(img.dataset.ph);
    if (u) img.src = u; else img.replaceWith(Object.assign(document.createElement('div'), { className: 'noimg', innerHTML: ic('house') }));
  }
}
const unidad = p => p.tipo === 'renta' ? '<small>/mes</small>' : '';
const lugar = p => [p.ciudad, p.estado].filter(Boolean).join(', ') || 'Sin ubicación';
const num = v => { const n = parseInt(String(v).replace(/\D/g, ''), 10); return isNaN(n) ? null : n; };

/* ---------------- datos ---------------- */
async function load() { props = (await db.allProps()).map(norm).sort((a, b) => b.createdAt - a.createdAt); }

function filtrar() {
  const q = F.q.trim().toLowerCase();
  const min = num(F.min), max = num(F.max);
  let r = props.filter(p =>
    (F.estado === 'todos' || p.estado === F.estado) &&
    (F.tipo === 'todo' || p.tipo === F.tipo) &&
    (F.sub === 'todo' || p.tipo === 'terreno' || p.subtipo === F.sub) &&
    (!q || [p.titulo, p.ciudad, p.estado, p.notas, p.contactoNombre, sitioDe(p)].join(' ').toLowerCase().includes(q)) &&
    (min == null || (p.precio || 0) >= min) &&
    (max == null || (p.precio || 0) <= max) &&
    (!F.rec || p.tipo === 'terreno' || (p.recamaras || 0) >= F.rec) &&
    (!F.mascotas || p.mascotas === 'si') &&
    (!F.amueblada || p.amueblada === 'si' || p.amueblada === 'semi') &&
    (!F.fav || p.fav) &&
    (F.descartadas || p.estatus !== 'descartada'));
  const o = { reciente: (a, b) => b.createdAt - a.createdAt, barato: (a, b) => (a.precio || 0) - (b.precio || 0), caro: (a, b) => (b.precio || 0) - (a.precio || 0) }[F.orden];
  return r.sort(o);
}
const filtrosActivos = () => !!(F.min || F.max || F.rec || F.mascotas || F.amueblada || F.fav || F.descartadas);

/* ---------------- tarjeta ---------------- */
function specs(p) {
  const s = [];
  if (p.tipo !== 'terreno') {
    if (p.recamaras) s.push(['bed-double', `${p.recamaras} rec`]);
    if (p.banos) s.push(['bath', `${p.banos} baño${p.banos > 1 ? 's' : ''}`]);
    if (p.tipo === 'renta') {
      if (p.mascotas === 'si') s.push(['paw-print', 'Mascotas']);
      if (p.amueblada === 'si' || p.amueblada === 'semi') s.push(['sofa', p.amueblada === 'si' ? 'Amueblada' : 'Semi']);
    } else {
      if (p.estreno === 'nueva') s.push(['sparkles', 'A estrenar']);
      if (p.credito === 'si') s.push(['hand-coins', 'Crédito']);
    }
    if (p.m2c) s.push(['maximize', `${p.m2c} m²`]);
  } else {
    if (p.m2t) s.push(['land-plot', `${p.m2t.toLocaleString('es-MX')} m²`]);
    if (p.m2t && p.precio) s.push(['ruler-dimension-line', `${mxn(Math.round(p.precio / p.m2t))}/m²`]);
  }
  if (sitioDe(p)) s.push(['link-2', sitioDe(p)]);
  return s.map(([i, t]) => `<span class="spec">${ic(i)}${esc(t)}</span>`).join('');
}
function card(p) {
  const n = (p.fotos || []).length;
  const st = p.estatus && p.estatus !== 'por-ver';
  return `<a class="pcard${p.estatus === 'descartada' ? ' dim' : ''}" href="#/p/${p.id}">
    <div class="pphoto">${n ? `<img data-ph="${p.fotos[0]}" alt="" loading="lazy">` : `<div class="noimg">${ic(iconoTipo(p))}</div>`}
      <span class="badge">${ic(iconoTipo(p), 'sm')}${nombreTipo(p)}</span>
      ${st ? `<span class="badge st">${esc(estatusTxt(p.estatus))}</span>` : ''}
      ${n > 1 ? `<span class="pcount">${ic('camera', 'sm')}${n}</span>` : ''}
    </div>
    <button class="round fav${p.fav ? ' fav-on' : ''}" data-fav="${p.id}" aria-label="${p.fav ? 'Quitar de favoritas' : 'Marcar favorita'}" aria-pressed="${!!p.fav}">${ic('heart')}</button>
    <div class="pbody">
      <div class="price">${p.precio ? mxn(p.precio) : 'Precio por confirmar'}${p.precio ? unidad(p) : ''}</div>
      <h3 class="ptitle">${esc(p.titulo || nombreTipo(p))}</h3>
      <div class="ploc">${ic('map-pin', 'sm')}<span>${esc(lugar(p))}</span></div>
      <div class="specs">${specs(p)}</div>
    </div></a>`;
}
async function toggleFav(id) {
  const p = props.find(x => x.id === id); if (!p) return;
  p.fav = !p.fav; p.updatedAt = Date.now();
  await db.saveProp(p);
  return p.fav;
}
app.addEventListener('click', async e => {
  const b = e.target.closest('[data-fav]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const on = await toggleFav(b.dataset.fav);
  b.classList.toggle('fav-on', on); b.setAttribute('aria-pressed', on);
  b.setAttribute('aria-label', on ? 'Quitar de favoritas' : 'Marcar favorita');
  toast(on ? 'Guardada en favoritas' : 'Quitada de favoritas', 'heart');
});

/* ---------------- inicio ---------------- */
function viewHome() {
  const porEstado = {};
  props.forEach(p => { const k = p.estado || 'Sin estado'; porEstado[k] = (porEstado[k] || 0) + 1; });
  const estados = Object.entries(porEstado).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (F.estado !== 'todos' && !porEstado[F.estado]) F.estado = 'todos';
  const nEst = estados.length;
  app.innerHTML = `<div class="screen fade-in">
    <header class="top"><div><h1>Nuestra búsqueda</h1>
      <p>${props.length ? `${props.length} ${props.length === 1 ? 'lugar' : 'lugares'} en ${nEst} ${nEst === 1 ? 'estado' : 'estados'}` : 'Casas en renta y terrenos que vamos viendo'}</p></div>
      <a class="round syncbtn" href="#/compartir" id="syncbtn" aria-label="Sincronización">${syncIcon()}</a></header>
    ${props.length ? `
    <div class="searchrow">
      <label class="search">${ic('search')}<span class="sr">Buscar</span><input id="q" type="search" placeholder="Buscar colonia, ciudad, nota…" value="${esc(F.q)}" autocomplete="off"></label>
      <button class="filterbtn" id="fbtn" aria-label="Filtros">${ic('sliders-horizontal')}${filtrosActivos() ? '<span class="dot"></span>' : ''}</button>
    </div>
    <div class="chips" role="group" aria-label="Estado">
      <button class="chip" data-est="todos" aria-pressed="${F.estado === 'todos'}">Todos <span class="count">${props.length}</span></button>
      ${estados.map(([e, n]) => `<button class="chip" data-est="${esc(e)}" aria-pressed="${F.estado === e}">${esc(e)} <span class="count">${n}</span></button>`).join('')}
    </div>
    <div class="seg" role="group" aria-label="Tipo" style="margin-top:12px">
      ${[['todo', 'Todo'], ['renta', 'Renta'], ['venta', 'Venta'], ['terreno', 'Terrenos']].map(([v, t]) => `<button data-tipo="${v}" aria-pressed="${F.tipo === v}">${t}</button>`).join('')}
    </div>
    <div class="subrow" id="subrow"></div>
    <div class="listbar"><span id="nres" class="prose"></span>
      <button class="sortbtn" id="sort">${ic('arrow-up-down', 'sm')}<span>${{ reciente: 'Más recientes', barato: 'Menor precio', caro: 'Mayor precio' }[F.orden]}</span></button></div>
    <div id="list"></div>` : `
    <div class="empty"><div class="art">${ic('house')}</div>
      <h2>Aquí vivirá su lista</h2>
      <p>Cada casa o terreno que vean en un portal, en Facebook o en la calle, guárdenlo aquí con fotos, precio y ubicación.</p>
      <a class="btn primary" href="#/nueva">${ic('plus')}Agregar la primera</a>
      <p class="hint" style="margin-top:16px">¿Tu pareja ya tiene casas guardadas? <a href="#/compartir">Importa su archivo</a>.</p>
    </div>`}
  </div>`;
  if (!props.length) return;
  renderList();
  $('#q').addEventListener('input', e => { F.q = e.target.value; renderList(); });
  $$('[data-est]').forEach(b => b.onclick = () => { F.estado = b.dataset.est; $$('[data-est]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderList(); });
  const subrow = () => {
    const show = F.tipo === 'renta' || F.tipo === 'venta';
    if (!show) F.sub = 'todo';
    $('#subrow').innerHTML = show ? [['todo', 'Casas y depas', ''], ['casa', 'Casas', 'house'], ['depa', 'Depas', 'building-2']].map(([v, t, i]) => `<button class="mini" data-sub="${v}" aria-pressed="${F.sub === v}">${i ? ic(i, 'sm') : ''}${t}</button>`).join('') : '';
    $$('[data-sub]').forEach(b => b.onclick = () => { F.sub = b.dataset.sub; subrow(); renderList(); });
  };
  subrow();
  $$('[data-tipo]').forEach(b => b.onclick = () => { F.tipo = b.dataset.tipo; $$('[data-tipo]').forEach(x => x.setAttribute('aria-pressed', x === b)); subrow(); renderList(); });
  $('#sort').onclick = () => { F.orden = { reciente: 'barato', barato: 'caro', caro: 'reciente' }[F.orden]; viewHome(); };
  $('#fbtn').onclick = openFilters;
}
function renderList() {
  const r = filtrar();
  $('#nres').textContent = `${r.length} ${r.length === 1 ? 'resultado' : 'resultados'}`;
  const list = $('#list');
  if (!r.length) {
    list.innerHTML = `<div class="empty"><div class="art">${ic('search')}</div><h2>Nada con estos filtros</h2><p>Prueben otro rango de precio u otro estado.</p><button class="btn soft" id="clr">Quitar filtros</button></div>`;
    $('#clr').onclick = () => { Object.assign(F, { q: '', min: '', max: '', rec: 0, mascotas: false, amueblada: false, fav: false, tipo: 'todo', sub: 'todo', estado: 'todos' }); viewHome(); };
    return;
  }
  if (F.estado === 'todos') {
    const g = {};
    r.forEach(p => (g[p.estado || 'Sin estado'] ||= []).push(p));
    const orden = Object.keys(g).sort((a, b) => g[b].length - g[a].length || a.localeCompare(b));
    list.innerHTML = orden.map(e => `<section class="group"><h2>${esc(e)} <small>${g[e].length}</small></h2><div class="cards">${g[e].map(card).join('')}</div></section>`).join('');
  } else list.innerHTML = `<div class="cards" style="margin-top:4px">${r.map(card).join('')}</div>`;
  hydrateImgs(list);
}

/* ---------------- filtros ---------------- */
function openFilters() {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.innerHTML = `<div class="grab"></div><form method="dialog" class="inner">
    <h2>Filtros <button class="round" value="x" aria-label="Cerrar" style="box-shadow:none">${ic('x')}</button></h2>
    <div class="fcard"><h2>Precio en MXN</h2>
      <div class="row2">
        <label class="field"><span>Mínimo</span><div class="prefix"><i>$</i><input class="inp" name="min" inputmode="numeric" placeholder="0" value="${F.min ? num(F.min).toLocaleString('es-MX') : ''}"></div></label>
        <label class="field"><span>Máximo</span><div class="prefix"><i>$</i><input class="inp" name="max" inputmode="numeric" placeholder="Sin límite" value="${F.max ? num(F.max).toLocaleString('es-MX') : ''}"></div></label>
      </div>
      <div class="chips" style="margin:12px 0 0;padding:0">${(F.tipo === 'renta' ? [[0, 10000], [10000, 20000], [20000, 35000]] : F.tipo === 'todo' ? [[0, 10000], [10000, 20000], [20000, 35000], [0, 1500000], [1500000, 3000000]] : [[0, 1000000], [1000000, 2500000], [2500000, 4000000]]).map(([a, b]) => `<button type="button" class="chip" style="background:var(--ground)" data-rng="${a}-${b}">${corto(a) === '—' ? 'Hasta' : corto(a) + ' a'} ${corto(b)}</button>`).join('')}</div>
    </div>
    <div class="fcard"><h2>Recámaras</h2>
      <div class="seg">${[0, 1, 2, 3, 4].map(n => `<button type="button" data-rec="${n}" aria-pressed="${F.rec === n}">${n ? n + '+' : 'Todas'}</button>`).join('')}</div>
    </div>
    <div class="fcard">
      <label class="checkrow">${''}<span>Acepta mascotas</span><input type="checkbox" class="switch" name="mascotas" ${F.mascotas ? 'checked' : ''}></label>
      <label class="checkrow"><span>Amueblada o semiamueblada</span><input type="checkbox" class="switch" name="amueblada" ${F.amueblada ? 'checked' : ''}></label>
      <label class="checkrow"><span>Solo favoritas</span><input type="checkbox" class="switch" name="fav" ${F.fav ? 'checked' : ''}></label>
      <label class="checkrow"><span>Mostrar descartadas</span><input type="checkbox" class="switch" name="descartadas" ${F.descartadas ? 'checked' : ''}></label>
    </div>
    <div class="actions"><button type="button" class="btn ghost" id="fclr">Limpiar</button><button class="btn primary" value="ok">Ver resultados</button></div>
  </form>`;
  document.body.append(d);
  let rec = F.rec;
  const money = i => i.addEventListener('input', () => { const n = num(i.value); i.value = n == null ? '' : n.toLocaleString('es-MX'); });
  $$('input[inputmode=numeric]', d).forEach(money);
  $$('[data-rec]', d).forEach(b => b.onclick = () => { rec = +b.dataset.rec; $$('[data-rec]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $$('[data-rng]', d).forEach(b => b.onclick = () => { const [a, z] = b.dataset.rng.split('-'); d.querySelector('[name=min]').value = +a ? (+a).toLocaleString('es-MX') : ''; d.querySelector('[name=max]').value = (+z).toLocaleString('es-MX'); });
  $('#fclr', d).onclick = () => { $$('input', d).forEach(i => i.type === 'checkbox' ? i.checked = false : i.value = ''); rec = 0; $$('[data-rec]', d).forEach((x, i) => x.setAttribute('aria-pressed', i === 0)); };
  d.addEventListener('close', () => {
    if (d.returnValue === 'ok') {
      const fd = new FormData($('form', d));
      Object.assign(F, { min: fd.get('min'), max: fd.get('max'), rec, mascotas: !!fd.get('mascotas'), amueblada: !!fd.get('amueblada'), fav: !!fd.get('fav'), descartadas: !!fd.get('descartadas') });
      viewHome();
    }
    d.remove();
  });
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.showModal();
}

/* ---------------- ficha ---------------- */
async function viewDetail(id) {
  const p = props.find(x => x.id === id) || await db.getProp(id);
  if (!p) { location.hash = '#/'; return; }
  const fotos = p.fotos || [];
  const src = sitioDe(p) || (p.link ? portal(p.link) : null);
  const casa = p.tipo !== 'terreno', renta = p.tipo === 'renta';
  const stats = casa
    ? [['bed-double', p.recamaras, 'Recámaras'], ['bath', p.banos, 'Baños'], ['car', p.estacionamientos, 'Autos'], ['maximize', p.m2c && `${p.m2c}`, 'm² const.']]
    .concat(renta ? [] : [['land-plot', p.m2t && p.m2t.toLocaleString('es-MX'), 'm² terreno']])
    : [['land-plot', p.m2t && p.m2t.toLocaleString('es-MX'), 'm² terreno'], ['ruler-dimension-line', p.m2t && p.precio && mxn(Math.round(p.precio / p.m2t)), 'por m²'], ['maximize', p.m2c, 'm² const.']];
  const feats = (renta ? [
    p.mascotas && ['paw-print', MASC[p.mascotas], p.mascotas === 'no'],
    p.amueblada && ['sofa', AMUEB[p.amueblada], p.amueblada === 'no'],
  ] : casa ? [
    p.estreno && ['sparkles', ESTRENO[p.estreno], false],
    p.credito && ['hand-coins', CREDITO[p.credito], p.credito === 'no'],
  ] : []).filter(Boolean);
  const tel = p.contactoTel, wa = waLink(tel);
  const ini = (p.contactoNombre || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hasLoc = p.lat != null && p.lng != null;
  app.innerHTML = `<article class="detail fade-in">
    <div class="gallery">
      <div class="gtrack" id="gtrack">${fotos.length ? fotos.map((f, i) => `<img data-ph="${f}" alt="Foto ${i + 1} de ${fotos.length}" data-i="${i}">`).join('') : `<div class="noimg">${ic(iconoTipo(p))}</div>`}</div>
      <div class="gtop"><a class="round" href="#/" aria-label="Regresar">${ic('arrow-left')}</a>
        <div class="r"><button class="round" id="share" aria-label="Compartir">${ic('share-2')}</button>
        <button class="round fav${p.fav ? ' fav-on' : ''}" data-fav="${p.id}" aria-label="${p.fav ? 'Quitar de favoritas' : 'Marcar favorita'}" aria-pressed="${!!p.fav}">${ic('heart')}</button></div></div>
      ${fotos.length > 1 ? `<div class="gdots">${fotos.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
    </div>
    <header class="dhead">
      <div class="badges"><span class="tag">${ic(iconoTipo(p), 'sm')}${nombreTipo(p)}</span>${p.fav ? `<span class="tag accent">${ic('heart', 'sm')}Favorita</span>` : ''}</div>
      <h1>${esc(p.titulo || nombreTipo(p))}</h1>
      <div class="ploc" style="margin-top:6px">${ic('map-pin', 'sm')}<span>${esc(lugar(p))}</span></div>
      <div class="dprice">${p.precio ? mxn(p.precio) : 'Precio por confirmar'}${p.precio ? (renta ? '<small>al mes</small>' : '<small>precio de venta</small>') : ''}</div>
    </header>
    ${stats.some(s => s[1]) ? `<section class="sec"><div class="stats">${stats.filter(s => s[1]).map(([i, v, l]) => `<div class="stat">${ic(i)}<b>${esc(v)}</b><span>${l}</span></div>`).join('')}</div></section>` : ''}
    ${feats.length ? `<section class="sec"><h2>Características</h2><div class="feats">${feats.map(([i, t, no]) => `<span class="feat${no ? ' no' : ''}">${ic(i)}${esc(t)}</span>`).join('')}</div></section>` : ''}
    ${p.link || src ? `<section class="sec"><h2>Dónde la vimos</h2>${p.link ? `<a class="panel srclink" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="fav-ico">${ic('link-2')}</span><span class="t"><b>${esc(src || 'Abrir anuncio')}</b><span>${esc(p.link)}</span></span>${ic('external-link')}</a>` : `<div class="panel srclink"><span class="fav-ico">${ic('map-pin')}</span><span class="t"><b>${esc(src)}</b><span>Sin link guardado</span></span></div>`}</section>` : ''}
    ${(p.contactoNombre || tel) ? `<section class="sec"><h2>Contacto</h2><div class="panel contact"><span class="avatar">${esc(ini)}</span><span class="who"><b>${esc(p.contactoNombre || 'Contacto')}</b><span>${esc(tel || 'Sin teléfono')}</span></span>
      ${tel ? `<a class="round" href="tel:${esc(tel.replace(/[^\d+]/g, ''))}" aria-label="Llamar">${ic('phone')}</a>` : ''}
      ${wa ? `<a class="round" href="${wa}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('message-circle')}</a>` : ''}</div></section>` : ''}
    <section class="sec"><h2>Ubicación</h2>
      ${hasLoc ? `<div class="minimap" id="minimap"></div>
      <div class="maplinks"><a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}">${ic('navigation', 'sm')}Google Maps</a>
      <a class="btn ghost" target="_blank" rel="noopener" href="https://maps.apple.com/?q=${encodeURIComponent(p.titulo || 'Propiedad')}&ll=${p.lat},${p.lng}">${ic('map', 'sm')}Apple Maps</a></div>`
      : `<div class="panel" style="display:flex;gap:12px;align-items:center">${ic('map-pin')}<span class="prose" style="flex:1">Aún no marcan dónde está.</span><a class="btn soft" style="height:42px;padding:0 16px" href="#/editar/${p.id}">Marcar</a></div>`}
    </section>
    <section class="sec"><h2>¿Cómo vamos?</h2><div class="status-seg">${ESTATUS.map(([v, t]) => `<button data-st="${v}" aria-pressed="${(p.estatus || 'por-ver') === v}">${t}</button>`).join('')}</div></section>
    ${p.notas ? `<section class="sec"><h2>Notas</h2><div class="panel"><p class="notes">${esc(p.notas)}</p></div></section>` : ''}
    <p class="meta">Guardada el ${new Date(p.createdAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
  </article>
  <div class="dock">
    <a class="btn ghost" href="#/editar/${p.id}" aria-label="Editar">${ic('pencil')}</a>
    ${p.link ? `<a class="btn primary" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="ell">${src ? 'Abrir en ' + esc(src) : 'Abrir anuncio'}</span>${ic('external-link', 'sm')}</a>`
      : tel ? `<a class="btn primary" href="${wa || 'tel:' + tel}" target="_blank" rel="noopener">${ic('message-circle', 'sm')}Escribir al contacto</a>`
      : `<a class="btn primary" href="#/editar/${p.id}">${ic('pencil', 'sm')}Completar ficha</a>`}
  </div>`;
  window.scrollTo(0, 0);
  hydrateImgs();
  const tr = $('#gtrack');
  if (fotos.length > 1) tr.addEventListener('scroll', () => { const i = Math.round(tr.scrollLeft / tr.clientWidth); $$('.gdots i').forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
  if (fotos.length) tr.addEventListener('click', e => { const im = e.target.closest('img'); if (im) viewer(fotos, +im.dataset.i); });
  $$('[data-st]').forEach(b => b.onclick = async () => {
    p.estatus = b.dataset.st; p.updatedAt = Date.now(); await db.saveProp(p);
    $$('[data-st]').forEach(x => x.setAttribute('aria-pressed', x === b)); toast(estatusTxt(p.estatus));
  });
  $('#share').onclick = async () => {
    const txt = [p.titulo || nombreTipo(p), p.precio ? mxn(p.precio) + (renta ? ' al mes' : '') : '', lugar(p), p.link || ''].filter(Boolean).join('\n');
    try { if (navigator.share) await navigator.share({ title: p.titulo, text: txt }); else { await navigator.clipboard.writeText(txt); toast('Copiado'); } } catch { }
  };
  if (hasLoc) {
    const m = L.map('minimap', { zoomControl: false, attributionControl: true, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, keyboard: false }).setView([p.lat, p.lng], 15);
    L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(m);
    L.marker([p.lat, p.lng], { icon: pin(p) }).addTo(m);
    mapa = m; offlineNote($('#minimap'));
  }
}
function viewer(fotos, start) {
  const d = document.createElement('dialog');
  d.className = 'viewer';
  d.innerHTML = `<button class="round" aria-label="Cerrar">${ic('x')}</button><div class="gtrack">${fotos.map(f => `<img data-ph="${f}" alt="">`).join('')}</div>`;
  document.body.append(d);
  hydrateImgs(d).then(() => { const t = $('.gtrack', d); t.scrollLeft = t.clientWidth * start; });
  $('button', d).onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
}

/* ---------------- mapa ---------------- */
function pin(p) {
  return L.divIcon({ className: `pin ${p.tipo}${p.fav ? ' fav' : ''}`, html: `<div>${p.fav ? ic('heart', 'sm') : ''}${corto(p.precio)}</div>`, iconSize: [0, 0] });
}
function offlineNote(el) {
  if (navigator.onLine) return;
  const n = document.createElement('div'); n.className = 'offline-in';
  n.textContent = 'Sin internet: el mapa aparece cuando vuelvas a tener señal. La ubicación ya está guardada.';
  el.append(n);
}
function viewMap() {
  const con = props.filter(p => p.lat != null && p.lng != null && (F.estado === 'todos' || p.estado === F.estado));
  const estados = [...new Set(props.filter(p => p.lat != null).map(p => p.estado).filter(Boolean))];
  app.innerHTML = `<div class="mapscreen"><div id="bigmap"></div>
    <div class="maptop"><div class="chips" role="group" aria-label="Estado">
      <button class="chip" data-est="todos" aria-pressed="${F.estado === 'todos'}">Todos <span class="count">${props.filter(p => p.lat != null).length}</span></button>
      ${estados.map(e => `<button class="chip" data-est="${esc(e)}" aria-pressed="${F.estado === e}">${esc(e)}</button>`).join('')}</div></div>
    <div class="mapcard" id="mapcard" hidden></div>
    ${!navigator.onLine ? `<div class="offline">${ic('info')}<span>Sin internet. Los pines están, el mapa de fondo se carga cuando haya señal.</span></div>` : ''}
    ${!con.length ? `<div class="offline" style="background:var(--card);color:var(--ink);box-shadow:var(--shadow-lift)">${ic('map-pin')}<span>Todavía no hay casas con ubicación. Márquenla al agregar o editar una ficha.</span></div>` : ''}
  </div>`;
  const m = L.map('bigmap', { zoomControl: false }).setView([23.6, -102.5], 5);
  L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(m);
  mapa = m;
  const mk = con.map(p => L.marker([p.lat, p.lng], { icon: pin(p) }).addTo(m).on('click', () => {
    const c = $('#mapcard'); c.hidden = false; c.innerHTML = card(p).replace('class="pcard', 'class="pcard fade-in'); hydrateImgs(c);
  }));
  if (mk.length) m.fitBounds(L.featureGroup(mk).getBounds().pad(.25), { maxZoom: 14 });
  else if (F.estado !== 'todos') m.setView(estadoCentro(F.estado), 8);
  m.on('click', () => { $('#mapcard').hidden = true; });
  $$('[data-est]').forEach(b => b.onclick = () => { F.estado = b.dataset.est; route(); });
}

/* ---------------- formulario ---------------- */
async function compress(file) {
  const max = 1600;
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
}
async function viewForm(id) {
  const orig = id ? (props.find(x => x.id === id) || await db.getProp(id)) : null;
  if (id && !orig) { location.hash = '#/'; return; }
  const p = orig ? structuredClone(orig) : { id: uid(), tipo: F.tipo !== 'todo' ? F.tipo : 'renta', subtipo: F.sub !== 'todo' ? F.sub : 'casa', estado: F.estado !== 'todos' ? F.estado : '', recamaras: 0, banos: 0, estacionamientos: 0, mascotas: '', amueblada: '', estatus: 'por-ver', fotos: [], createdAt: Date.now() };
  const nuevas = new Map(); // id -> blob
  const quitadas = [];
  const sel = (n, opts) => `<div class="seg">${opts.map(([v, t]) => `<button type="button" data-k="${n}" data-v="${v}" aria-pressed="${p[n] === v}">${t}</button>`).join('')}</div>`;
  const step = (k, ico, l) => `<div class="stepper"><div class="lbl">${ic(ico, 'sm')}${l}</div><div class="ctl"><button type="button" data-step="${k}" data-d="-1" aria-label="Menos ${l}">−</button><output id="o-${k}">${p[k] || 0}</output><button type="button" data-step="${k}" data-d="1" aria-label="Más ${l}">+</button></div></div>`;
  app.innerHTML = `<div class="screen fade-in">
    <div class="formhead"><a class="round" href="${orig ? '#/p/' + p.id : '#/'}" aria-label="Cancelar">${ic('arrow-left')}</a><h1>${orig ? 'Editar ficha' : 'Nueva propiedad'}</h1></div>
    <form id="f" novalidate>
      <div class="fcard">
        <label class="field"><span>¿Qué es?</span><div class="seg">${[['renta', 'En renta', 'key-round'], ['venta', 'En venta', 'tag'], ['terreno', 'Terreno', 'land-plot']].map(([v, t, i]) => `<button type="button" data-k="tipo" data-v="${v}" aria-pressed="${p.tipo === v}">${ic(i, 'sm')}${t}</button>`).join('')}</div></label>
        <div class="field" id="subseg" ${p.tipo === 'terreno' ? 'hidden' : ''}><div class="seg">${[['casa', 'Casa', 'house'], ['depa', 'Departamento', 'building-2']].map(([v, t, i]) => `<button type="button" data-k="subtipo" data-v="${v}" aria-pressed="${p.subtipo === v}">${ic(i, 'sm')}${t}</button>`).join('')}</div></div>
        <label class="field"><span>Nombre para reconocerla</span><input class="inp" name="titulo" placeholder="Ej. Casa con jardín en Juriquilla" value="${esc(p.titulo || '')}" maxlength="80"></label>
        <label class="field"><span id="plabel">${p.tipo === 'renta' ? 'Renta mensual' : 'Precio de venta'}</span><div class="prefix"><i>$</i><input class="inp" name="precio" inputmode="numeric" placeholder="0" value="${p.precio ? p.precio.toLocaleString('es-MX') : ''}"></div></label>
      </div>
      <div class="fcard"><h2>${ic('link-2')}¿Dónde la vieron?</h2>
        <div class="sitios" role="group" aria-label="Sitio">${SITIOS.map(x => `<button type="button" class="mini" data-sitio="${esc(x)}" aria-pressed="${sitioDe(p) === x}">${esc(x)}</button>`).join('')}</div>
        <label class="field" style="margin-top:12px"><span>Otro sitio</span><input class="inp" name="sitio" placeholder="Ej. Casas y Terrenos, una inmobiliaria…" value="${esc(SITIOS.includes(sitioDe(p)) ? '' : sitioDe(p))}"></label>
        <label class="field"><span>Link del anuncio</span><input class="inp" name="link" type="url" inputmode="url" placeholder="Pega aquí el link para abrirlo después" value="${esc(p.link || '')}"></label>
        <p class="hint" id="srcHint" ${p.link ? '' : 'hidden'}></p>
      </div>
      <div class="fcard"><h2>${ic('camera')}Fotos</h2>
        <div class="photos" id="photos"></div>
        <p class="hint">La primera es la portada. Se guardan comprimidas en el teléfono.</p>
      </div>
      <div class="fcard"><h2>${ic('map-pin')}Ubicación</h2>
        <div class="row2">
          <label class="field"><span>Estado</span><select class="inp" name="estado"><option value="">Elegir…</option>${ESTADOS.map(([e]) => `<option ${p.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
          <label class="field"><span>Ciudad o colonia</span><input class="inp" name="ciudad" placeholder="Ej. Zapopan" value="${esc(p.ciudad || '')}"></label>
        </div>
        <div class="picker" id="picker"></div>
        <p class="hint" id="locHint">Toca el mapa para poner el pin, o pega un link de Google Maps abajo.</p>
        <div style="display:flex;gap:8px;margin-top:10px">
          <input class="inp" id="glink" placeholder="Link de Google Maps o 20.59, -100.39" style="flex:1">
          <button type="button" class="round" id="aqui" aria-label="Usar mi ubicación" style="width:50px;height:50px;box-shadow:none;background:var(--ground)">${ic('locate-fixed')}</button>
        </div>
      </div>
      <div class="fcard" id="det-casa" ${p.tipo !== 'terreno' ? '' : 'hidden'}><h2 id="dettitle">${ic(iconoTipo(p))}${p.subtipo === 'depa' ? 'El depa' : 'La casa'}</h2>
        <div class="steps">${step('recamaras', 'bed-double', 'Recámaras')}${step('banos', 'bath', 'Baños')}${step('estacionamientos', 'car', 'Autos')}</div>
        <div id="solo-renta" ${p.tipo === 'renta' ? '' : 'hidden'}>
          <label class="field" style="margin-top:16px"><span>¿Aceptan mascotas?</span>${sel('mascotas', [['si', 'Sí'], ['no', 'No'], ['?', 'Preguntar']])}</label>
          <label class="field"><span>¿Amueblada?</span>${sel('amueblada', [['si', 'Sí'], ['semi', 'Semi'], ['no', 'No']])}</label>
        </div>
        <div id="solo-venta" ${p.tipo === 'venta' ? '' : 'hidden'}>
          <label class="field" style="margin-top:16px"><span>¿Nueva o usada?</span>${sel('estreno', [['nueva', 'A estrenar'], ['usada', 'Usada']])}</label>
          <label class="field"><span>¿Aceptan crédito (Infonavit, bancario)?</span>${sel('credito', [['si', 'Sí'], ['no', 'No'], ['?', 'Preguntar']])}</label>
        </div>
        <label class="field" style="margin-top:16px"><span>m² de construcción</span><input class="inp" name="m2c" inputmode="numeric" placeholder="Opcional" value="${p.m2c || ''}"></label>
      </div>
      <div class="fcard" id="det-terreno" ${p.tipo === 'terreno' || (p.tipo === 'venta' && p.subtipo === 'casa') ? '' : 'hidden'}><h2>${ic('land-plot')}<span id="terrtitle">${p.tipo === 'terreno' ? 'El terreno' : 'Terreno de la casa'}</span></h2>
        <label class="field"><span>Superficie en m²</span><input class="inp" name="m2t" inputmode="numeric" placeholder="Ej. 300" value="${p.m2t || ''}"></label>
        <p class="hint" id="pm2"></p>
      </div>
      <div class="fcard"><h2>${ic('user-round')}Contacto</h2>
        <label class="field"><span>Nombre</span><input class="inp" name="contactoNombre" placeholder="Dueño, inmobiliaria…" value="${esc(p.contactoNombre || '')}" autocomplete="off"></label>
        <label class="field"><span>Teléfono o WhatsApp</span><input class="inp" name="contactoTel" type="tel" inputmode="tel" placeholder="10 dígitos" value="${esc(p.contactoTel || '')}" autocomplete="off"></label>
      </div>
      <div class="fcard"><h2>${ic('notebook-pen')}Notas</h2>
        <label class="field"><span class="sr">Notas</span><textarea class="inp" name="notas" placeholder="Depósito, requisitos, qué nos gustó, qué no…">${esc(p.notas || '')}</textarea></label>
      </div>
      ${orig ? `<button type="button" class="btn danger block" id="del">${ic('trash-2')}Eliminar esta ficha</button>` : ''}
    </form>
  </div>
  <div class="savebar"><button class="btn primary block" id="save">${ic('check')}${orig ? 'Guardar cambios' : 'Guardar propiedad'}</button></div>`;
  window.scrollTo(0, 0);
  const f = $('#f');
  const val = n => f.elements[n].value.trim();

  // segmentos
  $$('[data-k]').forEach(b => b.onclick = () => {
    const k = b.dataset.k; p[k] = p[k] === b.dataset.v && k !== 'tipo' && k !== 'subtipo' ? '' : b.dataset.v;
    $$(`[data-k="${k}"]`).forEach(x => x.setAttribute('aria-pressed', p[k] === x.dataset.v));
    if (k === 'tipo' || k === 'subtipo') {
      if (p.tipo !== 'terreno' && !p.subtipo) p.subtipo = 'casa';
      $('#subseg').hidden = $('#det-casa').hidden = p.tipo === 'terreno';
      $('#solo-renta').hidden = p.tipo !== 'renta'; $('#solo-venta').hidden = p.tipo !== 'venta';
      $('#det-terreno').hidden = !(p.tipo === 'terreno' || (p.tipo === 'venta' && p.subtipo === 'casa'));
      $('#terrtitle').textContent = p.tipo === 'terreno' ? 'El terreno' : 'Terreno de la casa';
      $('#dettitle').innerHTML = ic(iconoTipo(p)) + (p.subtipo === 'depa' ? 'El depa' : 'La casa');
      $('#plabel').textContent = p.tipo === 'renta' ? 'Renta mensual' : 'Precio de venta';
    }
  });
  $$('[data-step]').forEach(b => b.onclick = () => { const k = b.dataset.step; p[k] = Math.max(0, Math.min(20, (p[k] || 0) + +b.dataset.d)); $('#o-' + k).textContent = p[k]; });
  $$('input[inputmode=numeric]', f).forEach(i => i.addEventListener('input', () => { const n = num(i.value); i.value = n == null ? '' : n.toLocaleString('es-MX'); pm2(); }));
  const pm2 = () => { const a = num(val('precio')), b = num(val('m2t')); $('#pm2').textContent = a && b && p.tipo === 'terreno' ? `Sale a ${mxn(Math.round(a / b))} por m²` : ''; };
  pm2();
  let sitio = sitioDe(p);
  const pintaSitio = () => { $$('[data-sitio]').forEach(x => x.setAttribute('aria-pressed', x.dataset.sitio === sitio)); };
  $$('[data-sitio]').forEach(b => b.onclick = () => { sitio = sitio === b.dataset.sitio ? '' : b.dataset.sitio; f.elements.sitio.value = ''; pintaSitio(); });
  f.elements.sitio.addEventListener('input', e => { sitio = e.target.value.trim(); pintaSitio(); });
  const srcHint = () => {
    const s = portal(val('link')); const h = $('#srcHint'); h.hidden = !s; h.className = 'hint ok'; h.innerHTML = s ? `${ic('check', 'sm')} Link de ${esc(s)}` : '';
    if (s && !val('sitio') && (!sitio || SITIOS.includes(sitio))) { sitio = SITIOS.includes(s) ? s : sitio; if (!SITIOS.includes(s) && !sitio) { sitio = s; f.elements.sitio.value = s; } pintaSitio(); }
  };
  f.elements.link.addEventListener('input', srcHint); srcHint();
  f.elements.link.addEventListener('change', () => { const c = coordsDe(val('link')); if (c) setPin(c, true); });

  // fotos
  const drawPhotos = async () => {
    const box = $('#photos');
    box.innerHTML = p.fotos.map((id, i) => `<div class="ph"><img data-ph="${id}" alt="Foto ${i + 1}">${i === 0 ? '<span class="cover">Portada</span>' : ''}<button type="button" data-rm="${id}" aria-label="Quitar foto">${ic('x', 'sm')}</button></div>`).join('')
      + `<label class="addph">${ic('image-plus', 'lg')}Agregar<input type="file" accept="image/*" multiple class="sr" id="fin"></label>`;
    for (const img of $$('img', box)) { const id = img.dataset.ph; img.src = nuevas.has(id) ? (urls.get(id) || (urls.set(id, URL.createObjectURL(nuevas.get(id))), urls.get(id))) : (await photoURL(id) || ''); }
    $$('[data-rm]', box).forEach(b => b.onclick = () => { const id = b.dataset.rm; p.fotos = p.fotos.filter(x => x !== id); if (nuevas.has(id)) nuevas.delete(id); else quitadas.push(id); drawPhotos(); });
    $('#fin').onchange = async e => {
      const files = [...e.target.files]; if (!files.length) return;
      toast(`Procesando ${files.length} foto${files.length > 1 ? 's' : ''}…`, 'camera');
      for (const file of files) { try { const blob = await compress(file); const pid = uid(); nuevas.set(pid, blob); p.fotos.push(pid); } catch { toast('No se pudo leer una foto', 'info'); } }
      drawPhotos();
    };
  };
  drawPhotos();

  // mapa selector
  const pk = L.map('picker', { zoomControl: false }).setView(p.lat != null ? [p.lat, p.lng] : (p.estado ? estadoCentro(p.estado) : [23.6, -102.5]), p.lat != null ? 15 : p.estado ? 8 : 4);
  L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(pk);
  mapa = pk; offlineNote($('#picker'));
  let mk = null;
  function setPin(c, fly) {
    p.lat = +c[0].toFixed(6); p.lng = +c[1].toFixed(6);
    if (mk) mk.setLatLng(c); else mk = L.marker(c, { icon: L.divIcon({ className: 'pin', html: `<div>${ic('map-pin', 'sm')}Aquí</div>`, iconSize: [0, 0] }) }).addTo(pk);
    if (fly) pk.setView(c, 16);
    const h = $('#locHint'); h.className = 'hint ok'; h.innerHTML = `${ic('check', 'sm')} Ubicación marcada (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}). Toca otra parte para moverla.`;
  }
  if (p.lat != null) setPin([p.lat, p.lng]);
  pk.on('click', e => setPin([e.latlng.lat, e.latlng.lng]));
  f.elements.estado.addEventListener('change', () => { if (p.lat == null && val('estado')) pk.setView(estadoCentro(val('estado')), 8); });
  $('#glink').addEventListener('input', e => {
    const c = coordsDe(e.target.value);
    if (c) setPin(c, true);
    else if (/goo\.gl|maps\.app/.test(e.target.value)) { const h = $('#locHint'); h.className = 'hint'; h.textContent = 'Los links cortos no traen coordenadas: ábrelo, copia el link largo del navegador o toca el mapa.'; }
  });
  $('#aqui').onclick = () => {
    if (!navigator.geolocation) return toast('Tu teléfono no comparte ubicación', 'info');
    navigator.geolocation.getCurrentPosition(pos => setPin([pos.coords.latitude, pos.coords.longitude], true), () => toast('Permite la ubicación para usar esto', 'info'), { enableHighAccuracy: true, timeout: 10000 });
  };

  // eliminar
  if (orig) $('#del').onclick = async () => {
    if (!confirm('¿Eliminar esta ficha y sus fotos? No se puede deshacer.')) return;
    await db.removeProp(orig); await load(); toast('Ficha eliminada', 'trash-2'); location.hash = '#/';
  };

  // guardar
  $('#save').onclick = async () => {
    const ok = val('titulo') || val('link') || sitio || val('precio') || p.fotos.length;
    if (!ok) { toast('Agrega al menos un nombre, link, precio o foto', 'info'); f.elements.titulo.focus(); return; }
    Object.assign(p, {
      link: val('link'), sitio, titulo: val('titulo'), precio: num(val('precio')), estado: val('estado'), ciudad: val('ciudad'),
      m2c: num(val('m2c')), m2t: num(val('m2t')), contactoNombre: val('contactoNombre'), contactoTel: val('contactoTel'), notas: f.elements.notas.value.trim(),
      updatedAt: Date.now(),
    });
    if (p.tipo === 'terreno') delete p.subtipo;
    if (!p.titulo) p.titulo = `${p.tipo === 'terreno' ? 'Terreno' : p.subtipo === 'depa' ? 'Depa' : 'Casa'}${p.ciudad ? ' en ' + p.ciudad : ''}`;
    for (const [pid, blob] of nuevas) await db.putPhoto({ id: pid, prop: p.id, blob });
    for (const pid of quitadas) await db.delPhoto(pid);
    await db.queueDelete(quitadas.map(x => `fotos/${x}.jpg`));
    await db.saveProp(p); await load();
    toast(orig ? 'Cambios guardados' : 'Propiedad guardada');
    location.hash = '#/p/' + p.id;
  };
}

/* ---------------- compartir / respaldo ---------------- */
const b64 = blob => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
const unb64 = async d => (await fetch(d)).blob();
async function exportar(conFotos) {
  const fotos = conFotos ? await Promise.all((await db.allPhotos()).map(async ph => ({ id: ph.id, prop: ph.prop, data: await b64(ph.blob) }))) : [];
  const data = { app: 'nido', version: 1, exportado: new Date().toISOString(), props: await db.allProps(), fotos };
  const name = `nido-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Nuestras casas', text: 'Ábrelo en la app Casas → Sincronizar → Importar' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Archivo descargado', 'download');
}
async function importar(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Ese archivo no es de la app Casas', 'info'); }
  if (data.app !== 'nido' || !Array.isArray(data.props)) return toast('Ese archivo no es de la app Casas', 'info');
  let nuevas = 0, act = 0;
  for (const ph of data.fotos || []) { if (!(await db.getPhoto(ph.id))) await db.putPhoto({ id: ph.id, prop: ph.prop, blob: await unb64(ph.data) }); }
  for (const p of data.props) {
    const ex = await db.getProp(p.id);
    const { _sha, _dirty, ...limpio } = p;
    if (!ex) { await db.saveProp(limpio); nuevas++; }
    else if ((p.updatedAt || 0) > (ex.updatedAt || 0)) { await db.saveProp({ ...limpio, _sha: ex._sha }); act++; }
  }
  await load();
  toast(`${nuevas} nuevas, ${act} actualizadas`);
}
function syncIcon() {
  return { off: ic('cloud-off'), offline: ic('cloud-off'), syncing: ic('refresh-cw', 'spin'), ok: ic('cloud-check'), error: ic('cloud-off', 'warn') }[sync.status] || ic('cloud');
}
function hace(t) {
  if (!t) return 'nunca';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : new Date(t).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function syncTxt() {
  return { off: 'Sin conectar', offline: 'Sin internet: se sincroniza al volver la señal', syncing: 'Sincronizando…', ok: `Sincronizado ${hace(sync.last)}`, error: sync.error || 'Error al sincronizar' }[sync.status];
}
async function viewShare() {
  let uso = '';
  try { const e = await navigator.storage.estimate(); uso = `${(e.usage / 1048576).toFixed(1)} MB`; } catch { }
  const nf = (await db.allPhotos()).length;
  const cfg = await getConfig();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  app.innerHTML = `<div class="screen fade-in">
    <header class="top"><div><h1>Sincronizar</h1><p>Las mismas casas en los dos teléfonos.</p></div></header>
    ${cfg?.token ? `
    <div class="panel syncpanel" id="syncpanel">
      <span class="ico ${sync.status}">${syncIcon()}</span>
      <span class="t"><b>${sync.status === 'error' ? 'No se pudo sincronizar' : 'Sincronización automática'}</b><span id="synctxt">${esc(syncTxt())}</span></span>
      <button class="round" id="now" aria-label="Sincronizar ahora">${ic('refresh-cw')}</button>
    </div>
    <div class="list">
      <button id="invite"><span class="ico">${ic('share-2')}</span><span class="t"><b>Enlazar el teléfono de mi pareja</b><span>Mándale un link por WhatsApp y queda conectado</span></span>${ic('chevron-right')}</button>
      <button id="unlink"><span class="ico">${ic('cloud-off')}</span><span class="t"><b>Desconectar este teléfono</b><span>Las casas se quedan aquí, solo deja de sincronizar</span></span>${ic('chevron-right')}</button>
    </div>` : `
    <form class="fcard" id="cfgform"><h2>${ic('cloud')}Conectar la nube gratuita</h2>
      <p class="prose" style="margin:0 0 14px">Sus casas y fotos se guardan en un repositorio <b>privado</b> de tu GitHub. Es gratis, sin anuncios y nadie más lo ve.</p>
      <label class="field"><span>Repositorio de datos</span><input class="inp" name="repo" placeholder="usuario/casas-datos" value="amarillo07/casas-datos" autocapitalize="off" autocomplete="off" spellcheck="false"></label>
      <label class="field"><span>Token de acceso</span><input class="inp" name="token" type="password" placeholder="github_pat_…" autocomplete="off" spellcheck="false"></label>
      <p class="hint" id="cfgmsg"></p>
      <button class="btn primary block" style="margin-top:6px">${ic('key-round', 'sm')}Conectar</button>
      <details class="prose" style="margin-top:14px"><summary><b>¿Cómo saco el token?</b></summary>
        <ol><li>Crea un repo <b>privado</b> llamado <i>casas-datos</i> en GitHub.</li>
        <li>Ve a <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → Fine-grained token</a>.</li>
        <li>Expiración: la más larga. <i>Only select repositories</i> → <b>casas-datos</b>.</li>
        <li>Permisos → <b>Contents: Read and write</b>. Genera y pégalo aquí.</li></ol>
        <p>Tu pareja no necesita GitHub: le mandas el link de enlace desde aquí.</p></details>
    </form>`}
    <div class="storage">
      <div class="stat">${ic('house')}<b>${props.length}</b><span>Fichas</span></div>
      <div class="stat">${ic('camera')}<b>${nf}</b><span>Fotos</span></div>
      <div class="stat">${ic('layers-2')}<b>${uso || '—'}</b><span>En el teléfono</span></div>
    </div>
    <div class="list">
      <button id="exp"><span class="ico">${ic('download')}</span><span class="t"><b>Respaldo en archivo</b><span>Descarga todo con fotos, por si acaso</span></span>${ic('chevron-right')}</button>
      <label><span class="ico">${ic('upload')}</span><span class="t"><b>Importar archivo</b><span>Suma un respaldo sin borrar lo que ya tienes</span></span>${ic('chevron-right')}<input type="file" accept="application/json,.json" class="sr" id="imp"></label>
    </div>
    ${standalone ? '' : `<div class="fcard prose"><h2>${ic('plus')}Instálala en tu pantalla de inicio</h2>
      <p style="margin:0 0 6px"><b>iPhone (Safari):</b> botón Compartir → <i>Agregar a inicio</i>.</p>
      <p style="margin:0"><b>Android (Chrome):</b> menú ⋮ → <i>Instalar app</i>.</p>
      <p class="hint">Instalada funciona sin internet y el iPhone no borra sus datos.</p></div>`}
    <p class="meta">Sin internet todo sigue funcionando; los cambios se suben solos cuando regresa la señal.</p>
  </div>`;
  $('#exp').onclick = () => exportar(true);
  $('#imp').onchange = async e => { if (e.target.files[0]) { await importar(e.target.files[0]); viewShare(); } };
  if (cfg?.token) {
    $('#now').onclick = async () => { const r = await syncNow(); await load(); toast(sync.status === 'ok' ? (r.cambios ? `${r.cambios} cambios recibidos` : 'Todo al día') : syncTxt(), sync.status === 'ok' ? 'cloud-check' : 'info'); };
    $('#invite').onclick = async () => {
      const url = linkEnlace(cfg);
      const text = 'Abre este link en Safari para enlazar la app Casas (es privado, no lo compartas con nadie más):';
      try { if (navigator.share) await navigator.share({ title: 'Enlazar la app Casas', text, url }); else { await navigator.clipboard.writeText(url); toast('Link copiado'); } } catch { }
    };
    $('#unlink').onclick = async () => { if (!confirm('¿Dejar de sincronizar este teléfono? Las casas se quedan guardadas aquí.')) return; await setConfig(null); sync.status = 'off'; viewShare(); };
  } else {
    $('#cfgform').onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target), msg = $('#cfgmsg');
      const c = { repo: String(fd.get('repo')).trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), token: String(fd.get('token')).trim() };
      if (!/^[\w.-]+\/[\w.-]+$/.test(c.repo) || !c.token) { msg.className = 'hint'; msg.textContent = 'Escribe el repositorio como usuario/nombre y pega el token.'; return; }
      await conectar(c, msg);
    };
  }
}
async function conectar(c, msg) {
  if (msg) { msg.className = 'hint'; msg.textContent = 'Revisando acceso…'; }
  try {
    c.branch = await testSync(c);
    await setConfig(c);
    toast('Conectado. Sincronizando…', 'cloud');
    await syncNow(); await load();
    return true;
  } catch (e) {
    const t = e.status === 401 ? 'El token no es válido.' : e.status === 404 ? 'No encuentro ese repositorio o el token no tiene acceso a él.' : e.message;
    if (msg) { msg.className = 'hint'; msg.style.color = 'var(--danger)'; msg.textContent = t; } else toast(t, 'info');
    return false;
  }
}

/* ---------------- router ---------------- */
async function route() {
  if (mapa) { mapa.remove(); mapa = null; }
  $$('dialog').forEach(d => d.remove());
  const h = location.hash.replace(/^#/, '') || '/';
  const [, a, b] = h.split('/');
  const key = !a ? 'home' : a;
  $$('#nav a').forEach(x => x.dataset.r === key ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  $('#nav').hidden = a === 'p' || a === 'editar' || a === 'nueva' || a === 'enlazar';
  if (a === 'p') return viewDetail(b);
  if (a === 'nueva') return viewForm();
  if (a === 'editar') return viewForm(b);
  if (a === 'mapa') return viewMap();
  if (a === 'compartir') return viewShare();
  if (a === 'enlazar') {
    const c = leerEnlace(b);
    history.replaceState(null, '', location.pathname + '#/compartir');
    if (!c) { toast('Ese link de enlace no es válido', 'info'); return viewShare(); }
    app.innerHTML = `<div class="screen"><div class="empty"><div class="art">${ic('refresh-cw', 'spin')}</div><h2>Enlazando con tu pareja…</h2><p>Bajando las casas y sus fotos. Puede tardar un poco la primera vez.</p></div></div>`;
    const ok = await conectar(c);
    return ok ? (location.hash = '#/') : viewShare();
  }
  window.scrollTo(0, 0);
  viewHome();
}
window.addEventListener('hashchange', route);

(async () => {
  await load();
  await initSync();
  route();
  onLocalChange(() => syncSoon());
  onSync(async st => {
    const b = $('#syncbtn'); if (b) b.innerHTML = syncIcon();
    const t = $('#synctxt'); if (t) t.textContent = syncTxt();
    const pi = $('#syncpanel .ico'); if (pi) { pi.className = 'ico ' + st.status; pi.innerHTML = syncIcon(); }
    if (st.status === 'ok' || st.status === 'error') {
      const antes = JSON.stringify(props.map(p => [p.id, p.updatedAt]));
      await load();
      const h = location.hash;
      if (JSON.stringify(props.map(p => [p.id, p.updatedAt])) !== antes && (h === '' || h === '#/' || h === '#/mapa')) route();
    }
  });
  syncNow();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => { });
  // Actualización automática: busca versión nueva al abrir y al volver a la app; si llega, recarga sola.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => { });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('online', check);
      setInterval(check, 30 * 60000);
    }).catch(() => { });
    let recargado = false;
    const recargar = () => {
      if (recargado) return;
      const h = location.hash;
      if (h.startsWith('#/nueva') || h.startsWith('#/editar')) { window.addEventListener('hashchange', recargar, { once: true }); return; } // no perder lo que estás escribiendo
      recargado = true; location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) recargar(); });
  }
})();
