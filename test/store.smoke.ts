import { store, getState } from '../src/store';

const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
};

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
  console.log('ok:', msg);
}

const id = store.createRecord('ZJ-2026-001');
let s = getState();
assert(s.records.length === 1, 'create record');
assert(s.operations.filter((o) => o.action === 'create').length === 1, 'create logged');

assert(
  store.saveDraft(id, '现场封装完好', [
    { id: 'c1', label: '封条完整', checked: true, note: '' },
  ]),
  'save draft',
);
assert(store.confirm(id), 'confirm locks record');

s = getState();
const v1 = s.records[0].versions[0];
assert(v1.status === 'confirmed' && v1.confirmedAt !== null, 'v1 confirmed with timestamp');

assert(!store.saveDraft(id, '篡改', []), 'locked version cannot be edited');

assert(!store.reopen(id, 1), 'cannot reuse version number');
assert(store.reopen(id, 2), 'reopen creates v2');

s = getState();
const rec = s.records[0];
const old = rec.versions.find((v) => v.versionNo === 1)!;
const cur = rec.versions.find((v) => v.versionNo === 2)!;
assert(old.status === 'superseded', 'old version marked superseded');
assert(old.confirmedAt !== null, 'old confirmation time preserved');
assert(old.reopenedAt !== null, 'old reopen time recorded');
assert(cur.status === 'draft' && rec.activeVersion === 2, 'v2 is active draft');
assert(cur.observation === '现场封装完好', 'v2 inherits observation');
assert(
  s.operations.some((o) => o.action === 'reopen' && o.versionNo === 1),
  'reopen logged with version ref',
);

store.deleteRecord(id);
s = getState();
assert(s.records.length === 0, 'record deleted');
assert(
  s.operations.some((o) => o.action === 'delete' && o.evidenceNo === 'ZJ-2026-001'),
  'delete logged after removal',
);

console.log('ALL PASSED');
