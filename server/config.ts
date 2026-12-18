import crypto from 'node:crypto';
import path from 'node:path';

const ephemeralKey = crypto.randomBytes(32);

export function getEnvConfig() {
  const dbDialect = (process.env.DB_DIALECT || 'sqlite').toLowerCase() === 'postgres' ? 'postgres' : 'sqlite';
  const sqlitePath = path.resolve(process.cwd(), process.env.SQLITE_PATH || './data/vms.db');
  const databaseUrl = process.env.DATABASE_URL || '';

  const s3Endpoint = process.env.S3_ENDPOINT || '';
  const s3Region = process.env.S3_REGION || 'us-east-1';
  const s3AccessKey = process.env.S3_ACCESS_KEY || '';
  const s3SecretKey = process.env.S3_SECRET_KEY || '';
  const s3Bucket = process.env.S3_BUCKET || 'vms-assets';

  const rawEncKey = process.env.NIK_ENCRYPTION_KEY;
  const encryptionKey = rawEncKey && rawEncKey.length >= 16
    ? crypto.createHash('sha256').update(rawEncKey).digest()
    : ephemeralKey;

  return {
    port: Number(process.env.PORT || 3000),
    dbDialect,
    sqlitePath,
    databaseUrl,
    s3Endpoint,
    s3Region,
    s3AccessKey,
    s3SecretKey,
    s3Bucket,
    encryptionKey,
  } as const;
}
