import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const visitors = sqliteTable('visitors', {
  id: text('id').primaryKey(),
  nikHash: text('nik_hash').notNull().unique(),
  nikMasked: text('nik_masked').notNull(),
  nikEncrypted: text('nik_encrypted').notNull(),
  fullName: text('full_name').notNull(),
  birthPlaceDate: text('birth_place_date').notNull().default(''),
  address: text('address').notNull().default(''),
  company: text('company').notNull(),
  phone: text('phone').notNull(),
  photoKey: text('photo_key').notNull(),
  ktpImageKey: text('ktp_image_key').notNull(),
  faceEnrolled: integer('face_enrolled', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const rfidCards = sqliteTable('rfid_cards', {
  uid: text('uid').primaryKey(),
  label: text('label').notNull(),
  status: text('status').notNull(), // 'AVAILABLE' | 'ASSIGNED' | 'LOST'
});

export const accessZones = sqliteTable('access_zones', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  floorLevel: integer('floor_level').notNull(),
  floorLabel: text('floor_label').notNull(),
  deviceType: text('device_type').notNull(), // 'TURNSTILE' | 'DOOR_READER' | 'FACE_TERMINAL' | 'KIOSK'
  status: text('status').notNull(), // 'ONLINE' | 'OFFLINE'
  ipAddress: text('ip_address').notNull().default('10.20.1.10'),
  lastHeartbeat: text('last_heartbeat').notNull(),
});

export const visits = sqliteTable('visits', {
  id: text('id').primaryKey(),
  visitorId: text('visitor_id').notNull().references(() => visitors.id),
  rfidUid: text('rfid_uid').notNull().references(() => rfidCards.uid),
  hostName: text('host_name').notNull(),
  purpose: text('purpose').notNull(),
  validFrom: text('valid_from').notNull(),
  validUntil: text('valid_until').notNull(),
  checkedInAt: text('checked_in_at'),
  checkedOutAt: text('checked_out_at'),
  status: text('status').notNull(), // 'SCHEDULED' | 'INSIDE' | 'OVERSTAY' | 'CHECKED_OUT' | 'REVOKED'
});

export const visitAccessZones = sqliteTable('visit_access_zones', {
  id: text('id').primaryKey(),
  visitId: text('visit_id').notNull().references(() => visits.id),
  zoneId: text('zone_id').notNull().references(() => accessZones.id),
});

export const accessLogs = sqliteTable('access_logs', {
  id: text('id').primaryKey(),
  visitId: text('visit_id').notNull().references(() => visits.id),
  zoneId: text('zone_id').notNull().references(() => accessZones.id),
  method: text('method').notNull(), // 'FACE_RECOG' | 'RFID_CARD' | 'MANUAL_KTP'
  result: text('result').notNull(), // 'GRANTED' | 'DENIED'
  timestamp: text('timestamp').notNull(),
  durationMin: integer('duration_min').notNull().default(30),
  note: text('note').notNull().default(''),
});

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  type: text('type').notNull(), // 'OVERSTAY' | 'ACCESS_DENIED'
  visitId: text('visit_id').notNull().references(() => visits.id),
  message: text('message').notNull(),
  isRead: integer('is_read', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
