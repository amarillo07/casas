// Sincronización con un repositorio privado de GitHub que funciona como "nube" gratuita.
// Estructura en el repo:  props/<id>.json   fotos/<fotoId>.jpg
import { db } from './db.js';

const API = 'https://api.github.com';
let running = null, timer = null;
const subs = new Set();
export const state = { status: 'off', last: null, error: null };
export const onSync = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach(f => f(state));

export async function getConfig() { return db.getMeta('sync'); }
export async function setConfig(cfg) { await db.setMeta('sync', cfg); }

async function gh(cfg, path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    cache: 'no-store',
  });
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.message || `GitHub ${r.status}`); e.status = r.status; throw e; }
  return j;
}
const b64enc = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = str => { const bin = atob(str.replace(/\n/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const utf8b64 = s => b64enc(new TextEncoder().encode(s));
const b64utf8 = s => new TextDecoder().decode(b64dec(s));
const clean = p => { const { _dirty, _sha, ...rest } = p; return rest; };

/** Comprueba que el token tenga acceso de escritura al repo. Devuelve la rama principal. */
export async function test(cfg) {
  const repo = await gh(cfg, `/repos/${cfg.repo}`);
  if (!repo.permissions?.push) throw new Error('El token no tiene permiso de escritura en ese repositorio');
  if (!repo.private) throw new Error('El repositorio de datos debe ser privado');
  return repo.default_branch || 'main';
}

async function tree(cfg) {
  try {
    const t = await gh(cfg, `/repos/${cfg.repo}/git/trees/${cfg.branch}?recursive=1`);
    return new Map(t.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
  } catch (e) { if (e.status === 409 || e.status === 404) return new Map(); throw e; }
}
async function put(cfg, path, b64, sha, msg) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await gh(cfg, `/repos/${cfg.repo}/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message: msg, content: b64, branch: cfg.branch, ...(sha ? { sha } : {}) }) });
      return r.content.sha;
    } catch (e) { if (e.status === 409 && i < 2) { await new Promise(r => setTimeout(r, 800)); continue; } throw e; }
  }
}
async function del(cfg, path, sha) {
  try { await gh(cfg, `/repos/${cfg.repo}/contents/${path}`, { method: 'DELETE', body: JSON.stringify({ message: `Borrar ${path}`, sha, branch: cfg.branch }) }); }
  catch (e) { if (e.status !== 404 && e.status !== 422) throw e; }
}
const blob = (cfg, sha) => gh(cfg, `/repos/${cfg.repo}/git/blobs/${sha}`);

async function run() {
  const cfg = await getConfig();
  if (!cfg?.token || !cfg?.repo) { state.status = 'off'; emit(); return { cambios: 0 }; }
  if (!navigator.onLine) { state.status = 'offline'; emit(); return { cambios: 0 }; }
  state.status = 'syncing'; state.error = null; emit();
  let cambios = 0;
  try {
    let remote = await tree(cfg);
    // 1) borrados pendientes
    const pend = (await db.getMeta('pendingDeletes')) || [];
    for (const path of pend) if (remote.has(path)) { await del(cfg, path, remote.get(path)); remote.delete(path); }
    await db.setMeta('pendingDeletes', []);

    const locals = new Map((await db.allProps()).map(p => [p.id, p]));
    const remoteProps = [...remote].filter(([p]) => p.startsWith('props/') && p.endsWith('.json'));
    const remoteIds = new Set(remoteProps.map(([p]) => p.slice(6, -5)));

    // 2) bajar lo nuevo o cambiado en la nube
    for (const [path, sha] of remoteProps) {
      const id = path.slice(6, -5), loc = locals.get(id);
      if (loc && loc._sha === sha) continue;
      const data = JSON.parse(b64utf8((await blob(cfg, sha)).content));
      if (loc && loc._dirty && (loc.updatedAt || 0) >= (data.updatedAt || 0)) { loc._sha = sha; continue; } // gana la versión local; se sube abajo
      for (const f of data.fotos || []) {
        if (await db.getPhoto(f)) continue;
        const fsha = remote.get(`fotos/${f}.jpg`);
        if (!fsha) continue;
        const b = await blob(cfg, fsha);
        await db.putPhoto({ id: f, prop: id, blob: new Blob([b64dec(b.content)], { type: 'image/jpeg' }), _synced: true });
      }
      if (loc) for (const f of loc.fotos || []) if (!(data.fotos || []).includes(f)) await db.delPhoto(f);
      await db.putProp({ ...data, _sha: sha, _dirty: false });
      locals.set(id, { ...data, _sha: sha }); cambios++;
    }
    // 3) borrar en este teléfono lo que tu pareja borró
    for (const [id, p] of locals) {
      if (p._sha && !remoteIds.has(id) && !p._dirty) { for (const f of p.fotos || []) await db.delPhoto(f); await db.delProp(id); locals.delete(id); cambios++; }
    }
    // 4) subir fotos nuevas
    for (const ph of await db.allPhotos()) {
      if (ph._synced) continue;
      const path = `fotos/${ph.id}.jpg`;
      if (!remote.has(path)) remote.set(path, await put(cfg, path, b64enc(await ph.blob.arrayBuffer()), null, `Foto ${ph.id.slice(0, 8)}`));
      await db.putPhoto({ ...ph, _synced: true });
    }
    // 5) subir fichas cambiadas aquí
    for (const p of locals.values()) {
      if (!p._dirty && p._sha) continue;
      const path = `props/${p.id}.json`;
      const sha = await put(cfg, path, utf8b64(JSON.stringify(clean(p), null, 1)), remote.get(path), `${p._sha ? 'Editar' : 'Agregar'}: ${p.titulo || p.id}`);
      const now = await db.getProp(p.id);
      if (now && (now.updatedAt || 0) <= (p.updatedAt || 0)) await db.putProp({ ...now, _sha: sha, _dirty: false });
      else if (now) await db.putProp({ ...now, _sha: sha });
    }
    state.status = 'ok'; state.last = Date.now();
    await db.setMeta('lastSync', state.last);
  } catch (e) {
    state.status = 'error';
    state.error = e.status === 401 ? 'El token ya no es válido. Genera uno nuevo.' : e.status === 404 ? 'No encuentro el repositorio de datos.' : e.message;
  }
  emit();
  return { cambios };
}

/** Sincroniza ya (si ya hay una en curso, espera a esa). */
export function syncNow() { if (!running) running = run().finally(() => { running = null; }); return running; }
/** Sincroniza en unos segundos (agrupa varios cambios seguidos). */
export function syncSoon(ms = 1500) { clearTimeout(timer); timer = setTimeout(syncNow, ms); }

export async function initSync() {
  state.last = await db.getMeta('lastSync');
  const cfg = await getConfig();
  state.status = cfg?.token ? 'ok' : 'off'; emit();
  window.addEventListener('online', () => syncSoon(300));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(300); });
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 90000);
}

/** Link para enlazar el otro teléfono: lleva repo y token en el fragmento (#), que nunca se envía a ningún servidor. */
export function linkEnlace(cfg) {
  const code = btoa(JSON.stringify({ r: cfg.repo, t: cfg.token })).replace(/=+$/, '');
  return `${location.origin}${location.pathname}#/enlazar/${code}`;
}
export function leerEnlace(code) {
  try { const o = JSON.parse(atob(code)); return o.r && o.t ? { repo: o.r, token: o.t } : null; } catch { return null; }
}
