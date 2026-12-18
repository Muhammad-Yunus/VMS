import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { desc, eq } from 'drizzle-orm';
import multer from 'multer';
import { getEnvConfig } from '../config.ts';
import { getDbHandle, runDb } from '../db/index.ts';
import { encryptNik, hashNik, maskNik, normalizeNik } from '../services/crypto.ts';
import { runKtpOcr } from '../services/ktpOcr.ts';
import { logger, type TracedRequest } from '../services/logger.ts';
import { broadcastEvent, getRealtimeClientCount, registerSseClient } from '../services/realtime.ts';
import { scanOverstayVisits } from '../services/scheduler.ts';
import {
  getObjectBuffer,
  getStorageStatus,
  objectExists,
  putObjectBuffer,
  sanitizeObjectKey,
} from '../storage/objectStorage.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getReqId(req: Request): string | undefined {
  return (req as TracedRequest).requestId;
}

function decodeDataUrlOrBase64(input: string): { buffer: Buffer; contentType: string } | null {
  if (!input || typeof input !== 'string') return null;
  const match = input.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (match) {
    return {
      contentType: match[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg',
      buffer: Buffer.from(match[2], 'base64'),
    };
  }
  if (/^[A-Za-z0-9+/=]+$/.test(input.slice(0, 64))) {
    return {
      contentType: 'image/jpeg',
      buffer: Buffer.from(input, 'base64'),
    };
  }
  return null;
}

function formatWibTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  });
}

function getWibDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function getWibHour(date: Date): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false,
  }).format(date);
  return Number(h);
}

function formatPctDelta(current: number, previous: number): { delta: string; positive: boolean } {
  if (previous <= 0 && current <= 0) return { delta: '0%', positive: true };
  if (previous <= 0) return { delta: `+${current} today`, positive: true };
  const pct = Math.round(((current - previous) / previous) * 1000) / 10;
  const sign = pct > 0 ? '+' : '';
  return { delta: `${sign}${pct}%`, positive: pct >= 0 };
}

function formatCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function createApiRouter() {
  const router = express.Router();

  // Health & System Info
  router.get('/health', async (_req: Request, res: Response) => {
    const cfg = getEnvConfig();
    res.json({
      status: 'ok',
      dbDialect: cfg.dbDialect,
      storage: getStorageStatus(),
      realtimeClients: getRealtimeClientCount(),
      timestamp: new Date().toISOString(),
    });
  });

  // SSE Real-time Stream
  router.get('/events', (req: Request, res: Response) => {
    registerSseClient(res);
    req.on('close', () => {
      res.end();
    });
  });

  // Serve Object Storage files (RustFS or local S3 bucket)
  router.get('/files/:key', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const safeKey = sanitizeObjectKey(String(req.params.key || ''));
      const file = await getObjectBuffer(safeKey, requestId);
      if (!file) {
        logger.warn('STORAGE', 'Requested file not found', { key: safeKey }, requestId);
        res.status(404).json({ error: 'File not found' });
        return;
      }
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(file.buffer);
    } catch (err) {
      logger.warn('STORAGE', 'Invalid file key requested', { key: req.params.key, err }, requestId);
      res.status(400).json({ error: 'Invalid file key' });
    }
  });

  // e-KTP OCR Extraction endpoint (Sharp + Gemini Vision + Object Storage)
  router.post('/ocr/ktp', upload.single('image'), async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      let imageBuffer: Buffer | null = null;
      let contentType = 'image/jpeg';

      if (req.file?.buffer) {
        imageBuffer = req.file.buffer;
        contentType = req.file.mimetype || 'image/jpeg';
      } else if (typeof req.body?.imageBase64 === 'string') {
        const decoded = decodeDataUrlOrBase64(req.body.imageBase64);
        if (decoded) {
          imageBuffer = decoded.buffer;
          contentType = decoded.contentType;
        }
      }

      if (!imageBuffer || imageBuffer.length === 0) {
        res.status(400).json({ error: 'Valid e-KTP image file or imageBase64 is required' });
        return;
      }

      if (imageBuffer.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: 'Image exceeds 10MB maximum upload limit' });
        return;
      }

      const [ocrResult, ktpImageKey] = await Promise.all([
        runKtpOcr(imageBuffer, requestId),
        putObjectBuffer('ktp-scan', imageBuffer, contentType, undefined, requestId),
      ]);

      res.json({
        ...ocrResult,
        ktpImageKey,
      });
    } catch (err) {
      logger.error('OCR', 'Failed to process e-KTP OCR request', err, undefined, requestId);
      const statusCode = (err as { statusCode?: number; status?: number })?.statusCode ??
        (err as { status?: number })?.status ??
        500;
      const safeStatus = statusCode >= 400 && statusCode < 600 ? statusCode : 500;
      const message = err instanceof Error ? err.message : 'Failed to process e-KTP OCR image';
      res.status(safeStatus).json({ error: message, requestId });
    }
  });

  // Overview Dashboard Aggregation (100% real DB metrics & deltas in WIB)
  router.get('/overview', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const data = await runDb(
        async (db, s) => ({
          allVisits: await db.select().from(s.visits),
          allVisitors: await db.select().from(s.visitors),
          allLogs: await db.select().from(s.accessLogs).orderBy(desc(s.accessLogs.timestamp)),
          allZones: await db.select().from(s.accessZones),
          allCards: await db.select().from(s.rfidCards),
          allVisitZones: await db.select().from(s.visitAccessZones),
        }),
        async (db, s) => ({
          allVisits: await db.select().from(s.visits),
          allVisitors: await db.select().from(s.visitors),
          allLogs: await db.select().from(s.accessLogs).orderBy(desc(s.accessLogs.timestamp)),
          allZones: await db.select().from(s.accessZones),
          allCards: await db.select().from(s.rfidCards),
          allVisitZones: await db.select().from(s.visitAccessZones),
        })
      );

      const visitorMap = new Map(data.allVisitors.map((v) => [v.id, v]));
      const visitMap = new Map(data.allVisits.map((v) => [v.id, v]));
      const zoneMap = new Map(data.allZones.map((z) => [z.id, z]));

      const now = new Date();
      const todayKey = getWibDateKey(now);
      const yesterdayDate = new Date(now.getTime() - 24 * 3600 * 1000);
      const yesterdayKey = getWibDateKey(yesterdayDate);

      const activeVisitors = data.allVisits.filter(
        (v) => v.status === 'INSIDE' || v.status === 'OVERSTAY'
      ).length;
      const totalVisits = data.allVisits.length;

      const todayLogs = data.allLogs.filter((l) => getWibDateKey(new Date(l.timestamp)) === todayKey);
      const yesterdayLogs = data.allLogs.filter(
        (l) => getWibDateKey(new Date(l.timestamp)) === yesterdayKey
      );

      const turnstileEntries = data.allLogs.filter((l) => l.result === 'GRANTED').length;
      const todayGranted = todayLogs.filter((l) => l.result === 'GRANTED').length;
      const yesterdayGranted = yesterdayLogs.filter((l) => l.result === 'GRANTED').length;

      const deniedAlerts = data.allLogs.filter((l) => l.result === 'DENIED').length;
      const todayDenied = todayLogs.filter((l) => l.result === 'DENIED').length;
      const yesterdayDenied = yesterdayLogs.filter((l) => l.result === 'DENIED').length;

      const activeRfidCards = data.allCards.filter((c) => c.status === 'ASSIGNED').length;
      const totalRfidCards = Math.max(1, data.allCards.length);
      const rfidUtilPct = Math.round((activeRfidCards / totalRfidCards) * 100);

      // Hourly traffic for today (WIB 08:00 - 18:00); falls back to all logs only if today has zero logs
      const logsForHourly = todayLogs.length > 0 ? todayLogs : data.allLogs;
      const hourlyBuckets = Array.from({ length: 11 }, (_, idx) => {
        const hour = 8 + idx;
        return {
          hour: `${String(hour).padStart(2, '0')}:00`,
          hourNum: hour,
          entries: 0,
          denied: 0,
        };
      });

      for (const log of logsForHourly) {
        const h = getWibHour(new Date(log.timestamp));
        const bucket = hourlyBuckets.find((b) => b.hourNum === h);
        if (bucket) {
          if (log.result === 'GRANTED') bucket.entries += 1;
          else bucket.denied += 1;
        }
      }

      // Access Method Split across all DB logs
      const methodCounts = { FACE_RECOG: 0, RFID_CARD: 0, MANUAL_KTP: 0 };
      for (const log of data.allLogs) {
        if (log.method === 'FACE_RECOG') methodCounts.FACE_RECOG += 1;
        else if (log.method === 'RFID_CARD') methodCounts.RFID_CARD += 1;
        else methodCounts.MANUAL_KTP += 1;
      }
      const totalMethods = Math.max(
        1,
        methodCounts.FACE_RECOG + methodCounts.RFID_CARD + methodCounts.MANUAL_KTP
      );

      const recentLogs = data.allLogs.slice(0, 8).map((log) => {
        const visit = visitMap.get(log.visitId);
        const visitor = visit ? visitorMap.get(visit.visitorId) : undefined;
        const zone = zoneMap.get(log.zoneId);
        const visitZoneNames = data.allVisitZones
          .filter((vz) => vz.visitId === log.visitId)
          .map((vz) => zoneMap.get(vz.zoneId)?.name || '')
          .filter(Boolean);

        return {
          id: log.id,
          visitorId: visitor?.id || '',
          visitorName: visitor?.fullName || 'Unknown Visitor',
          nikMasked: visitor?.nikMasked || '—',
          cardUid: visit?.rfidUid || '—',
          eligibleZone:
            visitZoneNames.length > 0
              ? `${zone?.name || 'Lobby'} · ${visitZoneNames.length} zones`
              : zone?.name || 'Lobby',
          zoneName: zone?.name || 'Lobby',
          method: log.method,
          time: formatWibTime(log.timestamp),
          timestamp: log.timestamp,
          status: log.result === 'GRANTED' ? 'Approved' : 'Denied',
          result: log.result,
        };
      });

      const deviceHealth = data.allZones.slice(0, 6).map((z) => ({
        id: z.id,
        name: z.name,
        floorLabel: z.floorLabel,
        deviceType: z.deviceType,
        status: z.status,
      }));

      const entriesDelta = formatPctDelta(todayGranted, yesterdayGranted);
      const deniedDelta = formatPctDelta(todayDenied, yesterdayDenied);
      const activeSharePct = totalVisits > 0 ? Math.round((activeVisitors / totalVisits) * 100) : 0;

      res.json({
        kpis: {
          activeVisitors: {
            value: activeVisitors,
            delta: `${activeSharePct}% active`,
            positive: true,
          },
          turnstileEntries: {
            value: turnstileEntries,
            delta: entriesDelta.delta,
            positive: entriesDelta.positive,
          },
          deniedAlerts: {
            value: deniedAlerts,
            delta: deniedDelta.delta,
            positive: todayDenied <= yesterdayDenied,
          },
          activeRfidCards: {
            value: activeRfidCards,
            delta: `${rfidUtilPct}% in use`,
            positive: true,
          },
        },
        hourlyTraffic: hourlyBuckets.map((b) => ({
          hour: b.hour,
          entries: b.entries,
          denied: b.denied,
        })),
        methodSplit: {
          total: data.allLogs.length,
          items: [
            {
              key: 'FACE_RECOG',
              name: 'Face Recog',
              value: methodCounts.FACE_RECOG,
              pct: Math.round((methodCounts.FACE_RECOG / totalMethods) * 100),
              color: '#C7B8FA',
            },
            {
              key: 'RFID_CARD',
              name: 'RFID Card',
              value: methodCounts.RFID_CARD,
              pct: Math.round((methodCounts.RFID_CARD / totalMethods) * 100),
              color: '#A7D2FA',
            },
            {
              key: 'MANUAL_KTP',
              name: 'Manual KTP',
              value: methodCounts.MANUAL_KTP,
              pct: Math.max(
                0,
                100 -
                  Math.round((methodCounts.FACE_RECOG / totalMethods) * 100) -
                  Math.round((methodCounts.RFID_CARD / totalMethods) * 100)
              ),
              color: '#FED7AA',
            },
          ],
        },
        recentLogs,
        deviceHealth,
      });
    } catch (err) {
      logger.error('API', 'Failed to load overview metrics', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to load overview metrics', requestId });
    }
  });

  // Registered Visitors Grid
  router.get('/visitors', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      const filter = String(req.query.filter || 'all').toLowerCase();
      const page = Math.max(1, Number(req.query.page || 1));
      const pageSize = Math.min(24, Math.max(4, Number(req.query.pageSize || 8)));

      const raw = await runDb(
        async (db, s) => ({
          visitors: await db.select().from(s.visitors).orderBy(desc(s.visitors.createdAt)),
          visits: await db.select().from(s.visits),
          visitZones: await db.select().from(s.visitAccessZones),
          zones: await db.select().from(s.accessZones),
        }),
        async (db, s) => ({
          visitors: await db.select().from(s.visitors).orderBy(desc(s.visitors.createdAt)),
          visits: await db.select().from(s.visits),
          visitZones: await db.select().from(s.visitAccessZones),
          zones: await db.select().from(s.accessZones),
        })
      );

      const zoneMap = new Map(raw.zones.map((z) => [z.id, z]));

      const enriched = raw.visitors.map((v) => {
        const visitorVisits = raw.visits
          .filter((vs) => vs.visitorId === v.id)
          .sort((a, b) => new Date(b.validFrom).getTime() - new Date(a.validFrom).getTime());
        const latestVisit = visitorVisits[0];
        const clearanceZones = latestVisit
          ? raw.visitZones
              .filter((vz) => vz.visitId === latestVisit.id)
              .map((vz) => zoneMap.get(vz.zoneId)?.name || '')
              .filter(Boolean)
          : [];

        return {
          id: v.id,
          fullName: v.fullName,
          company: v.company,
          nikMasked: v.nikMasked,
          phone: v.phone,
          photoUrl: v.photoKey ? `/api/files/${v.photoKey}` : '',
          ktpImageUrl: v.ktpImageKey ? `/api/files/${v.ktpImageKey}` : '',
          ktpMapped: Boolean(v.ktpImageKey),
          faceEnrolled: Boolean(v.faceEnrolled),
          visitId: latestVisit?.id || null,
          rfidUid: latestVisit?.rfidUid || 'Unassigned',
          hostName: latestVisit?.hostName || '—',
          purpose: latestVisit?.purpose || 'Business',
          status: latestVisit?.status || 'CHECKED_OUT',
          validFrom: latestVisit?.validFrom || v.createdAt,
          validUntil: latestVisit?.validUntil || v.createdAt,
          clearanceZones,
        };
      });

      const counts = {
        all: enriched.length,
        inside: enriched.filter((e) => e.status === 'INSIDE').length,
        overstay: enriched.filter((e) => e.status === 'OVERSTAY').length,
        checked_out: enriched.filter((e) => e.status === 'CHECKED_OUT').length,
        ktp_verified: enriched.filter((e) => e.ktpMapped).length,
      };

      const filtered = enriched.filter((item) => {
        if (filter === 'inside' && item.status !== 'INSIDE') return false;
        if (filter === 'overstay' && item.status !== 'OVERSTAY') return false;
        if (filter === 'checked_out' && item.status !== 'CHECKED_OUT') return false;
        if (filter === 'ktp_verified' && !item.ktpMapped) return false;
        if (q) {
          const hay = `${item.fullName} ${item.company} ${item.nikMasked} ${item.rfidUid}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const total = filtered.length;
      const start = (page - 1) * pageSize;
      const items = filtered.slice(start, start + pageSize);

      res.json({
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        counts,
      });
    } catch (err) {
      logger.error('API', 'Failed to load visitors list', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to load visitors', requestId });
    }
  });

  // Visitor Detail
  router.get('/visitors/:id', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const visitorId = String(req.params.id || '');
      const data = await runDb(
        async (db, s) => {
          const visitorRows = await db.select().from(s.visitors).where(eq(s.visitors.id, visitorId));
          const visitor = visitorRows[0];
          if (!visitor) return null;

          const visitorVisits = await db
            .select()
            .from(s.visits)
            .where(eq(s.visits.visitorId, visitorId));
          const zones = await db.select().from(s.accessZones);
          const allVisitZones = await db.select().from(s.visitAccessZones);
          const allLogs = await db
            .select()
            .from(s.accessLogs)
            .orderBy(desc(s.accessLogs.timestamp));

          return { visitor, visitorVisits, zones, allVisitZones, allLogs };
        },
        async (db, s) => {
          const visitorRows = await db.select().from(s.visitors).where(eq(s.visitors.id, visitorId));
          const visitor = visitorRows[0];
          if (!visitor) return null;

          const visitorVisits = await db
            .select()
            .from(s.visits)
            .where(eq(s.visits.visitorId, visitorId));
          const zones = await db.select().from(s.accessZones);
          const allVisitZones = await db.select().from(s.visitAccessZones);
          const allLogs = await db
            .select()
            .from(s.accessLogs)
            .orderBy(desc(s.accessLogs.timestamp));

          return { visitor, visitorVisits, zones, allVisitZones, allLogs };
        }
      );

      if (!data) {
        res.status(404).json({ error: 'Visitor not found' });
        return;
      }

      const zoneMap = new Map(data.zones.map((z) => [z.id, z]));
      const sortedVisits = [...data.visitorVisits].sort(
        (a, b) => new Date(b.validFrom).getTime() - new Date(a.validFrom).getTime()
      );
      const activeVisit = sortedVisits[0] || null;
      const visitIds = new Set(sortedVisits.map((v) => v.id));

      const eligibleZones = activeVisit
        ? data.allVisitZones
            .filter((vz) => vz.visitId === activeVisit.id)
            .map((vz) => zoneMap.get(vz.zoneId))
            .filter((z): z is NonNullable<typeof z> => Boolean(z))
        : [];

      const logs = data.allLogs
        .filter((l) => visitIds.has(l.visitId))
        .map((l) => ({
          id: l.id,
          visitId: l.visitId,
          zoneId: l.zoneId,
          deviceRoom: zoneMap.get(l.zoneId)?.name || 'Lobby Gate',
          method: l.method,
          result: l.result,
          timestamp: l.timestamp,
          timeLabel: formatWibTime(l.timestamp),
          note: l.note,
        }));

      res.json({
        visitor: {
          id: data.visitor.id,
          fullName: data.visitor.fullName,
          nikMasked: data.visitor.nikMasked,
          birthPlaceDate: data.visitor.birthPlaceDate,
          address: data.visitor.address,
          company: data.visitor.company,
          phone: data.visitor.phone,
          photoUrl: data.visitor.photoKey ? `/api/files/${data.visitor.photoKey}` : '',
          ktpImageUrl: data.visitor.ktpImageKey ? `/api/files/${data.visitor.ktpImageKey}` : '',
          faceEnrolled: Boolean(data.visitor.faceEnrolled),
          createdAt: data.visitor.createdAt,
          registrationTime: formatWibTime(data.visitor.createdAt),
        },
        activeVisit: activeVisit
          ? {
              ...activeVisit,
              eligibleZones,
              validFromLabel: formatWibTime(activeVisit.validFrom),
              validUntilLabel: formatWibTime(activeVisit.validUntil),
            }
          : null,
        logs,
      });
    } catch (err) {
      logger.error('API', 'Failed to load visitor detail', err, { visitorId: req.params.id }, requestId);
      res.status(500).json({ error: 'Failed to load visitor detail', requestId });
    }
  });

  // Register Visitor + Store real images in RustFS/Object Storage
  router.post('/visitors', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const body = req.body || {};
      const nikRaw = normalizeNik(String(body.nik || ''));
      const fullName = String(body.fullName || '').trim();
      const company = String(body.company || '').trim();
      const phone = String(body.phone || '').trim();
      const hostName = String(body.hostName || '').trim();
      const purpose = String(body.purpose || 'Business').trim();
      const rfidUid = String(body.rfidUid || '').trim();
      const zoneIds = Array.isArray(body.zoneIds) ? body.zoneIds.map(String) : [];

      if (!nikRaw || nikRaw.length !== 16 || !fullName || !company || !rfidUid) {
        logger.warn('VISITOR', 'Registration rejected due to invalid input', {
          hasNik16: nikRaw.length === 16,
          hasName: Boolean(fullName),
          hasCompany: Boolean(company),
          hasRfid: Boolean(rfidUid),
        }, requestId);
        res.status(400).json({
          error: 'Valid 16-digit NIK, Full Name, Company, and RFID Card UID are required',
        });
        return;
      }

      const now = new Date();
      const validFromDate = body.validFrom ? new Date(body.validFrom) : now;
      const validUntilDate = body.validUntil
        ? new Date(body.validUntil)
        : new Date(validFromDate.getTime() + 4 * 3600 * 1000);

      if (Number.isNaN(validFromDate.getTime()) || Number.isNaN(validUntilDate.getTime())) {
        res.status(400).json({ error: 'Invalid validFrom or validUntil timestamp' });
        return;
      }
      if (validUntilDate.getTime() <= validFromDate.getTime()) {
        res.status(400).json({ error: 'Visit end time must be after start time' });
        return;
      }

      const validFrom = validFromDate.toISOString();
      const validUntil = validUntilDate.toISOString();
      const birthPlaceDate = String(body.birthPlaceDate || '').trim();
      const address = String(body.address || '').trim();

      // Check RFID card conflicts & active duplicate visitor visits BEFORE writing files
      const nHash = hashNik(nikRaw);
      const conflictCheck = await runDb(
        async (db, s) => {
          const cardRows = await db.select().from(s.rfidCards).where(eq(s.rfidCards.uid, rfidUid));
          const card = cardRows[0];
          const activeVisitsForCard = (await db.select().from(s.visits).where(eq(s.visits.rfidUid, rfidUid)))
            .filter((v) => v.status === 'INSIDE' || v.status === 'OVERSTAY');
          const existingVis = (await db.select().from(s.visitors).where(eq(s.visitors.nikHash, nHash)))[0];
          const activeVisitForVis = existingVis
            ? (await db.select().from(s.visits).where(eq(s.visits.visitorId, existingVis.id)))
                .find((v) => v.status === 'INSIDE' || v.status === 'OVERSTAY')
            : undefined;
          return { card, activeVisitsForCard, activeVisitForVis };
        },
        async (db, s) => {
          const cardRows = await db.select().from(s.rfidCards).where(eq(s.rfidCards.uid, rfidUid));
          const card = cardRows[0];
          const activeVisitsForCard = (await db.select().from(s.visits).where(eq(s.visits.rfidUid, rfidUid)))
            .filter((v) => v.status === 'INSIDE' || v.status === 'OVERSTAY');
          const existingVis = (await db.select().from(s.visitors).where(eq(s.visitors.nikHash, nHash)))[0];
          const activeVisitForVis = existingVis
            ? (await db.select().from(s.visits).where(eq(s.visits.visitorId, existingVis.id)))
                .find((v) => v.status === 'INSIDE' || v.status === 'OVERSTAY')
            : undefined;
          return { card, activeVisitsForCard, activeVisitForVis };
        }
      );

      if (conflictCheck.activeVisitsForCard.length > 0 || conflictCheck.card?.status === 'LOST') {
        logger.warn('VISITOR', 'RFID card conflict during registration', { rfidUid }, requestId);
        res.status(409).json({
          error: `RFID card ${rfidUid} is currently unavailable or assigned to an active visit`,
        });
        return;
      }

      if (conflictCheck.activeVisitForVis) {
        logger.warn('VISITOR', 'Duplicate active visit blocked for NIK', {
          nikMasked: maskNik(nikRaw),
          existingVisitId: conflictCheck.activeVisitForVis.id,
        }, requestId);
        res.status(409).json({
          error: 'Visitor already has an active visit inside the building. Check out their active visit first.',
        });
        return;
      }

      // Store real portrait image in Object Storage if captured/uploaded
      let photoKey = '';
      let faceEnrolled = false;
      if (typeof body.photoBase64 === 'string' && body.photoBase64.length > 20) {
        const decoded = decodeDataUrlOrBase64(body.photoBase64);
        if (!decoded) {
          res.status(400).json({ error: 'Invalid visitor portrait image encoding' });
          return;
        }
        photoKey = await putObjectBuffer('portrait', decoded.buffer, decoded.contentType, undefined, requestId);
        faceEnrolled = true;
      }

      // Store or verify real e-KTP scan in Object Storage
      let ktpImageKey = '';
      if (typeof body.ktpImageKey === 'string' && body.ktpImageKey.trim()) {
        const candidateKey = sanitizeObjectKey(body.ktpImageKey);
        if (await objectExists(candidateKey)) {
          ktpImageKey = candidateKey;
        }
      }
      if (!ktpImageKey && typeof body.ktpImageBase64 === 'string' && body.ktpImageBase64.length > 20) {
        const decoded = decodeDataUrlOrBase64(body.ktpImageBase64);
        if (!decoded) {
          res.status(400).json({ error: 'Invalid e-KTP image encoding' });
          return;
        }
        ktpImageKey = await putObjectBuffer('ktp', decoded.buffer, decoded.contentType, undefined, requestId);
      }

      const nMasked = maskNik(nikRaw);
      const nEncrypted = encryptNik(nikRaw);
      const nowIso = now.toISOString();

      const result = await runDb(
        async (db, s) => {
          const existing = await db.select().from(s.visitors).where(eq(s.visitors.nikHash, nHash));
          let visitorId: string;
          if (existing[0]) {
            visitorId = existing[0].id;
            db.update(s.visitors)
              .set({
                fullName,
                birthPlaceDate: birthPlaceDate || existing[0].birthPlaceDate,
                address: address || existing[0].address,
                company,
                phone: phone || existing[0].phone,
                photoKey: photoKey || existing[0].photoKey,
                ktpImageKey: ktpImageKey || existing[0].ktpImageKey,
                faceEnrolled: faceEnrolled || existing[0].faceEnrolled,
              })
              .where(eq(s.visitors.id, visitorId))
              .run();
          } else {
            visitorId = `vis-${crypto.randomUUID().slice(0, 8)}`;
            db.insert(s.visitors)
              .values({
                id: visitorId,
                nikHash: nHash,
                nikMasked: nMasked,
                nikEncrypted: nEncrypted,
                fullName,
                birthPlaceDate,
                address,
                company,
                phone,
                photoKey,
                ktpImageKey,
                faceEnrolled,
                createdAt: nowIso,
              })
              .run();
          }

          const existingCard = await db.select().from(s.rfidCards).where(eq(s.rfidCards.uid, rfidUid));
          if (!existingCard[0]) {
            db.insert(s.rfidCards)
              .values({ uid: rfidUid, label: `Visitor Pass (${rfidUid})`, status: 'ASSIGNED' })
              .run();
          } else {
            db.update(s.rfidCards).set({ status: 'ASSIGNED' }).where(eq(s.rfidCards.uid, rfidUid)).run();
          }

          const visitId = `visit-${crypto.randomUUID().slice(0, 8)}`;
          db.insert(s.visits)
            .values({
              id: visitId,
              visitorId,
              rfidUid,
              hostName: hostName || 'Reception Desk',
              purpose,
              validFrom,
              validUntil,
              checkedInAt: nowIso,
              checkedOutAt: null,
              status: 'INSIDE',
            })
            .run();

          const assignedZones = zoneIds.length > 0 ? zoneIds : ['zone-turnstile-01'];
          for (const zId of assignedZones) {
            db.insert(s.visitAccessZones)
              .values({ id: `vaz-${visitId}-${zId}`, visitId, zoneId: zId })
              .run();
          }

          const logId = `log-${crypto.randomUUID().slice(0, 8)}`;
          db.insert(s.accessLogs)
            .values({
              id: logId,
              visitId,
              zoneId: assignedZones[0],
              method: 'MANUAL_KTP',
              result: 'GRANTED',
              timestamp: nowIso,
              durationMin: 15,
              note: 'Visitor registered & checked in at reception',
            })
            .run();

          return { visitorId, visitId, logId };
        },
        async (db, s) => {
          const existing = await db.select().from(s.visitors).where(eq(s.visitors.nikHash, nHash));
          let visitorId: string;
          if (existing[0]) {
            visitorId = existing[0].id;
            await db
              .update(s.visitors)
              .set({
                fullName,
                birthPlaceDate: birthPlaceDate || existing[0].birthPlaceDate,
                address: address || existing[0].address,
                company,
                phone: phone || existing[0].phone,
                photoKey: photoKey || existing[0].photoKey,
                ktpImageKey: ktpImageKey || existing[0].ktpImageKey,
                faceEnrolled: faceEnrolled || existing[0].faceEnrolled,
              })
              .where(eq(s.visitors.id, visitorId));
          } else {
            visitorId = `vis-${crypto.randomUUID().slice(0, 8)}`;
            await db.insert(s.visitors).values({
              id: visitorId,
              nikHash: nHash,
              nikMasked: nMasked,
              nikEncrypted: nEncrypted,
              fullName,
              birthPlaceDate,
              address,
              company,
              phone,
              photoKey,
              ktpImageKey,
              faceEnrolled,
              createdAt: nowIso,
            });
          }

          const existingCard = await db.select().from(s.rfidCards).where(eq(s.rfidCards.uid, rfidUid));
          if (!existingCard[0]) {
            await db
              .insert(s.rfidCards)
              .values({ uid: rfidUid, label: `Visitor Pass (${rfidUid})`, status: 'ASSIGNED' });
          } else {
            await db
              .update(s.rfidCards)
              .set({ status: 'ASSIGNED' })
              .where(eq(s.rfidCards.uid, rfidUid));
          }

          const visitId = `visit-${crypto.randomUUID().slice(0, 8)}`;
          await db.insert(s.visits).values({
            id: visitId,
            visitorId,
            rfidUid,
            hostName: hostName || 'Reception Desk',
            purpose,
            validFrom,
            validUntil,
            checkedInAt: nowIso,
            checkedOutAt: null,
            status: 'INSIDE',
          });

          const assignedZones = zoneIds.length > 0 ? zoneIds : ['zone-turnstile-01'];
          for (const zId of assignedZones) {
            await db
              .insert(s.visitAccessZones)
              .values({ id: `vaz-${visitId}-${zId}`, visitId, zoneId: zId });
          }

          const logId = `log-${crypto.randomUUID().slice(0, 8)}`;
          await db.insert(s.accessLogs).values({
            id: logId,
            visitId,
            zoneId: assignedZones[0],
            method: 'MANUAL_KTP',
            result: 'GRANTED',
            timestamp: nowIso,
            durationMin: 15,
            note: 'Visitor registered & checked in at reception',
          });

          return { visitorId, visitId, logId };
        }
      );

      logger.info('VISITOR', 'Registered visitor and issued visit clearance', {
        visitorId: result.visitorId,
        visitId: result.visitId,
        nikMasked: nMasked,
        rfidUid,
        faceEnrolled,
        hasKtpImage: Boolean(ktpImageKey),
      }, requestId);

      broadcastEvent('VISITOR_UPDATED', { visitorId: result.visitorId, visitId: result.visitId });
      broadcastEvent('ACCESS_LOG', { logId: result.logId });

      res.status(201).json({
        visitorId: result.visitorId,
        visitId: result.visitId,
        photoUrl: photoKey ? `/api/files/${photoKey}` : '',
        ktpImageUrl: ktpImageKey ? `/api/files/${ktpImageKey}` : '',
      });
    } catch (err) {
      logger.error('VISITOR', 'Failed to register visitor', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to register visitor', requestId });
    }
  });

  // Check Out Visit
  router.post('/visits/:id/checkout', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const visitId = String(req.params.id || '');
      const nowIso = new Date().toISOString();

      const outcome = await runDb(
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'CHECKED_OUT') return { error: 'ALREADY_CHECKED_OUT' as const };

          db.update(s.visits)
            .set({ status: 'CHECKED_OUT', checkedOutAt: nowIso })
            .where(eq(s.visits.id, visitId))
            .run();
          db.update(s.rfidCards)
            .set({ status: 'AVAILABLE' })
            .where(eq(s.rfidCards.uid, visit.rfidUid))
            .run();
          db.update(s.notifications)
            .set({ isRead: true })
            .where(eq(s.notifications.visitId, visitId))
            .run();
          db.insert(s.accessLogs)
            .values({
              id: `log-${crypto.randomUUID().slice(0, 8)}`,
              visitId,
              zoneId: 'zone-turnstile-01',
              method: 'RFID_CARD',
              result: 'GRANTED',
              timestamp: nowIso,
              durationMin: 10,
              note: 'Visitor checked out at reception/turnstile',
            })
            .run();
          return { visit };
        },
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'CHECKED_OUT') return { error: 'ALREADY_CHECKED_OUT' as const };

          await db
            .update(s.visits)
            .set({ status: 'CHECKED_OUT', checkedOutAt: nowIso })
            .where(eq(s.visits.id, visitId));
          await db
            .update(s.rfidCards)
            .set({ status: 'AVAILABLE' })
            .where(eq(s.rfidCards.uid, visit.rfidUid));
          await db
            .update(s.notifications)
            .set({ isRead: true })
            .where(eq(s.notifications.visitId, visitId));
          await db.insert(s.accessLogs).values({
            id: `log-${crypto.randomUUID().slice(0, 8)}`,
            visitId,
            zoneId: 'zone-turnstile-01',
            method: 'RFID_CARD',
            result: 'GRANTED',
            timestamp: nowIso,
            durationMin: 10,
            note: 'Visitor checked out at reception/turnstile',
          });
          return { visit };
        }
      );

      if ('error' in outcome) {
        if (outcome.error === 'NOT_FOUND') {
          res.status(404).json({ error: 'Visit not found' });
          return;
        }
        res.status(409).json({ error: 'Visit is already checked out' });
        return;
      }

      logger.info('VISITOR', 'Checked out visit and released RFID badge', {
        visitId,
        rfidUid: outcome.visit.rfidUid,
      }, requestId);

      broadcastEvent('VISITOR_UPDATED', { visitId, status: 'CHECKED_OUT' });
      broadcastEvent('NOTIFICATION_UPDATED', { visitId });
      res.json({ ok: true, status: 'CHECKED_OUT', checkedOutAt: nowIso });
    } catch (err) {
      logger.error('VISITOR', 'Checkout error', err, { visitId: req.params.id }, requestId);
      res.status(500).json({ error: 'Failed to check out visitor', requestId });
    }
  });

  // Revoke Access
  router.post('/visits/:id/revoke', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const visitId = String(req.params.id || '');
      const nowIso = new Date().toISOString();

      const outcome = await runDb(
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'REVOKED' || visit.status === 'CHECKED_OUT') {
            return { error: 'INVALID_STATE' as const };
          }

          db.update(s.visits).set({ status: 'REVOKED' }).where(eq(s.visits.id, visitId)).run();
          db.update(s.rfidCards)
            .set({ status: 'AVAILABLE' })
            .where(eq(s.rfidCards.uid, visit.rfidUid))
            .run();
          db.insert(s.accessLogs)
            .values({
              id: `log-${crypto.randomUUID().slice(0, 8)}`,
              visitId,
              zoneId: 'zone-turnstile-01',
              method: 'MANUAL_KTP',
              result: 'DENIED',
              timestamp: nowIso,
              durationMin: 0,
              note: 'Access clearance revoked by security admin',
            })
            .run();
          return { visit };
        },
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'REVOKED' || visit.status === 'CHECKED_OUT') {
            return { error: 'INVALID_STATE' as const };
          }

          await db.update(s.visits).set({ status: 'REVOKED' }).where(eq(s.visits.id, visitId));
          await db
            .update(s.rfidCards)
            .set({ status: 'AVAILABLE' })
            .where(eq(s.rfidCards.uid, visit.rfidUid));
          await db.insert(s.accessLogs).values({
            id: `log-${crypto.randomUUID().slice(0, 8)}`,
            visitId,
            zoneId: 'zone-turnstile-01',
            method: 'MANUAL_KTP',
            result: 'DENIED',
            timestamp: nowIso,
            durationMin: 0,
            note: 'Access clearance revoked by security admin',
          });
          return { visit };
        }
      );

      if ('error' in outcome) {
        if (outcome.error === 'NOT_FOUND') {
          res.status(404).json({ error: 'Visit not found' });
          return;
        }
        res.status(409).json({ error: 'Cannot revoke a visit that is already revoked or checked out' });
        return;
      }

      logger.warn('VISITOR', 'Revoked active visit clearance', {
        visitId,
        rfidUid: outcome.visit.rfidUid,
      }, requestId);

      broadcastEvent('VISITOR_UPDATED', { visitId, status: 'REVOKED' });
      broadcastEvent('ACCESS_LOG', { visitId });
      res.json({ ok: true, status: 'REVOKED' });
    } catch (err) {
      logger.error('VISITOR', 'Revoke error', err, { visitId: req.params.id }, requestId);
      res.status(500).json({ error: 'Failed to revoke access', requestId });
    }
  });

  // Extend Visit
  router.post('/visits/:id/extend', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const visitId = String(req.params.id || '');
      const minutes = Math.min(480, Math.max(15, Number(req.body?.minutes || 60)));

      const outcome = await runDb(
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'REVOKED' || visit.status === 'CHECKED_OUT') {
            return { error: 'INVALID_STATE' as const };
          }

          const baseTime = Math.max(Date.now(), new Date(visit.validUntil).getTime());
          const newValidUntil = new Date(baseTime + minutes * 60000).toISOString();
          const newStatus = visit.status === 'OVERSTAY' ? 'INSIDE' : visit.status;

          db.update(s.visits)
            .set({ validUntil: newValidUntil, status: newStatus })
            .where(eq(s.visits.id, visitId))
            .run();
          db.update(s.notifications)
            .set({ isRead: true })
            .where(eq(s.notifications.visitId, visitId))
            .run();

          return { validUntil: newValidUntil, status: newStatus };
        },
        async (db, s) => {
          const rows = await db.select().from(s.visits).where(eq(s.visits.id, visitId));
          const visit = rows[0];
          if (!visit) return { error: 'NOT_FOUND' as const };
          if (visit.status === 'REVOKED' || visit.status === 'CHECKED_OUT') {
            return { error: 'INVALID_STATE' as const };
          }

          const baseTime = Math.max(Date.now(), new Date(visit.validUntil).getTime());
          const newValidUntil = new Date(baseTime + minutes * 60000).toISOString();
          const newStatus = visit.status === 'OVERSTAY' ? 'INSIDE' : visit.status;

          await db
            .update(s.visits)
            .set({ validUntil: newValidUntil, status: newStatus })
            .where(eq(s.visits.id, visitId));
          await db
            .update(s.notifications)
            .set({ isRead: true })
            .where(eq(s.notifications.visitId, visitId));

          return { validUntil: newValidUntil, status: newStatus };
        }
      );

      if ('error' in outcome) {
        if (outcome.error === 'NOT_FOUND') {
          res.status(404).json({ error: 'Visit not found' });
          return;
        }
        res.status(400).json({ error: 'Cannot extend a checked-out or revoked visit' });
        return;
      }

      logger.info('VISITOR', 'Extended visit validity', { visitId, minutes, newValidUntil: outcome.validUntil }, requestId);

      broadcastEvent('VISITOR_UPDATED', { visitId, ...outcome });
      broadcastEvent('NOTIFICATION_UPDATED', { visitId });
      res.json({ ok: true, ...outcome });
    } catch (err) {
      logger.error('VISITOR', 'Extend error', err, { visitId: req.params.id }, requestId);
      res.status(500).json({ error: 'Failed to extend visit', requestId });
    }
  });

  // Server-Side SQL Pivot Aggregation Endpoint
  router.get('/analytics/pivot', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const rowsParam = String(req.query.rows || 'floor,purpose')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const columnBucket = String(req.query.columns || 'daily');
      const valuesParam = String(req.query.values || 'visits,avg_duration')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const primaryDim = rowsParam[0] || 'floor';
      const secondaryDim = rowsParam[1] || (primaryDim === 'floor' ? 'zone' : 'purpose');

      const h = getDbHandle();
      const dimExpr = (dim: string) => {
        switch (dim) {
          case 'floor':
            return 'az.floor_label';
          case 'zone':
            return 'az.name';
          case 'purpose':
            return 'v.purpose';
          case 'company':
            return 'vis.company';
          case 'host':
            return 'v.host_name';
          default:
            return 'az.floor_label';
        }
      };

      const timeExpr = (bucket: string, isPg: boolean) => {
        if (bucket === 'hourly') {
          return isPg
            ? `TO_CHAR((al.timestamp::timestamptz AT TIME ZONE 'Asia/Jakarta'), 'HH24:00')`
            : `strftime('%H:00', datetime(al.timestamp, '+7 hours'))`;
        }
        if (bucket === 'weekly') {
          return isPg
            ? `TO_CHAR((al.timestamp::timestamptz AT TIME ZONE 'Asia/Jakarta'), 'IYYY-"W"IW')`
            : `strftime('%Y-W%W', datetime(al.timestamp, '+7 hours'))`;
        }
        return isPg
          ? `TO_CHAR((al.timestamp::timestamptz AT TIME ZONE 'Asia/Jakarta'), 'YYYY-MM-DD')`
          : `strftime('%Y-%m-%d', datetime(al.timestamp, '+7 hours'))`;
      };

      interface AggRow {
        primary_key: string;
        secondary_key: string;
        floor_level: number;
        time_bucket: string;
        total_visits: number;
        avg_duration: number;
        overstay_count: number;
      }

      let aggRows: AggRow[] = [];
      let summaryCounts = { activeRfid: 0, faceRecogHits: 0, validKtpMaps: 0, totalVisitors: 0 };
      let purposeDist: Array<{ purpose: string; count: number }> = [];

      if (h.dialect === 'postgres' && h.pgPool) {
        const pExpr = dimExpr(primaryDim);
        const sExpr = dimExpr(secondaryDim);
        const tExpr = timeExpr(columnBucket, true);

        const sqlQuery = `
          SELECT
            ${pExpr} AS primary_key,
            ${sExpr} AS secondary_key,
            MIN(az.floor_level) AS floor_level,
            ${tExpr} AS time_bucket,
            COUNT(al.id)::int AS total_visits,
            ROUND(AVG(al.duration_min))::int AS avg_duration,
            SUM(CASE WHEN v.status = 'OVERSTAY' THEN 1 ELSE 0 END)::int AS overstay_count
          FROM access_logs al
          INNER JOIN visits v ON al.visit_id = v.id
          INNER JOIN visitors vis ON v.visitor_id = vis.id
          INNER JOIN access_zones az ON al.zone_id = az.id
          GROUP BY ${pExpr}, ${sExpr}, ${tExpr}
          ORDER BY MIN(az.floor_level) ASC, ${pExpr} ASC, ${sExpr} ASC, ${tExpr} ASC
        `;
        const qRes = await h.pgPool.query(sqlQuery);
        aggRows = qRes.rows;

        const statsRes = await h.pgPool.query(`
          SELECT
            (SELECT COUNT(*)::int FROM rfid_cards WHERE status = 'ASSIGNED') AS active_rfid,
            (SELECT COUNT(*)::int FROM access_logs WHERE method = 'FACE_RECOG') AS face_hits,
            (SELECT COUNT(*)::int FROM visitors WHERE ktp_image_key <> '') AS ktp_maps,
            (SELECT COUNT(*)::int FROM visitors) AS total_vis
        `);
        const st = statsRes.rows[0] || {};
        summaryCounts = {
          activeRfid: Number(st.active_rfid || 0),
          faceRecogHits: Number(st.face_hits || 0),
          validKtpMaps: Number(st.ktp_maps || 0),
          totalVisitors: Math.max(1, Number(st.total_vis || 1)),
        };

        const pRes = await h.pgPool.query(`
          SELECT purpose, COUNT(*)::int AS count FROM visits GROUP BY purpose ORDER BY count DESC
        `);
        purposeDist = pRes.rows.map((r) => ({ purpose: String(r.purpose), count: Number(r.count) }));
      } else if (h.sqliteRaw) {
        const pExpr = dimExpr(primaryDim);
        const sExpr = dimExpr(secondaryDim);
        const tExpr = timeExpr(columnBucket, false);

        const sqlQuery = `
          SELECT
            ${pExpr} AS primary_key,
            ${sExpr} AS secondary_key,
            MIN(az.floor_level) AS floor_level,
            ${tExpr} AS time_bucket,
            COUNT(al.id) AS total_visits,
            CAST(ROUND(AVG(al.duration_min)) AS INTEGER) AS avg_duration,
            SUM(CASE WHEN v.status = 'OVERSTAY' THEN 1 ELSE 0 END) AS overstay_count
          FROM access_logs al
          INNER JOIN visits v ON al.visit_id = v.id
          INNER JOIN visitors vis ON v.visitor_id = vis.id
          INNER JOIN access_zones az ON al.zone_id = az.id
          GROUP BY ${pExpr}, ${sExpr}, ${tExpr}
          ORDER BY MIN(az.floor_level) ASC, ${pExpr} ASC, ${sExpr} ASC, ${tExpr} ASC
        `;
        aggRows = h.sqliteRaw.prepare(sqlQuery).all() as AggRow[];

        const st = h.sqliteRaw
          .prepare(
            `SELECT
              (SELECT COUNT(*) FROM rfid_cards WHERE status = 'ASSIGNED') AS active_rfid,
              (SELECT COUNT(*) FROM access_logs WHERE method = 'FACE_RECOG') AS face_hits,
              (SELECT COUNT(*) FROM visitors WHERE ktp_image_key <> '') AS ktp_maps,
              (SELECT COUNT(*) FROM visitors) AS total_vis`
          )
          .get() as Record<string, number>;

        summaryCounts = {
          activeRfid: Number(st?.active_rfid || 0),
          faceRecogHits: Number(st?.face_hits || 0),
          validKtpMaps: Number(st?.ktp_maps || 0),
          totalVisitors: Math.max(1, Number(st?.total_vis || 1)),
        };

        const pRows = h.sqliteRaw
          .prepare(`SELECT purpose, COUNT(*) AS count FROM visits GROUP BY purpose ORDER BY count DESC`)
          .all() as Array<{ purpose: string; count: number }>;
        purposeDist = pRows.map((r) => ({ purpose: r.purpose, count: Number(r.count) }));
      }

      const bucketSet = new Set<string>();
      for (const r of aggRows) {
        if (r.time_bucket) bucketSet.add(r.time_bucket);
      }
      const rawBuckets = Array.from(bucketSet).sort().slice(-5);

      const formatBucketLabel = (rawBucket: string) => {
        if (columnBucket === 'daily') {
          const d = new Date(`${rawBucket}T12:00:00Z`);
          if (!Number.isNaN(d.getTime())) {
            return `Date: ${d.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              timeZone: 'Asia/Jakarta',
            })}`;
          }
        }
        return rawBucket;
      };

      const columns = rawBuckets.map((b) => ({ key: b, label: formatBucketLabel(b) }));

      type CellVal = { visits: number; avgDuration: number; overstay: number; _durSum: number };
      const parentMap = new Map<
        string,
        {
          key: string;
          label: string;
          floorLevel: number;
          cells: Record<string, CellVal>;
          children: Map<string, { key: string; label: string; cells: Record<string, CellVal> }>;
        }
      >();

      const emptyCell = (): CellVal => ({ visits: 0, avgDuration: 0, overstay: 0, _durSum: 0 });

      for (const row of aggRows) {
        if (!rawBuckets.includes(row.time_bucket)) continue;
        const pKey = String(row.primary_key || 'Other');
        const sKey = String(row.secondary_key || 'General');

        if (!parentMap.has(pKey)) {
          parentMap.set(pKey, {
            key: pKey,
            label: pKey,
            floorLevel: Number(row.floor_level || 9),
            cells: {},
            children: new Map(),
          });
        }
        const parent = parentMap.get(pKey)!;

        if (!parent.cells[row.time_bucket]) parent.cells[row.time_bucket] = emptyCell();
        const pCell = parent.cells[row.time_bucket];
        pCell.visits += Number(row.total_visits);
        pCell.overstay += Number(row.overstay_count);
        pCell._durSum += Number(row.avg_duration) * Number(row.total_visits);
        pCell.avgDuration = pCell.visits > 0 ? Math.round(pCell._durSum / pCell.visits) : 0;

        if (secondaryDim !== primaryDim) {
          if (!parent.children.has(sKey)) {
            parent.children.set(sKey, { key: `${pKey}::${sKey}`, label: sKey, cells: {} });
          }
          const child = parent.children.get(sKey)!;
          if (!child.cells[row.time_bucket]) child.cells[row.time_bucket] = emptyCell();
          const cCell = child.cells[row.time_bucket];
          cCell.visits += Number(row.total_visits);
          cCell.overstay += Number(row.overstay_count);
          cCell._durSum += Number(row.avg_duration) * Number(row.total_visits);
          cCell.avgDuration = cCell.visits > 0 ? Math.round(cCell._durSum / cCell.visits) : 0;
        }
      }

      const computeSummary = (cells: Record<string, CellVal>) => {
        let visits = 0;
        let overstay = 0;
        let durSum = 0;
        for (const c of Object.values(cells)) {
          visits += c.visits;
          overstay += c.overstay;
          durSum += c._durSum;
        }
        return {
          visits,
          overstay,
          avgDuration: visits > 0 ? Math.round(durSum / visits) : 0,
        };
      };

      const treeRows = Array.from(parentMap.values())
        .sort((a, b) => a.floorLevel - b.floorLevel || a.label.localeCompare(b.label))
        .map((p) => ({
          key: p.key,
          label: p.label,
          cells: Object.fromEntries(rawBuckets.map((b) => [b, p.cells[b] || emptyCell()])),
          summary: computeSummary(p.cells),
          children: Array.from(p.children.values()).map((c) => ({
            key: c.key,
            label: c.label,
            cells: Object.fromEntries(rawBuckets.map((b) => [b, c.cells[b] || emptyCell()])),
            summary: computeSummary(c.cells),
          })),
        }));

      const grandCells: Record<string, CellVal> = {};
      for (const b of rawBuckets) grandCells[b] = emptyCell();
      for (const r of treeRows) {
        for (const b of rawBuckets) {
          const c = r.cells[b];
          grandCells[b].visits += c.visits;
          grandCells[b].overstay += c.overstay;
          grandCells[b]._durSum += c._durSum;
          grandCells[b].avgDuration =
            grandCells[b].visits > 0 ? Math.round(grandCells[b]._durSum / grandCells[b].visits) : 0;
        }
      }

      const purposeColors: Record<string, string> = {
        Business: '#C4B5FD',
        Vendor: '#93C5FD',
        Interview: '#FCD34D',
        Guest: '#FCA5A5',
        Maintenance: '#A7F3D0',
      };

      res.json({
        config: {
          rows: rowsParam,
          columns: columnBucket,
          values: valuesParam,
        },
        columns,
        rows: treeRows,
        grandTotal: {
          label: 'Grand Total',
          cells: grandCells,
          summary: computeSummary(grandCells),
        },
        sidebar: {
          summaryStats: {
            activeRfid: summaryCounts.activeRfid,
            faceRecogHits: summaryCounts.faceRecogHits,
            validKtpPct: `${Math.round((summaryCounts.validKtpMaps / summaryCounts.totalVisitors) * 1000) / 10}%`,
          },
          purposeDistribution: purposeDist.map((p) => ({
            ...p,
            color: purposeColors[p.purpose] || '#CBD5E1',
          })),
        },
      });
    } catch (err) {
      logger.error('PIVOT', 'Failed to aggregate SQL pivot analytics', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to aggregate pivot analytics', requestId });
    }
  });

  // Export CSV Report
  router.get('/analytics/export', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const data = await runDb(
        async (db, s) => ({
          logs: await db.select().from(s.accessLogs).orderBy(desc(s.accessLogs.timestamp)),
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
          zones: await db.select().from(s.accessZones),
        }),
        async (db, s) => ({
          logs: await db.select().from(s.accessLogs).orderBy(desc(s.accessLogs.timestamp)),
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
          zones: await db.select().from(s.accessZones),
        })
      );

      const visitMap = new Map(data.visits.map((v) => [v.id, v]));
      const visitorMap = new Map(data.visitors.map((v) => [v.id, v]));
      const zoneMap = new Map(data.zones.map((z) => [z.id, z]));

      const header = [
        'Timestamp',
        'Visitor Name',
        'Company',
        'NIK Masked',
        'RFID UID',
        'Host',
        'Purpose',
        'Floor',
        'Device / Zone',
        'Method',
        'Result',
        'Duration (min)',
        'Note',
      ].join(',');

      const lines = data.logs.map((l) => {
        const visit = visitMap.get(l.visitId);
        const visitor = visit ? visitorMap.get(visit.visitorId) : undefined;
        const zone = zoneMap.get(l.zoneId);
        return [
          l.timestamp,
          visitor?.fullName || '',
          visitor?.company || '',
          visitor?.nikMasked || '',
          visit?.rfidUid || '',
          visit?.hostName || '',
          visit?.purpose || '',
          zone?.floorLabel || '',
          zone?.name || '',
          l.method,
          l.result,
          l.durationMin,
          l.note,
        ]
          .map(formatCsvCell)
          .join(',');
      });

      const csv = [header, ...lines].join('\n');
      logger.info('EXPORT', 'Generated CSV access report', { rowCount: lines.length }, requestId);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="vms-gate-access-report.csv"');
      res.send(csv);
    } catch (err) {
      logger.error('EXPORT', 'Failed to export CSV report', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to export CSV report', requestId });
    }
  });

  // Access Zones & Devices CRUD
  router.get('/zones', async (_req: Request, res: Response) => {
    const zones = await runDb(
      (db, s) => db.select().from(s.accessZones),
      (db, s) => db.select().from(s.accessZones)
    );
    res.json({ items: zones });
  });

  router.post('/zones', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const name = String(req.body?.name || '').trim();
      const floorLevel = Math.min(10, Math.max(1, Number(req.body?.floorLevel || 1)));
      const floorLabel = String(req.body?.floorLabel || `Level ${floorLevel}`).trim();
      const deviceType = String(req.body?.deviceType || 'DOOR_READER').toUpperCase();
      const ipAddress = String(req.body?.ipAddress || '10.20.1.99').trim();

      if (!name) {
        res.status(400).json({ error: 'Zone/Device name is required' });
        return;
      }

      const newZone = {
        id: `zone-${crypto.randomUUID().slice(0, 8)}`,
        name,
        floorLevel,
        floorLabel,
        deviceType,
        status: 'ONLINE',
        ipAddress,
        lastHeartbeat: new Date().toISOString(),
      };

      await runDb(
        async (db, s) => {
          db.insert(s.accessZones).values(newZone).run();
        },
        async (db, s) => {
          await db.insert(s.accessZones).values(newZone);
        }
      );

      logger.info('DEVICE', 'Created access zone / device', { id: newZone.id, name, floorLevel }, requestId);
      broadcastEvent('DEVICE_UPDATED', { zone: newZone });
      res.status(201).json(newZone);
    } catch (err) {
      logger.error('DEVICE', 'Create zone failed', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to create access zone', requestId });
    }
  });

  router.patch('/zones/:id', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const id = String(req.params.id || '');
      const status = req.body?.status === 'OFFLINE' ? 'OFFLINE' : 'ONLINE';
      const nowIso = new Date().toISOString();

      await runDb(
        async (db, s) => {
          db.update(s.accessZones)
            .set({ status, lastHeartbeat: nowIso })
            .where(eq(s.accessZones.id, id))
            .run();
        },
        async (db, s) => {
          await db
            .update(s.accessZones)
            .set({ status, lastHeartbeat: nowIso })
            .where(eq(s.accessZones.id, id));
        }
      );

      logger.info('DEVICE', 'Updated device status', { id, status }, requestId);
      broadcastEvent('DEVICE_UPDATED', { id, status });
      res.json({ ok: true, id, status });
    } catch (err) {
      logger.error('DEVICE', 'Patch zone failed', err, { id: req.params.id }, requestId);
      res.status(500).json({ error: 'Failed to update device status', requestId });
    }
  });

  // RFID Cards Inventory
  router.get('/rfid-cards', async (_req: Request, res: Response) => {
    const cards = await runDb(
      (db, s) => db.select().from(s.rfidCards),
      (db, s) => db.select().from(s.rfidCards)
    );
    res.json({ items: cards });
  });

  // Hardware Access Verification Webhook
  router.post('/access/verify', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const rfidUid = String(req.body?.rfidUid || '').trim();
      const visitorId = String(req.body?.visitorId || '').trim();
      const zoneId = String(req.body?.zoneId || '').trim();
      const method = String(req.body?.method || 'RFID_CARD').toUpperCase();

      if ((!rfidUid && !visitorId) || !zoneId) {
        res.status(400).json({ error: 'rfidUid (or visitorId) and zoneId are required' });
        return;
      }

      const data = await runDb(
        async (db, s) => ({
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
          zones: await db.select().from(s.accessZones),
          visitZones: await db.select().from(s.visitAccessZones),
        }),
        async (db, s) => ({
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
          zones: await db.select().from(s.accessZones),
          visitZones: await db.select().from(s.visitAccessZones),
        })
      );

      const zone = data.zones.find((z) => z.id === zoneId);
      if (!zone) {
        res.status(404).json({ error: 'Target access zone/device not found' });
        return;
      }

      const matchingVisits = data.visits
        .filter((v) => (rfidUid ? v.rfidUid === rfidUid : v.visitorId === visitorId))
        .sort((a, b) => {
          const aActive = a.status === 'INSIDE' || a.status === 'OVERSTAY' ? 0 : 1;
          const bActive = b.status === 'INSIDE' || b.status === 'OVERSTAY' ? 0 : 1;
          if (aActive !== bActive) return aActive - bActive;
          const checkedInDiff =
            new Date(b.checkedInAt || b.validFrom).getTime() -
            new Date(a.checkedInAt || a.validFrom).getTime();
          if (checkedInDiff !== 0) return checkedInDiff;
          return new Date(b.validFrom).getTime() - new Date(a.validFrom).getTime();
        });

      const visit = matchingVisits[0];
      if (!visit) {
        logger.warn('ACCESS', 'Access denied: unknown credential', { rfidUid, visitorId, zoneId }, requestId);
        res.status(404).json({ error: 'No visit found for provided RFID UID or Visitor' });
        return;
      }

      const visitor = data.visitors.find((v) => v.id === visit.visitorId);
      const allowedZones = new Set(
        data.visitZones.filter((vz) => vz.visitId === visit.id).map((vz) => vz.zoneId)
      );

      const nowMs = Date.now();
      const validFromMs = new Date(visit.validFrom).getTime();
      const validUntilMs = new Date(visit.validUntil).getTime();

      let result: 'GRANTED' | 'DENIED' = 'GRANTED';
      let note = `Verified ${method} at ${zone.name}`;

      if (zone.status === 'OFFLINE') {
        result = 'DENIED';
        note = `${zone.name} device is offline`;
      } else if (visit.status === 'REVOKED') {
        result = 'DENIED';
        note = 'Visitor clearance has been revoked';
      } else if (visit.status === 'CHECKED_OUT') {
        result = 'DENIED';
        note = 'Visit already checked out';
      } else if (method === 'FACE_RECOG' && visitor && !visitor.faceEnrolled) {
        result = 'DENIED';
        note = 'Visitor face biometrics not enrolled';
      } else if (!allowedZones.has(zoneId)) {
        result = 'DENIED';
        note = `Zone ${zone.name} not in visitor clearance`;
      } else if (nowMs < validFromMs) {
        result = 'DENIED';
        note = 'Visit validity window has not started yet';
      } else if ((visit.status === 'OVERSTAY' || nowMs > validUntilMs) && zone.deviceType !== 'TURNSTILE') {
        result = 'DENIED';
        note = 'Visit time expired (Overstay) — restricted room access blocked';
      }

      const nowIso = new Date().toISOString();
      const logId = `log-${crypto.randomUUID().slice(0, 8)}`;

      await runDb(
        async (db, s) => {
          db.insert(s.accessLogs)
            .values({
              id: logId,
              visitId: visit.id,
              zoneId,
              method,
              result,
              timestamp: nowIso,
              durationMin: 20,
              note,
            })
            .run();

          if (result === 'DENIED') {
            db.insert(s.notifications)
              .values({
                id: `notif-${crypto.randomUUID().slice(0, 8)}`,
                type: 'ACCESS_DENIED',
                visitId: visit.id,
                message: `Access Denied: ${visitor?.fullName || 'Visitor'} (RFID: ${visit.rfidUid}) at ${zone.name} — ${note}.`,
                isRead: false,
                createdAt: nowIso,
              })
              .run();
          }
        },
        async (db, s) => {
          await db.insert(s.accessLogs).values({
            id: logId,
            visitId: visit.id,
            zoneId,
            method,
            result,
            timestamp: nowIso,
            durationMin: 20,
            note,
          });

          if (result === 'DENIED') {
            await db.insert(s.notifications).values({
              id: `notif-${crypto.randomUUID().slice(0, 8)}`,
              type: 'ACCESS_DENIED',
              visitId: visit.id,
              message: `Access Denied: ${visitor?.fullName || 'Visitor'} (RFID: ${visit.rfidUid}) at ${zone.name} — ${note}.`,
              isRead: false,
              createdAt: nowIso,
            });
          }
        }
      );

      logger.info('ACCESS', `Physical access ${result}`, {
        logId,
        visitId: visit.id,
        visitorName: visitor?.fullName,
        rfidUid: visit.rfidUid,
        zoneName: zone.name,
        method,
        result,
        note,
      }, requestId);

      broadcastEvent('ACCESS_LOG', {
        logId,
        visitorName: visitor?.fullName || 'Visitor',
        zoneName: zone.name,
        result,
        method,
        note,
      });
      if (result === 'DENIED') {
        broadcastEvent('NOTIFICATION_UPDATED', { visitId: visit.id });
      }

      res.json({
        result,
        note,
        logId,
        visitorName: visitor?.fullName,
        zoneName: zone.name,
        timestamp: nowIso,
      });
    } catch (err) {
      logger.error('ACCESS', 'Access verify error', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to verify physical access', requestId });
    }
  });

  // Notifications
  router.get('/notifications', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    try {
      const data = await runDb(
        async (db, s) => ({
          notifications: await db
            .select()
            .from(s.notifications)
            .orderBy(desc(s.notifications.createdAt)),
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
        }),
        async (db, s) => ({
          notifications: await db
            .select()
            .from(s.notifications)
            .orderBy(desc(s.notifications.createdAt)),
          visits: await db.select().from(s.visits),
          visitors: await db.select().from(s.visitors),
        })
      );

      const visitMap = new Map(data.visits.map((v) => [v.id, v]));
      const visitorMap = new Map(data.visitors.map((v) => [v.id, v]));

      const items = data.notifications.map((n) => {
        const visit = visitMap.get(n.visitId);
        const visitor = visit ? visitorMap.get(visit.visitorId) : undefined;
        return {
          ...n,
          visitorId: visitor?.id || '',
          visitorName: visitor?.fullName || '',
          rfidUid: visit?.rfidUid || '',
          visitStatus: visit?.status || '',
        };
      });

      res.json({
        items,
        unreadCount: items.filter((i) => !i.isRead).length,
      });
    } catch (err) {
      logger.error('API', 'Failed to load notifications', err, undefined, requestId);
      res.status(500).json({ error: 'Failed to load notifications', requestId });
    }
  });

  router.post('/notifications/:id/read', async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    await runDb(
      async (db, s) => {
        db.update(s.notifications).set({ isRead: true }).where(eq(s.notifications.id, id)).run();
      },
      async (db, s) => {
        await db.update(s.notifications).set({ isRead: true }).where(eq(s.notifications.id, id));
      }
    );
    broadcastEvent('NOTIFICATION_UPDATED', { id });
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', async (_req: Request, res: Response) => {
    await runDb(
      async (db, s) => {
        db.update(s.notifications).set({ isRead: true }).run();
      },
      async (db, s) => {
        await db.update(s.notifications).set({ isRead: true });
      }
    );
    broadcastEvent('NOTIFICATION_UPDATED', { all: true });
    res.json({ ok: true });
  });

  router.post('/notifications/scan-overstay', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    const transitioned = await scanOverstayVisits();
    logger.info('SCHEDULER', 'Manual overstay scan triggered via API', { transitioned }, requestId);
    res.json({ ok: true, transitioned });
  });

  // Settings
  router.get('/settings', async (_req: Request, res: Response) => {
    const rows = await runDb(
      (db, s) => db.select().from(s.appSettings),
      (db, s) => db.select().from(s.appSettings)
    );
    const settingsObj = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const cfg = getEnvConfig();
    res.json({
      settings: settingsObj,
      runtime: {
        dbDialect: cfg.dbDialect,
        storage: getStorageStatus(),
      },
    });
  });

  router.patch('/settings', async (req: Request, res: Response) => {
    const requestId = getReqId(req);
    const updates = req.body && typeof req.body === 'object' ? req.body : {};
    const entries = Object.entries(updates).filter(
      ([k, v]) => typeof k === 'string' && (typeof v === 'string' || typeof v === 'number')
    );

    await runDb(
      async (db, s) => {
        for (const [key, val] of entries) {
          const existing = await db.select().from(s.appSettings).where(eq(s.appSettings.key, key));
          if (existing[0]) {
            db.update(s.appSettings).set({ value: String(val) }).where(eq(s.appSettings.key, key)).run();
          } else {
            db.insert(s.appSettings).values({ key, value: String(val) }).run();
          }
        }
      },
      async (db, s) => {
        for (const [key, val] of entries) {
          const existing = await db.select().from(s.appSettings).where(eq(s.appSettings.key, key));
          if (existing[0]) {
            await db.update(s.appSettings).set({ value: String(val) }).where(eq(s.appSettings.key, key));
          } else {
            await db.insert(s.appSettings).values({ key, value: String(val) });
          }
        }
      }
    );

    logger.info('SETTINGS', 'Updated application settings', { keys: entries.map(([k]) => k) }, requestId);
    res.json({ ok: true });
  });

  return router;
}
