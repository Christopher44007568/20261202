import type { Doc, ReviewItem } from './types';

const TOPICS = [
  '合同条款', '风险提示', '数据合规', '交付里程碑', '验收标准',
  '保密义务', '知识产权', '违约责任', '付款条件', '服务水平',
];
const SENTENCES = [
  '本条款自双方签字盖章之日起生效。',
  '任何一方不得单方面修改本条约定。',
  '涉及个人信息处理的活动应当符合相关法律法规。',
  '交付物应在里程碑日期前提交并通过验收。',
  '违约方应承担由此产生的全部直接损失。',
  '双方应对合作期间知悉的商业秘密严格保密。',
  '本协议项下的知识产权归属按附件约定执行。',
  '付款应在收到合规发票后三十日内完成。',
  '服务可用性应不低于百分之九十九点九。',
  '争议应首先通过友好协商方式解决。',
];

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

export function generateSeed(docCount = 24, itemCount = 1200): { docs: Doc[]; items: ReviewItem[] } {
  const rnd = rand(20261202);
  const docs: Doc[] = [];
  for (let d = 0; d < docCount; d++) {
    const topic = TOPICS[d % TOPICS.length];
    const paras: string[] = [];
    const paraCount = 8 + Math.floor(rnd() * 6);
    for (let p = 0; p < paraCount; p++) {
      const sents: string[] = [];
      const sentCount = 3 + Math.floor(rnd() * 3);
      for (let s = 0; s < sentCount; s++) {
        sents.push(SENTENCES[Math.floor(rnd() * SENTENCES.length)]);
      }
      paras.push(sents.join(''));
    }
    docs.push({
      id: `doc-${d + 1}`,
      title: `${topic}文档 ${d + 1}`,
      summary: `本文档涵盖${topic}相关的 ${paraCount} 个段落，供离线审校队列抽样核对。`,
      content: paras.join('\n\n'),
      version: 1,
      deleted: false,
    });
  }

  const items: ReviewItem[] = [];
  for (let i = 0; i < itemCount; i++) {
    const doc = docs[Math.floor(rnd() * docs.length)];
    const candidates = doc.content.split('。').filter((s) => s.trim().length > 0);
    const quote = candidates[Math.floor(rnd() * candidates.length)].trim() + '。';
    const at = doc.content.indexOf(quote);
    const start = at >= 0 ? at : 0;
    const refCount = rnd() < 0.35 ? 1 + Math.floor(rnd() * 2) : 0;
    const refs = [];
    for (let r = 0; r < refCount; r++) {
      const target = docs[Math.floor(rnd() * docs.length)];
      refs.push({
        targetDocId: target.id,
        targetItemId: null,
        note: `与《${target.title}》相关条款交叉引用`,
      });
    }
    items.push({
      id: `item-${i + 1}`,
      seq: i + 1,
      docId: doc.id,
      title: `审校项 #${i + 1}`,
      summary: `摘自《${doc.title}》的待审片段，需核对表述一致性。`,
      anchor: { docId: doc.id, quote, start, end: start + quote.length, drifted: false },
      refs,
      annotations: [],
      decision: null,
      orphaned: false,
      orphanReason: null,
    });
  }
  return { docs, items };
}
