// Unit tests of useFileBackend (src/components/fileBackend.ts) against a scripted backend: node --test scripts/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useFileBackend } from '../src/components/fileBackend.ts';

const settle = async () => { for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r, 0)); };
const FOLDERS = [{ id: 'a', name: 'a', parent: '' }, { id: 'a/b', name: 'b', parent: 'a' }, { id: 'c', name: 'c', parent: '' }];

/** A backend over a map of folder -> file ids; every call is recorded. */
function backend(extra = {}) {
  const calls = [];
  const store = { a: ['1.gcode'], 'a/b': ['2.gcode'], c: [] };
  const b = {
    calls, store,
    async folders() {
      calls.push(['folders']);
      return Object.keys(store).filter(Boolean).map(id => ({ id, name: id.split('/').pop(), parent: id.includes('/') ? id.replace(/\/[^/]+$/, '') : '' }));
    },
    async list(folder) { calls.push(['list', folder]); if (!(folder in store)) throw new Error('no folder ' + folder); return store[folder].map(id => ({ id, name: id })); },
    async remove(ids, folder) { calls.push(['remove', ids, folder]); store[folder] = store[folder].filter(x => !ids.includes(x)); },
    ...extra,
  };
  return b;
}
const options = (log = []) => ({ onError: (...a) => log.push(['error', ...a]), onDone: (...a) => log.push(['done', ...a]), log });

test('first read: the first root folder, its files, and what the backend can do', async () => {
  const b = backend();
  const f = useFileBackend(b, options());
  assert.equal(f.loading, true);
  await settle();
  assert.equal(f.folder, 'a');
  assert.deepEqual(f.files.map(x => x.id), ['1.gcode']);
  assert.equal(f.loading, false);
  assert.deepEqual({ ...f.props, folders: undefined, files: undefined, act: undefined }, { folders: undefined, files: undefined, act: undefined,
    folder: 'a', selected: [], loading: false, busy: false, error: null, movable: false, creatable: false, renamable: false,
    foldersMovable: false, foldersRemovable: false });
});

test('a storage without folders lists folder ""; a given folder is asked for alongside the tree', async () => {
  const flat = backend();
  delete flat.folders;
  flat.store[''] = ['x'];
  const f = useFileBackend(flat, options());
  await settle();
  assert.deepEqual([f.folder, f.files.map(x => x.id)], ['', ['x']]);
  const b = backend();
  const g = useFileBackend(b, { ...options(), folder: 'c' });
  await settle();
  assert.deepEqual(b.calls, [['list', 'c'], ['folders']]);
  assert.equal(g.folder, 'c');
});

test('the open folder gone: its early answer is dropped and the first root read', async () => {
  const b = backend();
  const f = useFileBackend(b, { ...options(), folder: 'gone' });
  await settle();
  assert.equal(f.folder, 'a');
  assert.equal(f.error, null);
  assert.deepEqual(f.files.map(x => x.id), ['1.gcode']);
});

test('an empty tree, a failing read, and the page\'s own error sentence', async () => {
  const b = backend({ async folders() { return []; } });
  const f = useFileBackend(b, options());
  await settle();
  assert.equal(f.folder, '');
  assert.equal(f.error, 'no folder ');
  const g = useFileBackend(backend({ async folders() { throw 'down'; } }), { ...options(), message: e => 'Could not read: ' + e });
  await settle();
  assert.equal(g.error, 'Could not read: down');
  assert.deepEqual(g.files, []);
  const h = useFileBackend(backend({ async folders() { throw 'plain'; } }), options());
  await settle();
  assert.equal(h.error, 'plain');
});

test('only the newest read writes: a slow answer for a folder left behind is dropped', async () => {
  let release;
  const b = backend();
  const list = b.list;
  b.list = async folder => { if (folder === 'c') await new Promise(r => { release = r; }); return list(folder); };
  const f = useFileBackend(b, options());
  await settle();
  f.on['update:folder']('c');
  await settle();
  f.on['update:folder']('a/b');
  await settle();
  release();
  await settle();
  assert.equal(f.folder, 'a/b');
  assert.deepEqual(f.files.map(x => x.id), ['2.gcode']);
  b.list = async folder => { if (folder === 'c') { await new Promise(r => { release = r; }); throw new Error('late'); } return list(folder); };
  f.on['update:folder']('c');
  await settle();
  f.on['update:folder']('a');
  await settle();
  release();
  await settle();
  assert.equal(f.error, null);
  b.folders = async () => { await new Promise(r => { release = r; }); return FOLDERS; };
  f.on.refresh();
  await settle();
  f.on['update:folder']('c');
  await settle();
  release();
  await settle();
  assert.equal(f.folder, 'c');
});

// Review round 6: the files of the folder left behind are not offered while the new one is read, so "select all" and
// Delete cannot pick them and send them with the new folder.
test('opening another folder empties the list until its files arrive', async () => {
  let release;
  const b = backend();
  const list = b.list;
  b.list = async folder => { if (folder === 'a/b') await new Promise(r => { release = r; }); return list(folder); };
  const f = useFileBackend(b, options());
  await settle();
  assert.deepEqual(f.files.map(x => x.id), ['1.gcode']);
  f.on['update:selected'](['1.gcode']);
  f.on['update:folder']('a/b');
  assert.deepEqual([f.loading, f.files, f.props.files, f.selected], [true, [], [], []]);
  // An id from the folder left behind, sent anyway (a page's own button): nothing is given to the storage.
  f.on.delete(['1.gcode']);
  release();
  await settle();
  assert.deepEqual(f.files.map(x => x.id), ['2.gcode']);
  f.on.delete(['1.gcode']);
  await settle();
  assert.equal(b.calls.filter(c => c[0] === 'remove').length, 0);
  assert.deepEqual(b.store.a, ['1.gcode']);
});

