import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR' | 'DEBUG';

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  msg: string;
  requestId?: string;
  meta?: Record<string, unknown>;
}

const LOG_DIR = path.resolve(process.cwd(), 'data');
const LOG_FILE = path.join(LOG_DIR, 'vms-server.log');
const SENSITIVE_KEYS = new Set(['password', 'secret', 'token', 'apikey', 's3secretkey', 'nikencrypted', 'nik']);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    const lower = k.toLowerCase();
    if (SENSITIVE_KEYS.has(lower)) {
      out[k] = '[REDACTED]';
    } else if (v instanceof Error) {
      out[k] = { name: v.name, message: v.message, stack: v.stack };
    } else {
      out[k] = v;
    }
  }
  return out;
}

function writeLog(entry: StructuredLogEntry): void {
  const line = JSON.stringify(entry);
  if (entry.level === 'ERROR') {
    console.error(line);
  } else if (entry.level === 'WARN') {
    console.warn(line);
  } else {
    console.log(line);
  }

  try {
    if (!fs.existsSync(LOG_DIR)) {
      fs.mkdirSync(LOG_DIR, { recursive: true });
    }
    fs.appendFile(LOG_FILE, `${line}\n`, () => {});
  } catch {
    // Non-fatal if disk log write fails
  }
}

export const logger = {
  info(scope: string, msg: string, meta?: Record<string, unknown>, requestId?: string) {
    writeLog({
      ts: new Date().toISOString(),
      level: 'INFO',
      scope,
      msg,
      requestId,
      meta: sanitizeMeta(meta),
    });
  },
  warn(scope: string, msg: string, meta?: Record<string, unknown>, requestId?: string) {
    writeLog({
      ts: new Date().toISOString(),
      level: 'WARN',
      scope,
      msg,
      requestId,
      meta: sanitizeMeta(meta),
    });
  },
  error(scope: string, msg: string, err?: unknown, meta?: Record<string, unknown>, requestId?: string) {
    const errMeta =
      err instanceof Error
        ? { errorName: err.name, errorMessage: err.message, stack: err.stack }
        : err !== undefined
          ? { error: String(err) }
          : {};
    writeLog({
      ts: new Date().toISOString(),
      level: 'ERROR',
      scope,
      msg,
      requestId,
      meta: sanitizeMeta({ ...meta, ...errMeta }),
    });
  },
};

export interface TracedRequest extends Request {
  requestId?: string;
}

export function requestTracingMiddleware(req: TracedRequest, res: Response, next: NextFunction): void {
  const reqId = (req.headers['x-request-id'] as string) || crypto.randomUUID().slice(0, 12);
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);

  if (!req.path.startsWith('/api')) {
    next();
    return;
  }

  const start = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const level: LogLevel = res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARN' : 'INFO';
    writeLog({
      ts: new Date().toISOString(),
      level,
      scope: 'HTTP',
      msg: `${req.method} ${req.originalUrl} -> ${res.statusCode}`,
      requestId: reqId,
      meta: {
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        durationMs,
        ip: req.ip,
      },
    });
  });

  next();
}
