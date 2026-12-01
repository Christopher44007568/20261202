import { generateSeed } from '../src/lib/seed';
import { reanchorItems, orphanItemsOfDoc } from '../src/lib/anchors';

let failures = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  } else {
    console.log('ok:', msg);
  }
}

const { docs, items } = generateSeed();
assert(docs.length === 24, `生成 24 篇文档（实际 ${docs.length}）`);
assert(items.length === 1200, `生成 1200 个审校项（实际 ${items.length}）`);

const anchored = items.filter((i) => {
  const doc = docs.find((d) => d.id === i.anchor.docId)!;
  return doc.content.slice(i.anchor.start, i.anchor.end) === i.anchor.quote;
});
assert(anchored.length === items.length, `全部锚点定位正确（${anchored.length}/${items.length}）`);

const doc = docs[0];
const edited = { ...doc, content: '新增的前言段落。\n\n' + doc.content, version: 2 };
const r1 = reanchorItems(items, edited);
const docItems = items.filter((i) => i.anchor.docId === doc.id);
assert(r1.driftedCount === docItems.length, `插入文本后 ${docItems.length} 项全部漂移（实际 ${r1.driftedCount}）`);
assert(r1.orphanedCount === 0, '无新增孤立项');

const victim = docItems[0];
const withoutQuote = { ...doc, content: doc.content.split(victim.anchor.quote).join('已改写。'), version: 3 };
const r2 = reanchorItems(items, withoutQuote);
assert(r2.orphanedCount >= 1, `引文被改写后出现孤立项（${r2.orphanedCount}）`);
const orphanedItem = r2.items.find((i) => i.id === victim.id)!;
assert(orphanedItem.orphaned && orphanedItem.orphanReason?.includes('锚点丢失')!, '孤立原因记录正确');

const withDecision = items.map((i) =>
  i.id === victim.id ? { ...i, decision: { status: 'approved' as const, tabId: 't', at: 1, version: 1 } } : i,
);
const r3 = reanchorItems(withDecision, withoutQuote);
const kept = r3.items.find((i) => i.id === victim.id)!;
assert(kept.decision?.status === 'approved' && kept.orphaned, '孤立项保留已处理决定');

const orphaned = orphanItemsOfDoc(items, doc.id);
const affected = orphaned.filter((i) => i.anchor.docId === doc.id);
assert(affected.every((i) => i.orphaned && i.orphanReason === '源文档已删除'), '删除文档后相关项全部孤立');

console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
