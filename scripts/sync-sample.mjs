import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(root, 'src'), { recursive: true });
const json = readFileSync(join(root, 'data', 'sample.json'), 'utf8');
JSON.parse(json);
const header =
  '// 由 data/sample.json 生成的本地样例模块，避免浏览器 file:// 下 fetch 限制。\n' +
  '// 修改样例后运行：node scripts/sync-sample.mjs\n\n';
writeFileSync(join(root, 'src', 'sample-data.js'), `${header}export const SAMPLE_DATA = ${json.trim()};\n\nexport default SAMPLE_DATA;\n`);
console.log('synced src/sample-data.js');
