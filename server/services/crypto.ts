import crypto from 'node:crypto';
import { getEnvConfig } from '../config.ts';

export function normalizeNik(nik: string): string {
  return nik.replace(/\D/g, '').slice(0, 16);
}

export function hashNik(nik: string): string {
  const clean = normalizeNik(nik);
  return crypto.createHash('sha256').update(clean).digest('hex');
}

export function maskNik(nik: string): string {
  const clean = normalizeNik(nik);
  if (clean.length < 10) return clean.replace(/./g, '*');
  return `${clean.slice(0, 6)}${'*'.repeat(Math.max(4, clean.length - 10))}${clean.slice(-4)}`;
}

export function encryptNik(nik: string): string {
  const { encryptionKey } = getEnvConfig();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(normalizeNik(nik), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}
