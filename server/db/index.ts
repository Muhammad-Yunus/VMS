import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { drizzle as drizzleSqlite, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnvConfig } from '../config.ts';
import { logger } from '../services/logger.ts';
import * as sqliteSchema from './schema.sqlite.ts';
import * as pgSchema from './schema.pg.ts';

export type DbDialect = 'sqlite' | 'postgres';

interface DbHandle {
  dialect: DbDialect;
  sqliteRaw?: Database.Database;
  pgPool?: Pool;
  sqliteDb?: BetterSQLite3Database<typeof sqliteSchema>;
  pgDb?: NodePgDatabase<typeof pgSchema>;
}

let handle: DbHandle | null = null;

export function getDbHandle(): DbHandle {
  if (handle) return handle;
  const cfg = getEnvConfig();

  if (cfg.dbDialect === 'postgres') {
    if (!cfg.databaseUrl) {
      const err = new Error('DB_DIALECT=postgres requires DATABASE_URL environment variable');
      logger.error('DB', 'PostgreSQL configuration missing DATABASE_URL', err);
      throw err;
    }
    const pool = new Pool({ connectionString: cfg.databaseUrl });
    pool.on('error', (err) => {
      logger.error('DB', 'PostgreSQL idle pool error', err);
    });
    const pgDb = drizzlePg(pool, { schema: pgSchema });
    handle = { dialect: 'postgres', pgPool: pool, pgDb };
    logger.info('DB', 'Initialized Drizzle PostgreSQL driver');
    return handle;
  }

  const dbDir = path.dirname(cfg.sqlitePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  const sqliteRaw = new Database(cfg.sqlitePath);
  sqliteRaw.pragma('journal_mode = WAL');
  sqliteRaw.pragma('foreign_keys = ON');
  const sqliteDb = drizzleSqlite(sqliteRaw, { schema: sqliteSchema });
  handle = { dialect: 'sqlite', sqliteRaw, sqliteDb };
  logger.info('DB', 'Initialized Drizzle SQLite driver', { path: cfg.sqlitePath });
  return handle;
}

export async function ensureSchema(): Promise<void> {
  const h = getDbHandle();
  const start = Date.now();
  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS visitors (
      id TEXT PRIMARY KEY,
      nik_hash TEXT NOT NULL UNIQUE,
      nik_masked TEXT NOT NULL,
      nik_encrypted TEXT NOT NULL,
      full_name TEXT NOT NULL,
      birth_place_date TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      company TEXT NOT NULL,
      phone TEXT NOT NULL,
      photo_key TEXT NOT NULL,
      ktp_image_key TEXT NOT NULL,
      face_enrolled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS rfid_cards (
      uid TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      status TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS access_zones (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      floor_level INTEGER NOT NULL,
      floor_label TEXT NOT NULL,
      device_type TEXT NOT NULL,
      status TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '10.20.1.10',
      last_heartbeat TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS visits (
      id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL REFERENCES visitors(id),
      rfid_uid TEXT NOT NULL REFERENCES rfid_cards(uid),
      host_name TEXT NOT NULL,
      purpose TEXT NOT NULL,
      valid_from TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      checked_in_at TEXT,
      checked_out_at TEXT,
      status TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS visit_access_zones (
      id TEXT PRIMARY KEY,
      visit_id TEXT NOT NULL REFERENCES visits(id),
      zone_id TEXT NOT NULL REFERENCES access_zones(id)
    )`,
    `CREATE TABLE IF NOT EXISTS access_logs (
      id TEXT PRIMARY KEY,
      visit_id TEXT NOT NULL REFERENCES visits(id),
      zone_id TEXT NOT NULL REFERENCES access_zones(id),
      method TEXT NOT NULL,
      result TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      duration_min INTEGER NOT NULL DEFAULT 30,
      note TEXT NOT NULL DEFAULT ''
    )`,
    `CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      visit_id TEXT NOT NULL REFERENCES visits(id),
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
  ];

  try {
    if (h.dialect === 'postgres' && h.pgPool) {
      for (const stmt of ddlStatements) {
        const pgStmt = stmt
          .replace(/INTEGER NOT NULL DEFAULT 1/g, 'BOOLEAN NOT NULL DEFAULT TRUE')
          .replace(/INTEGER NOT NULL DEFAULT 0/g, 'BOOLEAN NOT NULL DEFAULT FALSE');
        await h.pgPool.query(pgStmt);
      }
    } else if (h.sqliteRaw) {
      for (const stmt of ddlStatements) {
        h.sqliteRaw.exec(stmt);
      }
    }
    logger.info('DB', 'Verified schema tables', {
      dialect: h.dialect,
      tableCount: ddlStatements.length,
      durationMs: Date.now() - start,
    });
  } catch (err) {
    logger.error('DB', 'Schema initialization failed', err, { dialect: h.dialect });
    throw err;
  }
}

export async function runDb<T>(
  sqliteFn: (db: BetterSQLite3Database<typeof sqliteSchema>, schema: typeof sqliteSchema) => Promise<T> | T,
  pgFn: (db: NodePgDatabase<typeof pgSchema>, schema: typeof pgSchema) => Promise<T>
): Promise<T> {
  const h = getDbHandle();
  if (h.dialect === 'postgres' && h.pgDb) {
    return pgFn(h.pgDb, pgSchema);
  }
  if (!h.sqliteDb) {
    throw new Error('Database not initialized');
  }
  return await sqliteFn(h.sqliteDb, sqliteSchema);
}
