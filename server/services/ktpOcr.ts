import sharp from 'sharp';
import { maskNik } from './crypto.ts';
import { getGeminiClient } from './gemini.ts';
import { logger } from './logger.ts';

export interface KtpOcrResult {
  nik: string;
  nikValid: boolean;
  isValidKtp: boolean;
  fullName: string;
  birthPlaceDate: string;
  address: string;
  rtRw: string;
  kelDesa: string;
  kecamatan: string;
  confidence: number;
  warnings: string[];
  passUsed: string;
  rawText: string;
}

interface GeminiKtpExtraction {
  isValidKtp: boolean;
  nik: string;
  fullName: string;
  birthPlaceDate: string;
  address: string;
  rtRw: string;
  kelDesa: string;
  kecamatan: string;
  confidence: number;
  qualityNotes: string[];
  rawText: string;
}

const KTP_SCHEMA = {
  type: 'object',
  properties: {
    isValidKtp: {
      type: 'boolean',
      description: 'True if the image depicts an Indonesian e-KTP (Kartu Tanda Penduduk) document.',
    },
    nik: {
      type: 'string',
      description: 'Exact 16-digit NIK digits only (no spaces or dashes). Empty string if unreadable.',
    },
    fullName: {
      type: 'string',
      description: 'Visitor full name (Nama) in uppercase exactly as printed on the e-KTP.',
    },
    birthPlaceDate: {
      type: 'string',
      description: 'Place and date of birth formatted cleanly as CITY, DD-MM-YYYY.',
    },
    address: {
      type: 'string',
      description: 'Full street address (Alamat), merging multi-line address lines cleanly.',
    },
    rtRw: {
      type: 'string',
      description: 'RT/RW formatted as 000/000.',
    },
    kelDesa: {
      type: 'string',
      description: 'Kelurahan or Desa name.',
    },
    kecamatan: {
      type: 'string',
      description: 'Kecamatan name without right-column city/date leakage.',
    },
    confidence: {
      type: 'integer',
      description: 'Extraction confidence score from 0 to 100 based on text clarity.',
    },
    qualityNotes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concise warnings if glare, blur, cropping, or rotation affects any field.',
    },
    rawText: {
      type: 'string',
      description: 'Verbatim readable text transcription from the e-KTP card.',
    },
  },
  required: [
    'isValidKtp',
    'nik',
    'fullName',
    'birthPlaceDate',
    'address',
    'rtRw',
    'kelDesa',
    'kecamatan',
    'confidence',
    'qualityNotes',
    'rawText',
  ],
} as const;

const SYSTEM_INSTRUCTION = `You are a precision Indonesian e-KTP (Kartu Tanda Penduduk Elektronik) document OCR engine.
Rules:
1. Extract ONLY what is visually present in the image. Never invent or guess missing digits.
2. Ignore background guilloche patterns, holograms, Garuda watermarks, and the right-side photo/signature/issue-date stamp when reading fields like Alamat, Kel/Desa, Kecamatan, or Kewarganegaraan.
3. For NIK: extract the exact 16 digits (strip spaces). Cross-check DD-MM-YY encoded in NIK digits 7..12 (remember female birth days add +40 to DD) against Tempat/Tgl Lahir visually if both are clear.
4. For RT/RW: normalize to XXX/XXX (e.g. "004/008").
5. If the card is upside-down, rotated, tilted, or partially shadowed, still read it accurately and report any readability concern in qualityNotes.
6. If the image is NOT an Indonesian e-KTP (e.g., blank photo, selfie, unrelated object), set isValidKtp=false, confidence=0, and explain in qualityNotes.`;

export function isValidIndonesianNik(nik: string): boolean {
  if (!/^\d{16}$/.test(nik)) return false;
  const prov = Number(nik.slice(0, 2));
  const ddRaw = Number(nik.slice(6, 8));
  const dd = ddRaw > 40 ? ddRaw - 40 : ddRaw;
  const mm = Number(nik.slice(8, 10));
  if (prov < 11 || prov > 96) return false;
  if (dd < 1 || dd > 31) return false;
  if (mm < 1 || mm > 12) return false;
  return true;
}

