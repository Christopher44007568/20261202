/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 完全离线构建：不使用任何 CDN/外部服务。
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-csp-dev',
      transformIndexHtml(html, context) {
        // 开发模式需要内联模块与本地 ws 支持 HMR；生产构建保留 index.html 中的严格 CSP。
        if (!context.server) return html;
        return html.replace(
          /http-equiv="Content-Security-Policy"\s+content="[^"]*"/,
          'http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\' \'self\'; connect-src ws://127.0.0.1:*; font-src data:"',
        );
      },
    },
  ],
  server: { host: '127.0.0.1', port: 5173 },
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.test.ts']
  }
});
