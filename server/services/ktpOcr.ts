import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';
import { maskNik } from './crypto.ts';
import { logger } from './logger.ts';

export interface KtpOcrResult {
  nik: string;
  fullName: string;
  birthPlaceDate: string;
  address: string;
  rtRw: string;
  kelDesa: string;
  kecamatan: string;
  confidence: number;
  rawText: string;
}

const TESSDATA_CACHE = path.resolve(process.cwd(), 'data', 'tessdata');

function cleanOcrLine(val: string): string {
  return val
    .replace(/^[\s:.\-|]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fixNumericLookalikes(str: string): string {
  return str
    .replace(/[OoQq]/g, '0')
    .replace(/[Il|!]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[Gg]/g, '6')
    .replace(/[Bb]/g, '8');
}

export function parseIndonesianKtpText(rawText: string): Omit<KtpOcrResult, 'confidence' | 'rawText'> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let nik = '';
  let fullName = '';
  let birthPlaceDate = '';
  let address = '';
  let rtRw = '';
  let kelDesa = '';
  let kecamatan = '';

  // 1. Extract 16-digit NIK (strip "NIK" label before fixing numeric lookalikes so "I" isn't turned into "1")
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/\bN[I1l]K\b/i.test(line)) {
      const afterLabel = cleanOcrLine(line.replace(/^.*?\bN[I1l]K\b/i, ''));
      let candidate = fixNumericLookalikes(afterLabel).replace(/\D/g, '');
      if (candidate.length < 16 && lines[i + 1]) {
        candidate += fixNumericLookalikes(lines[i + 1]).replace(/\D/g, '');
      }
      if (candidate.length >= 16) {
        nik = candidate.slice(0, 16);
        break;
      }
    }
  }
  if (!nik) {
    const allDigits = fixNumericLookalikes(rawText).match(/\d{14,18}/);
    if (allDigits) {
      nik = allDigits[0].slice(0, 16);
    }
  }

  // 2. Extract structured Indonesian e-KTP fields
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const upper = line.toUpperCase();

    if (!fullName && /\bNAMA\b/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?\bNAMA\b/i, ''));
      if (after.length >= 2) {
        fullName = after.replace(/[^A-Za-z\s.'-]/g, '').trim();
      } else if (lines[i + 1]) {
        fullName = cleanOcrLine(lines[i + 1]).replace(/[^A-Za-z\s.'-]/g, '').trim();
      }
    } else if (!birthPlaceDate && /(TEMPAT|TGL\s*LAHIR|LAHIR)/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?(TEMPAT\/?TGL\s*LAHIR|LAHIR)/i, ''));
      birthPlaceDate = after;
    } else if (!address && /\bALAMAT\b/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?\bALAMAT\b/i, ''));
      address = after;
    } else if (!rtRw && /\bRT\s*\/?\s*RW\b/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?\bRT\s*\/?\s*RW\b/i, ''));
      const fixed = fixNumericLookalikes(after).match(/\d{3}\s*\/?\s*\d{3}/);
      rtRw = fixed ? fixed[0].replace(/\s+/g, '') : after;
    } else if (!kelDesa && /(KEL\/?DESA|KELURAHAN|DESA)/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?(KEL\/?DESA|KELURAHAN|DESA)/i, ''));
      kelDesa = after;
    } else if (!kecamatan && /\bKECAMATAN\b/.test(upper)) {
      const after = cleanOcrLine(line.replace(/^.*?\bKECAMATAN\b/i, ''));
      kecamatan = after;
    }
  }

  return {
    nik,
    fullName,
    birthPlaceDate,
    address,
    rtRw,
    kelDesa,
    kecamatan,
  };
}

export async function runKtpOcr(imageBuffer: Buffer, requestId?: string): Promise<KtpOcrResult> {
  const totalStart = Date.now();
  if (!fs.existsSync(TESSDATA_CACHE)) {
    fs.mkdirSync(TESSDATA_CACHE, { recursive: true });
  }

  const prepStart = Date.now();
  const metadata = await sharp(imageBuffer).metadata();
  const preprocessed = await sharp(imageBuffer)
    .rotate()
    .resize({ width: 1280, withoutEnlargement: false })
    .grayscale()
    .normalize()
    .linear(1.25, -18)
    .sharpen({ sigma: 1.1 })
    .png()
    .toBuffer();

  logger.info(
    'OCR',
    'Preprocessed e-KTP image',
    {
      srcWidth: metadata.width,
      srcHeight: metadata.height,
      srcFormat: metadata.format,
      inputBytes: imageBuffer.length,
      preprocessedBytes: preprocessed.length,
      prepMs: Date.now() - prepStart,
    },
    requestId
  );

  let rawText = '';
  let confidence = 0;
  let langUsed = 'ind+eng';

  let worker;
  try {
    try {
      worker = await createWorker('ind+eng', 1, {
        cachePath: TESSDATA_CACHE,
        logger: () => {},
      });
    } catch (err) {
      langUsed = 'eng';
      logger.warn(
        'OCR',
        'Indonesian traineddata unavailable; falling back to eng',
        { reason: err instanceof Error ? err.message : String(err) },
        requestId
      );
      worker = await createWorker('eng', 1, {
        cachePath: TESSDATA_CACHE,
        logger: () => {},
      });
    }

    const { data } = await worker.recognize(preprocessed);
    rawText = data.text || '';
    confidence = Math.round(data.confidence || 0);
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }

  const parsed = parseIndonesianKtpText(rawText);
  logger.info(
    'OCR',
    'Completed e-KTP extraction',
    {
      langUsed,
      confidence,
      nikDetected: Boolean(parsed.nik),
      nikMasked: parsed.nik ? maskNik(parsed.nik) : '',
      hasName: Boolean(parsed.fullName),
      hasAddress: Boolean(parsed.address),
      totalMs: Date.now() - totalStart,
    },
    requestId
  );

  return {
    ...parsed,
    confidence,
    rawText,
  };
}