function normalizeRtRw(val: string): string {
  const match = (val || '').match(/(\d{1,3})\s*[/|.\-\s]\s*(\d{1,3})/);
  if (!match) return (val || '').trim();
  return `${match[1].padStart(3, '0')}/${match[2].padStart(3, '0')}`;
}

function cleanField(val: string | undefined): string {
  return (val || '').replace(/\s+/g, ' ').trim();
}

async function prepareImageForVision(imageBuffer: Buffer): Promise<{
  buffer: Buffer;
  mimeType: 'image/jpeg';
  srcWidth?: number;
  srcHeight?: number;
  srcFormat?: string;
}> {
  const meta = await sharp(imageBuffer).metadata();
  const pipeline = sharp(imageBuffer)
    .rotate() // Respect EXIF camera orientation
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true });

  // Gentle local contrast lift helps dark webcam shots without destroying color cues
  const buffer = await pipeline
    .normalize({ lower: 1, upper: 99 })
    .sharpen({ sigma: 0.7 })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();

  return {
    buffer,
    mimeType: 'image/jpeg',
    srcWidth: meta.width,
    srcHeight: meta.height,
    srcFormat: meta.format,
  };
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  if (status === 429 || (status !== undefined && status >= 500)) return true;
  return /\b(429|500|502|503|504|ECONNRESET|ETIMEDOUT|fetch failed)\b/i.test(msg);
}

