/**
 * 本机 Hono 服务入口（双部署架构之「本机」侧）。
 *
 * 与 Netlify Function 共享同一份业务核心 src/domain/ocr，本文件只负责：
 *  - 起一个本机 HTTP 服务（@hono/node-server）
 *  - 托管 vite 构建产物 dist 静态资源 + SPA 回退
 *  - 暴露 /api/analyze（POST），从本机 .env.local 取密钥
 *
 * 不依赖 Netlify 平台，便于本地联调与内网部署。
 */
import 'dotenv/config'; // 读默认 .env
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' }); // 优先读本机 .env.local

import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from 'hono/serve-static';
import { analyzeImageBackend } from '../../src/domain/ocr';

type AnalyzeHint = 'medication' | 'metric' | 'record';

const app = new Hono();

// 业务接口（必须在静态托管之前注册，避免被 SPA 兜底截胡）
app.post('/api/analyze', async (c) => {
  let payload: { image?: string; hint?: AnalyzeHint };
  try {
    payload = (await c.req.json()) as { image?: string; hint?: AnalyzeHint };
  } catch {
    return c.json({ error: '请求体不是合法 JSON' }, 400);
  }
  const image = payload.image;
  if (typeof image !== 'string' || !image) {
    return c.json({ error: '缺少 image（dataURL）' }, 400);
  }
  try {
    const result = await analyzeImageBackend(
      image,
      {
        secretId: process.env.TENCENT_SECRET_ID,
        secretKey: process.env.TENCENT_SECRET_KEY,
        useMock: process.env.USE_MOCK === '1',
      },
      payload.hint,
    );
    return c.json(result);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? `OCR 识别失败：${err.message}` : 'OCR 识别失败' },
      502,
    );
  }
});

// 静态资源：带扩展名的文件（js/css/ico 等）原样返回
app.use('/assets/*', serveStatic({ root: './dist' }));

// SPA 兜底：目录型（/）或无扩展名路径（前端路由）回退到 index.html
app.use(
  '/*',
  serveStatic({
    root: './dist',
    rewriteRequestPath: (path) =>
      path.endsWith('/') || !path.includes('.') ? '/index.html' : path,
  }),
);

const port = Number(process.env.PORT) || 8787;
serve(app, { port });
console.log(`本地服务已启动: http://localhost:${port}`);
