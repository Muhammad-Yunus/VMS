import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getEnvConfig } from './server/config.ts';
import { ensureSchema } from './server/db/index.ts';
import { seedDatabaseIfEmpty } from './server/db/seed.ts';
import { createApiRouter } from './server/routes/api.ts';
import { logger, requestTracingMiddleware, type TracedRequest } from './server/services/logger.ts';
import { attachRealtimeServer } from './server/services/realtime.ts';
import { startOverstayScheduler } from './server/services/scheduler.ts';
import { initObjectStorage } from './server/storage/objectStorage.ts';

process.on('unhandledRejection', (reason) => {
  logger.error('PROCESS', 'Unhandled promise rejection', reason);
});

process.on('uncaughtException', (err) => {
  logger.error('PROCESS', 'Uncaught exception', err);
});

async function bootstrap() {
  const cfg = getEnvConfig();
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestTracingMiddleware);
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  await ensureSchema();
  const storageInfo = await initObjectStorage();
  await seedDatabaseIfEmpty();

  app.use('/api', createApiRouter());

  // Global Express Error Handler with requestId correlation
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const requestId = (req as TracedRequest).requestId;
    logger.error('HTTP', 'Unhandled Express route error', err, { path: req.path, method: req.method }, requestId);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error',
        requestId,
      });
    }
  });

  const server = http.createServer(app);
  attachRealtimeServer(server);

  const isProd =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(cfg.port, '0.0.0.0', () => {
    logger.info('BOOT', 'VMS Gate server listening', {
      port: cfg.port,
      dbDialect: cfg.dbDialect,
      storageMode: storageInfo.mode,
      storageBucket: storageInfo.bucket,
      nodeEnv: process.env.NODE_ENV || 'development',
    });
    startOverstayScheduler(30_000);
  });
}

bootstrap().catch((err) => {
  logger.error('BOOT', 'Fatal error during VMS Gate startup', err);
  process.exit(1);
});