async function callGeminiKtpVision(
  model: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen',
  thinkingLevel: 'minimal' | 'low',
  imageBase64: string,
  mimeType: 'image/jpeg',
  requestId?: string
): Promise<GeminiKtpExtraction> {
  const ai = getGeminiClient();
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model,
        system_instruction: SYSTEM_INSTRUCTION,
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: 'Extract all Indonesian e-KTP fields from this image as structured JSON.',
          },
        ],
        generation_config: {
          thinking_level: thinkingLevel,
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: KTP_SCHEMA as unknown as Record<string, unknown>,
        },
        store: false,
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        throw new Error(`Gemini Vision (${model}) returned an empty response for e-KTP extraction.`);
      }

      return JSON.parse(jsonText) as GeminiKtpExtraction;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isRetryableGeminiError(err)) {
        const delayMs = 400 * Math.pow(2, attempt - 1);
        logger.warn(
          'OCR',
          `Transient Gemini Vision (${model}) error on attempt ${attempt}; retrying in ${delayMs}ms`,
          { error: err instanceof Error ? err.message : String(err) },
          requestId
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to extract e-KTP via Gemini Vision');
}

function normalizeConfidence(raw: unknown): number {
  const num = Number(raw) || 0;
  const pct = num > 0 && num <= 1 ? Math.round(num * 100) : Math.round(num);
  return Math.max(0, Math.min(100, pct));
}

export async function runKtpOcr(imageBuffer: Buffer, requestId?: string): Promise<KtpOcrResult> {
  const totalStart = Date.now();
  const prepStart = Date.now();
  const prepared = await prepareImageForVision(imageBuffer);
  const imageBase64 = prepared.buffer.toString('base64');

  logger.info(
    'OCR',
    'Prepared e-KTP image for Gemini Vision OCR',
    {
      srcWidth: prepared.srcWidth,
      srcHeight: prepared.srcHeight,
      srcFormat: prepared.srcFormat,
      inputBytes: imageBuffer.length,
      preparedBytes: prepared.buffer.length,
      prepMs: Date.now() - prepStart,
    },
    requestId
  );

  // Fast primary pass (~2-3s) using gemini-3.5-flash-lite
  let engineUsed = 'gemini-3.5-flash-lite';
  let extracted = await callGeminiKtpVision(
    'gemini-3.5-flash-lite',
    'minimal',
    imageBase64,
    prepared.mimeType,
    requestId
  );

  let primaryNik = (extracted.nik || '').replace(/\D/g, '').slice(0, 16);
  let primaryConf = normalizeConfidence(extracted.confidence);

  // Escalate to gemini-4-hydrogen deep vision if card is an e-KTP but NIK is unreadable/invalid or confidence < 75%
  if (extracted.isValidKtp && (!isValidIndonesianNik(primaryNik) || primaryConf < 75)) {
    logger.info(
      'OCR',
      'Escalating low-confidence/incomplete scan to gemini-4-hydrogen',
      { primaryConf, primaryNikValid: isValidIndonesianNik(primaryNik) },
      requestId
    );
    const escalated = await callGeminiKtpVision(
      'gemini-4-hydrogen',
      'low',
      imageBase64,
      prepared.mimeType,
      requestId
    );
    const escNik = (escalated.nik || '').replace(/\D/g, '').slice(0, 16);
    const escConf = normalizeConfidence(escalated.confidence);
    if (
      (isValidIndonesianNik(escNik) && !isValidIndonesianNik(primaryNik)) ||
      escConf >= primaryConf
    ) {
      extracted = escalated;
      engineUsed = 'gemini-4-hydrogen';
    }
  }

  const nik = (extracted.nik || '').replace(/\D/g, '').slice(0, 16);
  const nikValid = isValidIndonesianNik(nik);
  const fullName = cleanField(extracted.fullName).toUpperCase();
  const birthPlaceDate = cleanField(extracted.birthPlaceDate).toUpperCase();
  const address = cleanField(extracted.address).toUpperCase();
  const rtRw = normalizeRtRw(extracted.rtRw);
  const kelDesa = cleanField(extracted.kelDesa).toUpperCase();
  const kecamatan = cleanField(extracted.kecamatan).toUpperCase();
  const confidence = normalizeConfidence(extracted.confidence);

  const warnings: string[] = [];
  if (!extracted.isValidKtp) {
    warnings.push('Image does not appear to be a valid Indonesian e-KTP card.');
  }
  if (!nik) {
    warnings.push('16-digit NIK could not be read clearly. Please enter or verify manually.');
  } else if (!nikValid) {
    warnings.push('Extracted NIK failed Indonesian province/birth-date structure check — verify every digit.');
  }
  if (!fullName) {
    warnings.push('Full name was not clearly readable — verify against the physical card.');
  }
  for (const note of extracted.qualityNotes || []) {
    const cleanNote = cleanField(note);
    if (cleanNote && !warnings.includes(cleanNote)) {
      warnings.push(cleanNote);
    }
  }
  if (confidence > 0 && confidence < 75 && !warnings.some((w) => w.toLowerCase().includes('confidence'))) {
    warnings.push(`Moderate/low extraction confidence (${confidence}%) — double-check fields before saving.`);
  }

  logger.info(
    'OCR',
    'Completed Gemini Vision e-KTP extraction',
    {
      engine: engineUsed,
      isValidKtp: Boolean(extracted.isValidKtp),
      confidence,
      nikDetected: Boolean(nik),
      nikValid,
      nikMasked: nik ? maskNik(nik) : '',
      hasName: Boolean(fullName),
      hasAddress: Boolean(address),
      warningCount: warnings.length,
      totalMs: Date.now() - totalStart,
    },
    requestId
  );

  return {
    nik,
    nikValid,
    isValidKtp: Boolean(extracted.isValidKtp),
    fullName,
    birthPlaceDate,
    address,
    rtRw,
    kelDesa,
    kecamatan,
    confidence,
    warnings,
    passUsed: `${engineUsed}-vision`,
    rawText: cleanField(extracted.rawText) || (extracted.rawText || ''),
  };
}
