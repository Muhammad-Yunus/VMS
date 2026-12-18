import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { runDb } from '../db/index.ts';
import { logger } from './logger.ts';
import { broadcastEvent } from './realtime.ts';

let schedulerHandle: NodeJS.Timeout | null = null;

export async function scanOverstayVisits(): Promise<number> {
  const start = Date.now();
  const now = new Date();
  const nowIso = now.toISOString();

  const insideList = await runDb(
    async (db, s) =>
      db
        .select({
          visitId: s.visits.id,
          visitorId: s.visits.visitorId,
          rfidUid: s.visits.rfidUid,
          validUntil: s.visits.validUntil,
          fullName: s.visitors.fullName,
        })
        .from(s.visits)
        .innerJoin(s.visitors, eq(s.visits.visitorId, s.visitors.id))
        .where(eq(s.visits.status, 'INSIDE')),
    async (db, s) =>
      db
        .select({
          visitId: s.visits.id,
          visitorId: s.visits.visitorId,
          rfidUid: s.visits.rfidUid,
          validUntil: s.visits.validUntil,
          fullName: s.visitors.fullName,
        })
        .from(s.visits)
        .innerJoin(s.visitors, eq(s.visits.visitorId, s.visitors.id))
        .where(eq(s.visits.status, 'INSIDE'))
  );

  const expiredVisits = insideList.filter((v) => new Date(v.validUntil).getTime() < now.getTime());
  let transitioned = 0;

  for (const v of expiredVisits) {
    const overdueMins = Math.max(1, Math.round((now.getTime() - new Date(v.validUntil).getTime()) / 60000));

    const zoneName = await runDb(
      async (db, s) => {
        const rows = await db
          .select({ name: s.accessZones.name })
          .from(s.visitAccessZones)
          .innerJoin(s.accessZones, eq(s.visitAccessZones.zoneId, s.accessZones.id))
          .where(eq(s.visitAccessZones.visitId, v.visitId));
        return rows[0]?.name || 'Building Premise';
      },
      async (db, s) => {
        const rows = await db
          .select({ name: s.accessZones.name })
          .from(s.visitAccessZones)
          .innerJoin(s.accessZones, eq(s.visitAccessZones.zoneId, s.accessZones.id))
          .where(eq(s.visitAccessZones.visitId, v.visitId));
        return rows[0]?.name || 'Building Premise';
      }
    );

    const notifId = `notif-${crypto.randomUUID()}`;
    const message = `Overstay Alert: ${v.fullName} (RFID: ${v.rfidUid}) exceeded visit time at ${zoneName} by ${overdueMins} mins.`;

    await runDb(
      async (db, s) => {
        db.update(s.visits)
          .set({ status: 'OVERSTAY' })
          .where(and(eq(s.visits.id, v.visitId), eq(s.visits.status, 'INSIDE')))
          .run();
        db.insert(s.notifications)
          .values({
            id: notifId,
            type: 'OVERSTAY',
            visitId: v.visitId,
            message,
            isRead: false,
            createdAt: nowIso,
          })
          .run();
      },
      async (db, s) => {
        await db
          .update(s.visits)
          .set({ status: 'OVERSTAY' })
          .where(and(eq(s.visits.id, v.visitId), eq(s.visits.status, 'INSIDE')));
        await db.insert(s.notifications).values({
          id: notifId,
          type: 'OVERSTAY',
          visitId: v.visitId,
          message,
          isRead: false,
          createdAt: nowIso,
        });
      }
    );

    logger.warn('SCHEDULER', 'Transitioned active visit to OVERSTAY', {
      visitId: v.visitId,
      visitorName: v.fullName,
      rfidUid: v.rfidUid,
      overdueMins,
      zoneName,
    });

    broadcastEvent('OVERSTAY_ALERT', {
      notification: {
        id: notifId,
        type: 'OVERSTAY',
        visitId: v.visitId,
        visitorId: v.visitorId,
        visitorName: v.fullName,
        rfidUid: v.rfidUid,
        zoneName,
        overdueMins,
        message,
        isRead: false,
        createdAt: nowIso,
      },
    });
    transitioned++;
  }

  logger.info('SCHEDULER', 'Overstay scan cycle completed', {
    checkedInsideCount: insideList.length,
    transitionedCount: transitioned,
    durationMs: Date.now() - start,
  });

  return transitioned;
}

export function startOverstayScheduler(intervalMs = 30_000): void {
  if (schedulerHandle) clearInterval(schedulerHandle);
  logger.info('SCHEDULER', 'Starting background overstay scheduler', { intervalMs });

  setTimeout(() => {
    scanOverstayVisits().catch((err) => logger.error('SCHEDULER', 'Initial overstay scan failed', err));
  }, 5000);

  schedulerHandle = setInterval(() => {
    scanOverstayVisits().catch((err) => logger.error('SCHEDULER', 'Periodic overstay scan failed', err));
  }, intervalMs);
}
