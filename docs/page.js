import { Vault } from './vault.js';
const $ = id => document.getElementById(id);
const MAX = 50 * 1024 * 1024;
let vault, openNames = new Set(), armed;

const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;
const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const say = (text, bad) => { $('say').textContent = text; $('say').classList.toggle('bad', !!bad); };
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }
function save(blob, name) { const a = el('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }

let busy = false;
async function act(work) {                              // one change at a time, errors shown in the page
  if (busy) return;
  busy = true; armed = null;
  try { await work(); } catch (e) { say(e.name === 'QuotaExceededError' ? 'This browser has no room left. Delete some files forever, or save a backup and start a new vault.' : e.message, true); }
  busy = false;
  if (vault) await draw();
}
const button = (label, work, name) => el('button', { type: 'button', textContent: label, ariaLabel: name ? `${label}: ${name}` : null, onclick: () => act(work) });
/** Things that cannot be undone need a second press. */
function forever(label, work, name) {
  const b = el('button', { type: 'button', className: 'danger', textContent: label, ariaLabel: `${label}: ${name}` });
  b.onclick = () => {
    if (armed === b) return act(work);
    if (armed) armed.textContent = armed.dataset.label;
    armed = b; b.dataset.label = label; b.textContent = 'Press again to confirm'; b.ariaLabel = `Press again to confirm: ${label} ${name}`;
  };
  return b;
}
const download = async id => { const f = await vault.read(id); save(new Blob([f.bytes], { type: f.type }), f.name); say(`Downloaded ${f.name}.`); };

async function draw() {
  const files = (await vault.files()).filter(f => !f.deleted || $('showDeleted').checked);
  $('files').replaceChildren(...files.map(f => {
    const last = f.versions.find(v => !v.marker), copies = f.versions.filter(v => !v.marker).length;
    const row = el('div', { className: 'item' + (f.deleted ? ' gone' : '') },
      el('div', { className: 'name' }, el('b', {}, f.name), el('span', {}, f.deleted ? `Deleted ${when(f.versions[0].time)}` : `${size(last.size)}, ${when(last.time)}`)),
      el('div', { className: 'do' }, ...(f.deleted
        ? [button('Bring back', async () => { await vault.undelete(f.name); say(`${f.name} is back.`); }, f.name), forever('Delete forever', async () => { await vault.purge(f.name); say(`${f.name} and its versions are gone. Snapshots that hold it still do.`); }, f.name)]
        : [button('Download', () => download(last.id), f.name), button('Delete', async () => { await vault.remove(f.name); say(`${f.name} is hidden behind a delete marker. You can bring it back.`); }, f.name)])));
    const list = el('details', { open: openNames.has(f.name), ontoggle: e => openNames[e.target.open ? 'add' : 'delete'](f.name) }, el('summary', {}, plural(copies, 'version')),
      ...f.versions.map((v, i) => el('div', { className: 'version' + (v.marker ? ' marker' : '') }, el('span', {}, v.marker ? `Delete marker, ${when(v.time)}` : `${when(v.time)}, ${size(v.size)}${v === f.current ? ', current' : ''}`),
        ...(v.marker ? [] : [el('div', { className: 'do' }, button('Download', () => download(v.id), `${f.name} from ${when(v.time)}`), ...(v === f.current ? [] : [button('Make current', async () => { await vault.restore(v.id); say(`${f.name} is back to the version from ${when(v.time)}.`); }, `${f.name} from ${when(v.time)}`)]))]))));
    return el('div', {}, row, list);
  }));
  if (!files.length) $('files').append(el('div', { className: 'empty' }, el('p', {}, 'No files yet. Add your own, or drop them here.'), button('Use two sample files', samples)));
  const snaps = await vault.snapshots();
  $('snaps').replaceChildren(...snaps.map(s => el('div', { className: 'item' }, el('div', { className: 'name' }, el('b', {}, when(s.time)), el('span', {}, plural(s.items.length, 'file') + (s.automatic ? ', automatic' : ''))),
    el('div', { className: 'do' }, button('Restore', async () => { const n = await vault.restoreSnapshot(s.id); say(n ? `${plural(n, 'file')} restored. Files added later were left alone.` : 'Every file already matches this snapshot.'); }, `snapshot from ${when(s.time)}`),
      forever('Delete snapshot', async () => { await vault.dropSnapshot(s.id); say('Snapshot deleted.'); }, `from ${when(s.time)}`)))));
  if (!snaps.length) $('snaps').append(el('p', { className: 'empty' }, 'None yet. A snapshot remembers every file as it is now, and survives even “Delete forever”.'));
}
async function samples() {
  const put = (n, t) => vault.add(n, 'text/plain', new TextEncoder().encode(t));
  await put('Meeting notes.txt', 'Draft one. The backup test is on Monday.');
  await put('Meeting notes.txt', 'Final. The backup test is on Tuesday at 10.');
  await put('Contacts.txt', 'Office: extension 100');
  say('Added two sample files. Meeting notes has an older version too.');
}
async function addFiles(list) {
  const skipped = []; let n = 0;
  for (const f of list) {
    if (f.size > MAX) { skipped.push(f.name); continue; }
    say(`Encrypting ${f.name}`);
    await vault.add(f.name, f.type || 'application/octet-stream', await f.arrayBuffer()); n++;
  }
  say(`${plural(n, 'file')} stored.` + (skipped.length ? ` Over 50 MB and not stored: ${skipped.join(', ')}.` : ''), skipped.length);
}

const daily = { get: () => localStorage.getItem('dailySnapshot') === '1', set: v => localStorage.setItem('dailySnapshot', v ? '1' : '0') };
async function dailySnapshot() {
  if (!daily.get()) return;
  const [last] = await vault.snapshots(), files = await vault.files();
  if (files.some(f => f.current) && (!last || new Date(last.time).toDateString() !== new Date().toDateString())) { await vault.snapshot(true); say("Vault open. Today's snapshot was taken."); }
}
let exists, backup;
function lockScreen() {
  const mode = backup ? 'backup' : exists ? 'open' : 'new';
  $('lock').hidden = false; $('inside').hidden = true;
  $('lockTitle').textContent = { new: 'Create your vault', open: 'Open your vault', backup: `Open ${backup?.name}` }[mode];
  $('lockText').textContent = { new: 'Choose a password with at least 8 characters. Nobody can recover it for you.', open: 'Enter the password you chose on this browser.', backup: exists ? 'Enter the password of this backup. It replaces the vault in this browser.' : 'Enter the password this backup was made with.' }[mode];
  $('lockGo').textContent = { new: 'Create vault', open: 'Open vault', backup: exists ? 'Replace with this backup' : 'Restore backup' }[mode];
  $('password').autocomplete = mode === 'new' ? 'new-password' : 'current-password';
  $('erase').hidden = !exists;
}
$('lock').onsubmit = async e => {
  e.preventDefault(); if ($('lockGo').disabled) return;
  const password = $('password').value; $('lockGo').disabled = true; say('Working out the key. This takes a second.');
  try {
    vault = backup ? await Vault.importFile(await backup.arrayBuffer(), password) : exists ? await Vault.unlock(password) : await Vault.create(password);
    const from = backup; backup = null; exists = true; $('password').value = '';
    $('lock').hidden = true; $('inside').hidden = false;
    say(from ? 'Backup restored.' : 'Vault open.');
    navigator.storage?.persist?.();
    await act(dailySnapshot);
  } catch (err) { say(err.message, true); $('password').select(); }
  $('lockGo').disabled = false;
};
$('import').onchange = e => { if (e.target.files[0]) { backup = e.target.files[0]; e.target.value = ''; lockScreen(); $('password').focus(); } };
$('erase').onclick = async e => {
  const b = e.currentTarget;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Press again to erase everything'; return; }
  await Vault.erase(); exists = false; delete b.dataset.sure; b.textContent = 'Erase this vault'; lockScreen(); say('The vault is erased.');
};
$('close').onclick = () => { if (busy) return; vault.close(); vault = null; openNames.clear(); $('files').replaceChildren(); $('snaps').replaceChildren(); lockScreen(); say('Vault locked.'); $('password').focus(); };
$('add').onchange = e => { const list = [...e.target.files]; e.target.value = ''; act(() => addFiles(list)); };
$('snap').onclick = () => act(async () => { const n = await vault.snapshot(); say(`Snapshot taken of ${plural(n, 'file')}.`); });
$('export').onclick = () => act(async () => { save(await vault.exportFile(), `vault-backup-${new Date().toISOString().slice(0, 10)}.scbk`); say('Backup file saved, still encrypted. Keep it on another device or drive.'); });
$('verify').onclick = () => act(async () => { const r = await vault.verify(); say(r.bad.length ? r.bad.join(' ') : `All ${plural(r.good, 'stored copy').replace('copys', 'copies')} opened correctly.`, r.bad.length); });
$('showDeleted').onchange = () => act(async () => {});
$('daily').checked = daily.get(); $('daily').onchange = e => { daily.set(e.target.checked); say(e.target.checked ? 'A snapshot is taken the first time you open the vault each day.' : 'Daily snapshots are off.'); };
$('vault').ondragover = e => { if (vault) e.preventDefault(); };
$('vault').ondrop = e => { if (vault) { e.preventDefault(); const list = [...e.dataTransfer.files]; act(() => addFiles(list)); } };
try { exists = await Vault.exists(); lockScreen(); } catch { say('This browser blocks storage on this page, so the vault cannot run. Private windows often do this.', true); }
