import { boolean, integer, pgTable, text } from 'drizzle-orm/pg-core';

export const visitors = pgTable('visitors', {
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
  faceEnrolled: boolean('face_enrolled').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const rfidCards = pgTable('rfid_cards', {
  uid: text('uid').primaryKey(),
  label: text('label').notNull(),
  status: text('status').notNull(),
});

export const accessZones = pgTable('access_zones', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  floorLevel: integer('floor_level').notNull(),
  floorLabel: text('floor_label').notNull(),
  deviceType: text('device_type').notNull(),
  status: text('status').notNull(),
  ipAddress: text('ip_address').notNull().default('10.20.1.10'),
  lastHeartbeat: text('last_heartbeat').notNull(),
});

export const visits = pgTable('visits', {
  id: text('id').primaryKey(),
  visitorId: text('visitor_id').notNull().references(() => visitors.id),
  rfidUid: text('rfid_uid').notNull().references(() => rfidCards.uid),
  hostName: text('host_name').notNull(),
  purpose: text('purpose').notNull(),
  validFrom: text('valid_from').notNull(),
  validUntil: text('valid_until').notNull(),
  checkedInAt: text('checked_in_at'),
  checkedOutAt: text('checked_out_at'),
  status: text('status').notNull(),
});

export const visitAccessZones = pgTable('visit_access_zones', {
  id: text('id').primaryKey(),
  visitId: text('visit_id').notNull().references(() => visits.id),
  zoneId: text('zone_id').notNull().references(() => accessZones.id),
});

export const accessLogs = pgTable('access_logs', {
  id: text('id').primaryKey(),
  visitId: text('visit_id').notNull().references(() => visits.id),
  zoneId: text('zone_id').notNull().references(() => accessZones.id),
  method: text('method').notNull(),
  result: text('result').notNull(),
  timestamp: text('timestamp').notNull(),
  durationMin: integer('duration_min').notNull().default(30),
  note: text('note').notNull().default(''),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  visitId: text('visit_id').notNull().references(() => visits.id),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
