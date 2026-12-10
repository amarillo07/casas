// IndexedDB: propiedades + fotos (blobs) + meta. Todo vive en el teléfono.
const DB_NAME = 'nido-casas', DB_VER = 2;
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('props')) db.createObjectStore('props', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(store, mode, fn) {
  return open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

const listeners = new Set();
export const onLocalChange = fn => listeners.add(fn);
const changed = () => listeners.forEach(f => f());

export const db = {
  allProps: () => tx('props', 'readonly', s => req(s.getAll())),
  getProp: id => tx('props', 'readonly', s => req(s.get(id))),
  /** Guarda un cambio hecho en este teléfono (se sube en la próxima sincronización). */
  saveProp: p => { p._dirty = true; return tx('props', 'readwrite', s => { s.put(p); }).then(changed); },
  /** Escritura directa (la usa la sincronización). */
  putProp: p => tx('props', 'readwrite', s => { s.put(p); }),
  delProp: id => tx('props', 'readwrite', s => { s.delete(id); }),
  getPhoto: id => tx('photos', 'readonly', s => req(s.get(id))),
  putPhoto: ph => tx('photos', 'readwrite', s => { s.put(ph); }),
  delPhoto: id => tx('photos', 'readwrite', s => { s.delete(id); }),
  allPhotos: () => tx('photos', 'readonly', s => req(s.getAll())),
  getMeta: k => tx('meta', 'readonly', s => req(s.get(k))),
  setMeta: (k, v) => tx('meta', 'readwrite', s => { s.put(v, k); }),
  /** Borra una ficha en este teléfono y apunta el borrado para la nube. */
  async removeProp(p) {
    for (const ph of p.fotos || []) await this.delPhoto(ph);
    await this.delProp(p.id);
    if (p._sha) await this.queueDelete([`props/${p.id}.json`]);
    await this.queueDelete((p.fotos || []).map(f => `fotos/${f}.jpg`));
    changed();
  },
  async queueDelete(paths) {
    if (!paths.length) return;
    const q = (await this.getMeta('pendingDeletes')) || [];
    await this.setMeta('pendingDeletes', [...new Set([...q, ...paths])]);
  },
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
