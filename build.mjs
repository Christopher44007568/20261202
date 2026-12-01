/**
 * 零依赖构建脚本：
 * 1. 递归读取 src/ 下的 .ts / .js / .css；
 * 2. 使用 Node 内置 stripTypeScriptTypes 擦除类型（不做语法降级，目标为现代浏览器）；
 * 3. 将相对导入的 .ts 后缀改写为 .js；
 * 4. 连同 index.html、样式一起输出到 dist/，可直接用任意静态服务器离线打开。
 */
import { stripTypeScriptTypes } from 'node:module';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const srcDir = join(root, 'src');
const distDir = join(root, 'dist');

async function walk(dir) {
  const { readdir } = await import('node:fs/promises');
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else files.push(full);
  }
  return files;
}

function rewriteTsSpecifiers(code) {
  return code
    .replaceAll(/(from\s+['"])([^'"]+?)\.ts(['"])/g, '$1$2.js$3')
    .replaceAll(/(import\s+['"])([^'"]+?)\.ts(['"])/g, '$1$2.js$3');
}

async function build() {
  if (existsSync(distDir)) await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  const files = await walk(srcDir);
  let tsCount = 0;
  for (const file of files) {
    const rel = relative(srcDir, file);
    const target = join(distDir, rel.replace(/\.ts$/, '.js'));
    await mkdir(dirname(target), { recursive: true });

    if (file.endsWith('.ts')) {
      const source = await readFile(file, 'utf8');
      const stripped = stripTypeScriptTypes(source, { mode: 'transform' });
      await writeFile(target, rewriteTsSpecifiers(stripped));
      tsCount += 1;
    } else {
      await cp(file, target);
    }
  }

  await cp(join(root, 'index.html'), join(distDir, 'index.html'));
  console.log(`构建完成：擦除类型 ${tsCount} 个 TS 模块，输出目录 dist/`);
}

build().catch((error) => {
  console.error('构建失败：', error);
  process.exit(1);
});
