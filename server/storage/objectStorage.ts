import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { getEnvConfig } from '../config.ts';
import { logger } from '../services/logger.ts';

const LOCAL_BUCKET_DIR = path.resolve(process.cwd(), 'data', 'rustfs-bucket');
const SAFE_KEY_REGEX = /^[a-zA-Z0-9._-]+$/;

let s3Client: S3Client | null = null;
let s3Available = false;
let storageInitialized = false;

export function sanitizeObjectKey(rawKey: string): string {
  const base = path.basename(rawKey).trim();
  if (!base || !SAFE_KEY_REGEX.test(base)) {
    throw new Error('Invalid object storage key');
  }
  return base;
}

function getLocalBucketPath(key: string): string {
  const safeKey = sanitizeObjectKey(key);
  const resolved = path.resolve(LOCAL_BUCKET_DIR, safeKey);
  if (!resolved.startsWith(LOCAL_BUCKET_DIR + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  return resolved;
}

export async function initObjectStorage(): Promise<{ mode: 'rustfs' | 'local-s3-bucket'; bucket: string }> {
  const cfg = getEnvConfig();
  if (!fs.existsSync(LOCAL_BUCKET_DIR)) {
    fs.mkdirSync(LOCAL_BUCKET_DIR, { recursive: true });
  }

  if (storageInitialized) {
    return { mode: s3Available ? 'rustfs' : 'local-s3-bucket', bucket: cfg.s3Bucket };
  }
  storageInitialized = true;

  if (cfg.s3Endpoint && cfg.s3AccessKey && cfg.s3SecretKey) {
    try {
      const client = new S3Client({
        endpoint: cfg.s3Endpoint,
        region: cfg.s3Region,
        credentials: {
          accessKeyId: cfg.s3AccessKey,
          secretAccessKey: cfg.s3SecretKey,
        },
        forcePathStyle: true,
        requestHandler: {
          requestTimeout: 2000,
        } as never,
      });

      try {
        await client.send(new HeadBucketCommand({ Bucket: cfg.s3Bucket }));
      } catch {
        logger.info('STORAGE', 'Creating RustFS S3 bucket', { bucket: cfg.s3Bucket, endpoint: cfg.s3Endpoint });
        await client.send(new CreateBucketCommand({ Bucket: cfg.s3Bucket }));
      }
      s3Client = client;
      s3Available = true;
      logger.info('STORAGE', 'Connected to RustFS S3 object storage', {
        endpoint: cfg.s3Endpoint,
        bucket: cfg.s3Bucket,
      });
      return { mode: 'rustfs', bucket: cfg.s3Bucket };
    } catch (err) {
      s3Client = null;
      s3Available = false;
      logger.warn('STORAGE', 'RustFS S3 endpoint unreachable; using local S3 bucket store', {
        endpoint: cfg.s3Endpoint,
        bucket: cfg.s3Bucket,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  } else {
    logger.info('STORAGE', 'S3_ENDPOINT not configured; using local S3 bucket store', {
      bucketDir: LOCAL_BUCKET_DIR,
      bucket: cfg.s3Bucket,
    });
  }

  return { mode: 'local-s3-bucket', bucket: cfg.s3Bucket };
}

export function getStorageStatus() {
  const cfg = getEnvConfig();
  return {
    mode: s3Available ? ('rustfs' as const) : ('local-s3-bucket' as const),
    endpoint: s3Available ? cfg.s3Endpoint : 'local-bucket',
    bucket: cfg.s3Bucket,
  };
}

export async function putObjectBuffer(
  prefix: string,
  buffer: Buffer,
  contentType = 'image/jpeg',
  explicitKey?: string,
  requestId?: string
): Promise<string> {
  await initObjectStorage();
  const start = Date.now();
  const ext = contentType.includes('png') ? 'png' : 'jpg';
  const key = explicitKey
    ? sanitizeObjectKey(explicitKey)
    : `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const cfg = getEnvConfig();

  if (s3Available && s3Client) {
    try {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: cfg.s3Bucket,
          Key: key,
          Body: buffer,
          ContentType: contentType,
        })
      );
      logger.info('STORAGE', 'Stored object in RustFS', {
        key,
        bytes: buffer.length,
        contentType,
        durationMs: Date.now() - start,
      }, requestId);
      return key;
    } catch (err) {
      logger.error('STORAGE', 'RustFS PutObject failed', err, { key, bucket: cfg.s3Bucket }, requestId);
      throw err;
    }
  }

  const dest = getLocalBucketPath(key);
  await fs.promises.writeFile(dest, buffer);
  logger.info('STORAGE', 'Stored object in local bucket', {
    key,
    bytes: buffer.length,
    contentType,
    durationMs: Date.now() - start,
  }, requestId);
  return key;
}

export async function getObjectBuffer(
  key: string,
  requestId?: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  await initObjectStorage();
  const safeKey = sanitizeObjectKey(key);
  const cfg = getEnvConfig();
  const contentType = safeKey.endsWith('.png') ? 'image/png' : 'image/jpeg';

  if (s3Available && s3Client) {
    try {
      const res = await s3Client.send(
        new GetObjectCommand({
          Bucket: cfg.s3Bucket,
          Key: safeKey,
        })
      );
      if (res.Body) {
        const chunks: Uint8Array[] = [];
        for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
        return {
          buffer: Buffer.concat(chunks),
          contentType: res.ContentType || contentType,
        };
      }
    } catch (err) {
      logger.warn('STORAGE', 'RustFS GetObject miss or error', {
        key: safeKey,
        reason: err instanceof Error ? err.message : String(err),
      }, requestId);
    }
  }

  const filePath = getLocalBucketPath(safeKey);
  if (!fs.existsSync(filePath)) return null;
  const buffer = await fs.promises.readFile(filePath);
  return { buffer, contentType };
}

export async function objectExists(key: string): Promise<boolean> {
  await initObjectStorage();
  const safeKey = sanitizeObjectKey(key);
  const cfg = getEnvConfig();

  if (s3Available && s3Client) {
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: cfg.s3Bucket, Key: safeKey }));
      return true;
    } catch {
      return false;
    }
  }

  return fs.existsSync(getLocalBucketPath(safeKey));
}

export async function generateSeedPortraitPng(
  key: string,
  fullName: string,
  variant: 'male' | 'female',
  bgTint: string,
  suitColor: string
): Promise<string> {
  if (await objectExists(key)) return key;

  const initials = fullName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();

  const hairSvg =
    variant === 'female'
      ? `<path d="M108 118 C108 62, 192 62, 192 118 L196 186 C182 178, 174 166, 174 148 L126 148 C126 166, 118 178, 104 186 Z" fill="#1F2430"/>
         <path d="M112 108 C120 74, 180 74, 188 108 C176 92, 134 90, 112 108 Z" fill="#2A3040"/>`
      : `<path d="M115 106 C115 66, 185 66, 185 106 C175 88, 125 88, 115 106 Z" fill="#1E222D"/>
         <path d="M118 96 C132 74, 170 76, 184 96 C172 86, 134 86, 118 96 Z" fill="#2B3140"/>`;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="300" height="320" viewBox="0 0 300 320">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgTint}" />
          <stop offset="100%" stop-color="#E3E6F2" />
        </linearGradient>
        <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F2C8AA" />
          <stop offset="100%" stop-color="#E2B08E" />
        </linearGradient>
      </defs>
      <rect width="300" height="320" fill="url(#bg)"/>
      <circle cx="240" cy="60" r="70" fill="#FFFFFF" opacity="0.3"/>
      <rect x="65" y="218" width="170" height="110" rx="52" fill="${suitColor}"/>
      <path d="M126 218 L150 264 L174 218 Z" fill="#F8FAFC"/>
      <path d="M145 232 L150 278 L155 232 Z" fill="#5A4FCF" opacity="0.85"/>
      <rect x="135" y="176" width="30" height="48" rx="12" fill="#DFAD8C"/>
      ${hairSvg}
      <ellipse cx="150" cy="136" rx="37" ry="46" fill="url(#skin)"/>
      <circle cx="136" cy="132" r="3.4" fill="#1F2430"/>
      <circle cx="164" cy="132" r="3.4" fill="#1F2430"/>
      <path d="M129 124 Q136 121 143 124" stroke="#2B2E3B" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M157 124 Q164 121 171 124" stroke="#2B2E3B" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path d="M148 134 L147 146 L153 147" stroke="#C99676" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M139 158 Q150 165 161 158" stroke="#9D5E52" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <text x="16" y="302" font-family="sans-serif" font-size="11" font-weight="600" fill="#64748B" opacity="0.7">${initials} · VMS ID</text>
    </svg>
  `;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return putObjectBuffer('portrait', png, 'image/png', key);
}

export async function generateSeedKtpPng(
  key: string,
  data: {
    nik: string;
    fullName: string;
    birthPlaceDate: string;
    address: string;
    province?: string;
    city?: string;
  }
): Promise<string> {
  if (await objectExists(key)) return key;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="ktpBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#D4ECFB" />
          <stop offset="55%" stop-color="#BCE0F7" />
          <stop offset="100%" stop-color="#D8EEFA" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" rx="22" fill="url(#ktpBg)" stroke="#93C5FD" stroke-width="2"/>
      <circle cx="520" cy="310" r="140" fill="#93C5FD" opacity="0.22"/>
      <circle cx="130" cy="110" r="110" fill="#FFFFFF" opacity="0.25"/>
      <text x="320" y="38" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#0F172A">${esc(data.province || 'PROVINSI DKI JAKARTA')}</text>
      <text x="320" y="60" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="#0F172A">${esc(data.city || 'KOTA JAKARTA SELATAN')}</text>

      <text x="28" y="100" font-family="monospace" font-size="15" font-weight="700" fill="#0F172A">NIK</text>
      <text x="150" y="100" font-family="monospace" font-size="20" font-weight="700" fill="#0F172A">: ${esc(data.nik)}</text>

      <g font-family="sans-serif" font-size="12.5" font-weight="600" fill="#1E293B">
        <text x="28" y="136">Nama</text>
        <text x="150" y="136">: ${esc(data.fullName.toUpperCase())}</text>
        <text x="28" y="160">Tempat/Tgl Lahir</text>
        <text x="150" y="160">: ${esc(data.birthPlaceDate.toUpperCase())}</text>
        <text x="28" y="184">Jenis Kelamin</text>
        <text x="150" y="184">: WNI</text>
        <text x="28" y="208">Alamat</text>
        <text x="150" y="208">: ${esc(data.address.toUpperCase().slice(0, 34))}</text>
        <text x="48" y="232">RT/RW</text>
        <text x="150" y="232">: 004/008</text>
        <text x="48" y="256">Kel/Desa</text>
        <text x="150" y="256">: KUNINGAN BARAT</text>
        <text x="48" y="280">Kecamatan</text>
        <text x="150" y="280">: MAMPANG PRAPATAN</text>
        <text x="28" y="304">Kewarganegaraan</text>
        <text x="150" y="304">: WNI</text>
        <text x="28" y="328">Berlaku Hingga</text>
        <text x="150" y="328">: SEUMUR HIDUP</text>
      </g>

      <rect x="468" y="114" width="136" height="172" rx="10" fill="#DC2626"/>
      <circle cx="536" cy="174" r="28" fill="#F1C5A6"/>
      <path d="M494 286 C494 232, 578 232, 578 286 Z" fill="#1E293B"/>
      <text x="536" y="312" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="600" fill="#0F172A">JAKARTA</text>
      <text x="536" y="328" text-anchor="middle" font-family="monospace" font-size="10.5" fill="#334155">18-12-2026</text>
    </svg>
  `;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return putObjectBuffer('ktp', png, 'image/png', key);
}
