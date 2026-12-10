// IndexedDB: propiedades + fotos (blobs). Todo vive en el teléfono.
const DB_NAME = 'nido', DB_VER = 1;
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('props')) db.createObjectStore('props', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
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

export const db = {
  allProps: () => tx('props', 'readonly', s => req(s.getAll())),
  getProp: id => tx('props', 'readonly', s => req(s.get(id))),
  putProp: p => tx('props', 'readwrite', s => { s.put(p); }),
  delProp: id => tx('props', 'readwrite', s => { s.delete(id); }),
  getPhoto: id => tx('photos', 'readonly', s => req(s.get(id))),
  putPhoto: ph => tx('photos', 'readwrite', s => { s.put(ph); }),
  delPhoto: id => tx('photos', 'readwrite', s => { s.delete(id); }),
  allPhotos: () => tx('photos', 'readonly', s => req(s.getAll())),
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
