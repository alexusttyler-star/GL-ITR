import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { repository } from './server/db/repository';
import { attachLiveChatWebSocketServer } from './server/realtime/liveChatServer';
import { apiRouter } from './server/routes/api';
import { startRssMonitorScheduler } from './server/sources/rssMonitor';
import { warmAllBooksTranslations } from './server/translation/bookTranslator';

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } else if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;

  // Never collide with the container reverse proxy if shell PORT defaults to NGINX_PORT (e.g. 8080)
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return defaultAppPort;
}

function resolveServerHost(): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg.startsWith('--host=')) {
      const host = arg.slice('--host='.length).trim();
      if (host) return host;
    } else if (arg === '--host' && args[i + 1]) {
      const host = args[i + 1].trim();
      if (host) return host;
    }
  }
  return process.env.HOST?.trim() || '0.0.0.0';
}

const PORT = resolveServerPort();
const HOST = resolveServerHost();

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '5mb' }));

  app.use('/api', apiRouter);
  attachLiveChatWebSocketServer(httpServer);

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(PORT, HOST, () => {
      httpServer.removeListener('error', reject);
      resolve();
    });
  });

  console.log(`Global Library: International Translation Reader (GL:ITR) listening on http://localhost:${PORT}`);
  startRssMonitorScheduler(repository);

  // Defer background warmup slightly so initial server startup & first page serve remain instantaneous
  const warmupTimer = setTimeout(() => {
    void warmAllBooksTranslations().catch((err) => {
      console.error('Background pre-translation failed:', err);
    });
  }, 1500);
  if (typeof warmupTimer.unref === 'function') {
    warmupTimer.unref();
  }
}

startServer().catch((err) => {
  console.error('Failed to start GL:ITR server:', err);
  process.exit(1);
});
