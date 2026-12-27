// An encrypted, versioned file store in the browser. It follows the rules the AWS project used:
// S3 versioning (deleting adds a marker) and EBS snapshots (a copy that outlives the original).
const enc = new TextEncoder(), dec = new TextDecoder();
const ROUNDS = 600000, CHECK = 'secure-cloud-storage-backup', MAGIC = 'SCBK1\n';
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

const open = () => {
  const r = indexedDB.open('backup-vault', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('meta');
    r.result.createObjectStore('versions', { keyPath: 'id' });
    r.result.createObjectStore('snapshots', { keyPath: 'id' });
  };
  return done(r);
};
async function keyFrom(password, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const seal = async (key, bytes) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes) }; };
const unseal = (key, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data);

export class Vault {
  static async exists() { const db = await open(); const m = await done(db.transaction('meta').objectStore('meta').get('lock')); db.close(); return !!m; }

  static async create(password) {
    const v = new Vault(), salt = crypto.getRandomValues(new Uint8Array(16));
    v.db = await open(); v.key = await keyFrom(password, salt);
    const lock = { salt, check: await seal(v.key, enc.encode(CHECK)) };
    await v.write(['meta'], s => s.meta.put(lock, 'lock'));
    return v;
  }
  static async unlock(password) {
    const v = new Vault(); v.db = await open();
    const lock = await done(v.db.transaction('meta').objectStore('meta').get('lock'));
    v.key = await keyFrom(password, lock.salt);
    try { await unseal(v.key, lock.check); } catch { v.db.close(); throw new Error('That password does not open this vault.'); }
    return v;
  }
  close() { this.db.close(); this.key = null; }

  async write(stores, work) {
    const t = this.db.transaction(stores, 'readwrite');
    work(Object.fromEntries(stores.map(s => [s, t.objectStore(s)])));
    return finished(t);
  }
  all(store) { return done(this.db.transaction(store).objectStore(store).getAll()); }
  async record(info, bytes) {
    this.last = Math.max(Date.now(), (this.last || 0) + 1);   // two changes never share a time
    const row = { id: crypto.randomUUID(), time: this.last, purged: false, info: await seal(this.key, enc.encode(JSON.stringify(info))) };
    if (bytes) row.body = await seal(this.key, bytes);
    await this.write(['versions'], s => s.versions.add(row));
    return row.id;
  }

