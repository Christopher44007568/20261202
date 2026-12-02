// 零依赖静态文件服务器，用于本地运行 ES Module 页面。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = process.cwd();
const port = Number(process.env.PORT) || 5173;
const mime = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.json': 'application/json;charset=utf-8',
  '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, `http://localhost`).pathname);
  const relative = normalize(pathname === '/' ? 'index.html' : pathname.slice(1));
  const filePath = join(root, relative);
  if (!filePath.startsWith(root)) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const body = await readFile(filePath);
    response.writeHead(200, { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain;charset=utf-8' });
    response.end('Not Found');
  }
}).listen(port, () => {
  console.log(`证据溯源图编辑器运行于 http://localhost:${port}`);
});