test('a folder opened by a change (new folder, rename followed) shows none of the old files meanwhile', async () => {
  let release;
  const b = backend({
    async createFolder(parent, name) { const id = parent ? parent + '/' + name : name; b.store[id] = ['1.gcode']; return id; },
    async rename(id, name) { const now = name; b.store[now] = b.store[id]; delete b.store[id]; return now; },
  });
  const list = b.list;
  const f = useFileBackend(b, options());
  await settle();
  b.list = async folder => { await new Promise(r => { release = r; }); return list(folder); };
  const made = f.props.act({ kind: 'create', parent: 'a', name: 'n' });
  await settle();
  assert.deepEqual([f.folder, f.files, f.loading], ['a/n', [], true]);
  f.on.delete(['1.gcode']);
  release(); await made; await settle();
  assert.deepEqual(f.files.map(x => x.id), ['1.gcode']);
  assert.equal(b.calls.filter(c => c[0] === 'remove').length, 0);
  b.list = list;
  f.on['update:folder']('a');
  await settle();
  b.list = async folder => { await new Promise(r => { release = r; }); return list(folder); };
  const renamed = f.props.act({ kind: 'rename', id: 'a', name: 'z', folder: true });
  await settle();
  assert.deepEqual([f.folder, f.files, f.loading], ['z', [], true]);
  release(); await renamed; await settle();
  assert.equal(f.loading, false);
});

test('delete and move: done or error, then the list is read again; one change at a time', async () => {
  const log = [];
  const b = backend({ async move(ids, to, from) { b.calls.push(['move', ids, to, from]); throw new Error('half moved'); } });
  const f = useFileBackend(b, options(log));
  await settle();
  f.on['update:selected'](['1.gcode']);
  assert.deepEqual(f.selected, ['1.gcode']);
  f.on.delete(['1.gcode']);
  f.on.delete(['1.gcode']);   // busy: ignored
  await settle();
  assert.equal(b.calls.filter(c => c[0] === 'remove').length, 1);
  assert.deepEqual(log, [['done', 'delete', ['1.gcode'], undefined]]);
  assert.deepEqual(f.files, []);
  assert.equal(f.busy, false);
  b.store.a.push('x');
  await f.reload();
  f.on.move({ ids: ['x'], to: 'c' });
  await settle();
  assert.equal(log[1][0], 'error');
  assert.deepEqual(log[1].slice(1, 2), ['move']);
  assert.equal(f.props.movable, true);
  f.on.retry();
  await settle();
  assert.equal(f.loading, false);
});

test('folders: rename and move follow the open folder, delete goes up to its parent', async () => {
  const log = [];
  const b = backend({
    async createFolder(parent, name) { const id = parent ? parent + '/' + name : name; b.store[id] = []; return id; },
    async rename(id, name, folder) { if (name === 'bad') throw new Error('name taken'); if (!folder) return name; const to = id.replace(/[^/]+$/, name); b.store[to] = b.store[id]; delete b.store[id]; return to; },
    async moveFolder(id, to) { const now = to + '/' + id.split('/').pop(); b.store[now] = b.store[id]; delete b.store[id]; return now; },
    async removeFolder(id) { delete b.store[id]; },
  });
  const f = useFileBackend(b, { ...options(log), folder: 'a/b' });
  await settle();
  await f.props.act({ kind: 'create', parent: 'a', name: 'n' });
  assert.equal(f.folder, 'a/n');
  await f.props.act({ kind: 'rename', id: 'a/n', name: 'm', folder: true });
  assert.equal(f.folder, 'a/m');
  await f.props.act({ kind: 'rename', id: '2.gcode', name: '3.gcode', folder: false });
  assert.deepEqual(f.selected, ['3.gcode']);
  await assert.rejects(f.props.act({ kind: 'rename', id: 'x', name: 'bad', folder: false }), /name taken/);
  assert.equal(f.busy, false);
  f.on['update:folder']('a/b');
  f.on['move-folder']({ id: 'a/b', to: 'c' });
  await settle();
  assert.equal(f.folder, 'c/b');
  f.on['delete-folder']('c/b');
  await settle();
  assert.equal(f.folder, 'c');
  f.on['delete-folder']('a');   // not the open one: stays
  await settle();
  assert.equal(f.folder, 'c');
  assert.deepEqual(log.map(x => x.slice(0, 2)), [['done', 'create'], ['done', 'rename'], ['done', 'rename'], ['done', 'move-folder'], ['done', 'delete-folder'], ['done', 'delete-folder']]);
  assert.deepEqual([f.props.creatable, f.props.renamable, f.props.foldersMovable, f.props.foldersRemovable], [true, true, true, true]);
});

test('a typed change while busy is refused; a folder made without an id stays put', async () => {
  let release;
  const b = backend({ async createFolder() { await new Promise(r => { release = r; }); } });
  const f = useFileBackend(b, { onError() {} });
  await settle();
  const first = f.props.act({ kind: 'create', parent: '', name: 'x' });
  await assert.rejects(f.props.act({ kind: 'create', parent: '', name: 'y' }), /busy/);
  release();
  await first;
  assert.equal(f.folder, 'a');
});