  /** [{name, versions: [newest first], deleted, current}] */
  async files() {
    const names = new Map();
    for (const row of await this.all('versions')) {
      this.last = Math.max(this.last || 0, row.time);
      if (row.purged) continue;
      const info = JSON.parse(dec.decode(await unseal(this.key, row.info)));
      if (!names.has(info.name)) names.set(info.name, []);
      names.get(info.name).push({ id: row.id, time: row.time, ...info });
    }
    return [...names].map(([name, versions]) => {
      versions.sort((a, b) => b.time - a.time);
      return { name, versions, deleted: !!versions[0].marker, current: versions[0].marker ? null : versions[0] };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  async add(name, type, bytes) {
    await this.files();
    return this.record({ name, type, size: bytes.byteLength }, bytes);
  }
  async remove(name) { await this.files(); return this.record({ name, marker: true, size: 0 }); }

  async read(id) {
    const row = await done(this.db.transaction('versions').objectStore('versions').get(id));
    const info = JSON.parse(dec.decode(await unseal(this.key, row.info)));
    try { return { ...info, bytes: await unseal(this.key, row.body) }; }
    catch { throw new Error(`${info.name} is damaged and cannot be opened.`); }
  }
  /** Undo a delete: take the marker away, exactly like S3. */
  async undelete(name) {
    const f = (await this.files()).find(x => x.name === name);
    for (const v of f.versions) { if (!v.marker) break; await this.write(['versions'], s => s.versions.delete(v.id)); }
  }
  /** Make an old version current by copying it to the top. */
  async restore(id) { const f = await this.read(id); return this.add(f.name, f.type, f.bytes); }

  /** Remove a file and all its versions for good. Copies a snapshot still needs are kept, but hidden. */
  async purge(name) {
    const f = (await this.files()).find(x => x.name === name), used = await this.usedBySnapshots(), rows = await this.all('versions');
    await this.write(['versions'], s => { for (const v of f.versions) used.has(v.id) ? s.versions.put({ ...rows.find(r => r.id === v.id), purged: true }) : s.versions.delete(v.id); });
  }
  async usedBySnapshots() { return new Set((await this.all('snapshots')).flatMap(s => s.items)); }

  async snapshots() { return (await this.all('snapshots')).sort((a, b) => b.time - a.time); }
  async snapshot(automatic = false) {
    const items = (await this.files()).filter(f => f.current).map(f => f.current.id);
    if (!items.length) throw new Error('There are no files to put in a snapshot.');
    await this.write(['snapshots'], s => s.snapshots.add({ id: crypto.randomUUID(), time: Date.now(), automatic, items }));
    return items.length;
  }
  /** Bring back every file as it was. Files added later are left alone. Returns how many were changed. */
  async restoreSnapshot(id) {
    const snap = (await this.all('snapshots')).find(s => s.id === id), now = await this.files(); let n = 0;
    for (const item of snap.items) {
      if (now.some(f => f.current?.id === item)) continue;
      await this.restore(item); n++;
    }
    return n;
  }
  async dropSnapshot(id) {
    await this.write(['snapshots'], s => s.snapshots.delete(id));
    const used = await this.usedBySnapshots(), rows = await this.all('versions');
    await this.write(['versions'], s => rows.filter(r => r.purged && !used.has(r.id)).forEach(r => s.versions.delete(r.id)));
  }
  /** Opens every stored copy. AES-GCM refuses any copy with even one changed bit. */
  async verify() {
    let good = 0; const bad = [];
    for (const row of await this.all('versions')) if (row.body) try { await this.read(row.id); good++; } catch (e) { bad.push(e.message); }
    return { good, bad };
  }

  /** One file holding the whole vault, still encrypted. */
  async exportFile() {
    const lock = await done(this.db.transaction('meta').objectStore('meta').get('lock'));
    const parts = []; let at = 0;
    const put = b => { const u = new Uint8Array(b); parts.push(u); at += u.length; return [at - u.length, u.length]; };
    const box = b => b && { iv: put(b.iv), data: put(b.data) };
    const head = {
      lock: { salt: put(lock.salt), check: box(lock.check) }, snapshots: await this.all('snapshots'),
      versions: (await this.all('versions')).map(v => ({ ...v, info: box(v.info), body: box(v.body) })),
    };
    const json = enc.encode(JSON.stringify(head));
    return new Blob([MAGIC, new Uint32Array([json.length]), json, ...parts], { type: 'application/octet-stream' });
  }
  /** Replaces whatever is in this browser, but only after the password has opened the backup. */
  static async importFile(buffer, password) {
    const wrong = new Error('That is not a backup file from this page.');
    if (buffer.byteLength < 11 || dec.decode(buffer.slice(0, 6)) !== MAGIC) throw wrong;
    let head, base;
    try {
      const n = new DataView(buffer).getUint32(6, true); base = 10 + n;
      head = JSON.parse(dec.decode(buffer.slice(10, base)));
    } catch { throw wrong; }
    const get = ([at, n]) => { if (base + at + n > buffer.byteLength) throw new Error('This backup file is cut short. Use another copy.'); return buffer.slice(base + at, base + at + n); };
    const box = b => b && { iv: new Uint8Array(get(b.iv)), data: get(b.data) };
    const lock = { salt: new Uint8Array(get(head.lock.salt)), check: box(head.lock.check) };
    const versions = head.versions.map(v => { const r = { ...v, info: box(v.info), body: box(v.body) }; if (!r.body) delete r.body; return r; });
    const v = new Vault(); v.key = await keyFrom(password, lock.salt);
    try { await unseal(v.key, lock.check); } catch { throw new Error('That password does not open this backup.'); }
    v.db = await open();
    await v.write(['meta', 'versions', 'snapshots'], s => {
      s.meta.clear(); s.versions.clear(); s.snapshots.clear();
      s.meta.put(lock, 'lock'); versions.forEach(x => s.versions.add(x)); head.snapshots.forEach(x => s.snapshots.add(x));
    });
    return v;
  }
  static async erase() { const v = new Vault(); v.db = await open(); await v.write(['meta', 'versions', 'snapshots'], s => { s.meta.clear(); s.versions.clear(); s.snapshots.clear(); }); v.db.close(); }
}
