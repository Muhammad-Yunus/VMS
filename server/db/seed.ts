import { count } from 'drizzle-orm';
import { runDb } from '../db/index.ts';
import { encryptNik, hashNik, maskNik } from '../services/crypto.ts';
import {
  generateSeedKtpPng,
  generateSeedPortraitPng,
} from '../storage/objectStorage.ts';

export async function seedDatabaseIfEmpty(): Promise<void> {
  const existingCount = await runDb(
    async (db, s) => {
      const rows = await db.select({ value: count() }).from(s.visitors);
      return Number(rows[0]?.value ?? 0);
    },
    async (db, s) => {
      const rows = await db.select({ value: count() }).from(s.visitors);
      return Number(rows[0]?.value ?? 0);
    }
  );

  if (existingCount > 0) return;

  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const todayAt = (h: number, m = 0, dayOffset = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };

  // 1. Access Zones & Devices across Floors 1-4
  const zoneData = [
    {
      id: 'zone-turnstile-01',
      name: 'Lobby Turnstile 01',
      floorLevel: 1,
      floorLabel: 'Level 1 — Lobby & Reception',
      deviceType: 'TURNSTILE',
      status: 'ONLINE',
      ipAddress: '10.20.1.11',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-turnstile-02',
      name: 'Lobby Turnstile 02',
      floorLevel: 1,
      floorLabel: 'Level 1 — Lobby & Reception',
      deviceType: 'TURNSTILE',
      status: 'ONLINE',
      ipAddress: '10.20.1.12',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-kiosk-ktp',
      name: 'Lobby Kiosk e-KTP',
      floorLevel: 1,
      floorLabel: 'Level 1 — Lobby & Reception',
      deviceType: 'KIOSK',
      status: 'ONLINE',
      ipAddress: '10.20.1.15',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-visitor-lounge',
      name: 'Visitor Lounge',
      floorLevel: 1,
      floorLabel: 'Level 1 — Lobby & Reception',
      deviceType: 'DOOR_READER',
      status: 'ONLINE',
      ipAddress: '10.20.1.18',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-meeting-a',
      name: 'Meeting Room A',
      floorLevel: 2,
      floorLabel: 'Level 2 — Meeting Rooms',
      deviceType: 'DOOR_READER',
      status: 'ONLINE',
      ipAddress: '10.20.2.21',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-meeting-b',
      name: 'Meeting Room B',
      floorLevel: 2,
      floorLabel: 'Level 2 — Meeting Rooms',
      deviceType: 'DOOR_READER',
      status: 'ONLINE',
      ipAddress: '10.20.2.22',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-boardroom',
      name: 'Boardroom L2',
      floorLevel: 2,
      floorLabel: 'Level 2 — Meeting Rooms',
      deviceType: 'FACE_TERMINAL',
      status: 'ONLINE',
      ipAddress: '10.20.2.25',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-server-l3',
      name: 'Server Room L3',
      floorLevel: 3,
      floorLabel: 'Level 3 — Server & R&D Lab',
      deviceType: 'FACE_TERMINAL',
      status: 'ONLINE',
      ipAddress: '10.20.3.31',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-rd-lab',
      name: 'R&D Secure Lab',
      floorLevel: 3,
      floorLabel: 'Level 3 — Server & R&D Lab',
      deviceType: 'FACE_TERMINAL',
      status: 'ONLINE',
      ipAddress: '10.20.3.32',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-it-ops',
      name: 'IT Operations Lab',
      floorLevel: 3,
      floorLabel: 'Level 3 — Server & R&D Lab',
      deviceType: 'DOOR_READER',
      status: 'ONLINE',
      ipAddress: '10.20.3.34',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-exec-suite',
      name: 'Exec Boardroom L4',
      floorLevel: 4,
      floorLabel: 'Level 4 — Executive Suites & Offices',
      deviceType: 'FACE_TERMINAL',
      status: 'ONLINE',
      ipAddress: '10.20.4.41',
      lastHeartbeat: iso(now),
    },
    {
      id: 'zone-floor4-east',
      name: 'Floor 4 East Wing',
      floorLevel: 4,
      floorLabel: 'Level 4 — Executive Suites & Offices',
      deviceType: 'DOOR_READER',
      status: 'OFFLINE',
      ipAddress: '10.20.4.44',
      lastHeartbeat: todayAt(7, 15),
    },
  ];

  // 2. RFID Cards
  const rfidData = [
    { uid: '04:A2:8C:1E', label: 'Visitor Pass #01', status: 'ASSIGNED' },
    { uid: '1A:C3:99:4D', label: 'Visitor Pass #02', status: 'ASSIGNED' },
    { uid: '5B:88:E2:0F', label: 'Visitor Pass #03', status: 'ASSIGNED' },
    { uid: '9E:2D:71:BC', label: 'Visitor Pass #04', status: 'AVAILABLE' },
    { uid: '2D:F4:8A:33', label: 'Visitor Pass #05', status: 'ASSIGNED' },
    { uid: '4F:92:B5:12', label: 'Visitor Pass #06', status: 'ASSIGNED' },
    { uid: '7C:3E:04:8A', label: 'Visitor Pass #07', status: 'AVAILABLE' },
    { uid: '8A:1B:5E:2C', label: 'Visitor Pass #08', status: 'ASSIGNED' },
    { uid: 'A4:9B:C1:23', label: 'Visitor Pass #09', status: 'ASSIGNED' },
    { uid: 'B2:7A:D4:56', label: 'Visitor Pass #10', status: 'ASSIGNED' },
    { uid: 'F8:3C:E1:12', label: 'Visitor Pass #11', status: 'ASSIGNED' },
    { uid: 'C3:4D:99:8A', label: 'Visitor Pass #12', status: 'ASSIGNED' },
    { uid: 'D1:5E:77:01', label: 'Visitor Pass #13', status: 'AVAILABLE' },
    { uid: 'E2:6F:88:02', label: 'Visitor Pass #14', status: 'AVAILABLE' },
    { uid: 'F3:70:99:03', label: 'Visitor Pass #15', status: 'AVAILABLE' },
    { uid: '09:81:AA:04', label: 'Visitor Pass #16', status: 'AVAILABLE' },
    { uid: '1B:92:BB:05', label: 'Visitor Pass #17', status: 'AVAILABLE' },
    { uid: '2C:A3:CC:06', label: 'Visitor Pass #18', status: 'AVAILABLE' },
  ];

  // 3. Seeded Visitors with realistic Indonesian identities
  const seedVisitors = [
    {
      id: 'vis-budi-santoso',
      nik: '3171051405904002',
      fullName: 'Budi Santoso',
      birthPlaceDate: 'Jakarta, 14-05-1990',
      address: 'Jl. Kemang Raya No. 42, Jakarta Selatan',
      company: 'PT Tech Nusantara',
      phone: '+62 812-3456-7890',
      variant: 'male' as const,
      bgTint: '#E0E7FF',
      suitColor: '#334155',
      rfidUid: '04:A2:8C:1E',
      hostName: 'Pak Hendra — IT Infrastructure',
      purpose: 'Vendor',
      visitStatus: 'INSIDE',
      validFrom: todayAt(8, 30),
      validUntil: todayAt(23, 30),
      checkedInAt: todayAt(8, 58),
      checkedOutAt: null as string | null,
      zones: ['zone-turnstile-01', 'zone-turnstile-02', 'zone-server-l3', 'zone-it-ops'],
    },
    {
      id: 'vis-arya-saputra',
      nik: '3171022108880045',
      fullName: 'Arya Saputra',
      birthPlaceDate: 'Bandung, 21-08-1988',
      address: 'Jl. Dago Pakar Barat No. 18, Bandung',
      company: 'PT Telkom Indonesia',
      phone: '+62 811-2234-5501',
      variant: 'male' as const,
      bgTint: '#EDE9FE',
      suitColor: '#1E293B',
      rfidUid: 'A4:9B:C1:23',
      hostName: 'Ibu Rina — Enterprise Ops',
      purpose: 'Business',
      visitStatus: 'INSIDE',
      validFrom: todayAt(8, 0),
      validUntil: todayAt(23, 0),
      checkedInAt: todayAt(8, 42),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-meeting-b', 'zone-exec-suite'],
    },
    {
      id: 'vis-siti-rahmawati',
      nik: '3273045609920012',
      fullName: 'Siti Rahmawati',
      birthPlaceDate: 'Surabaya, 16-09-1992',
      address: 'Jl. Dharmawangsa No. 9, Surabaya',
      company: 'Gojek Tokopedia',
      phone: '+62 813-9901-1204',
      variant: 'female' as const,
      bgTint: '#FCE7F3',
      suitColor: '#312E81',
      rfidUid: '1A:C3:99:4D',
      hostName: 'Pak Dimas — Product Strategy',
      purpose: 'Business',
      visitStatus: 'INSIDE',
      validFrom: todayAt(9, 0),
      validUntil: todayAt(22, 0),
      checkedInAt: todayAt(9, 15),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-boardroom', 'zone-exec-suite'],
    },
    {
      id: 'vis-budi-hartono',
      nik: '3174081103850089',
      fullName: 'Budi Hartono',
      birthPlaceDate: 'Semarang, 11-03-1985',
      address: 'Jl. Menteng Dalam No. 11, Jakarta Pusat',
      company: 'Bank Mandiri',
      phone: '+62 812-8877-6655',
      variant: 'male' as const,
      bgTint: '#DBEAFE',
      suitColor: '#1E3A8A',
      rfidUid: '5B:88:E2:0F',
      hostName: 'Pak Agung — Security Compliance',
      purpose: 'Vendor',
      visitStatus: 'OVERSTAY',
      validFrom: todayAt(7, 30),
      validUntil: new Date(now.getTime() - 42 * 60000).toISOString(),
      checkedInAt: todayAt(7, 48),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-server-l3'],
    },
    {
      id: 'vis-dewi-lestari',
      nik: '3578104811940056',
      fullName: 'Dewi Lestari',
      birthPlaceDate: 'Yogyakarta, 08-11-1994',
      address: 'Jl. Kaliurang Km 5, Sleman',
      company: 'Indofood CBP',
      phone: '+62 815-7741-9023',
      variant: 'female' as const,
      bgTint: '#E0F2FE',
      suitColor: '#374151',
      rfidUid: '9E:2D:71:BC',
      hostName: 'Ibu Maya — Procurement',
      purpose: 'Business',
      visitStatus: 'CHECKED_OUT',
      validFrom: todayAt(8, 0),
      validUntil: todayAt(12, 0),
      checkedInAt: todayAt(8, 15),
      checkedOutAt: todayAt(11, 52),
      zones: ['zone-turnstile-01', 'zone-meeting-a'],
    },
    {
      id: 'vis-reza-mahendra',
      nik: '3175031907910023',
      fullName: 'Reza Mahendra',
      birthPlaceDate: 'Jakarta, 19-07-1991',
      address: 'Jl. Tebet Barat Dalam No. 5, Jakarta Selatan',
      company: 'Shopee Indonesia',
      phone: '+62 817-6543-2109',
      variant: 'male' as const,
      bgTint: '#FEF3C7',
      suitColor: '#1F2937',
      rfidUid: '2D:F4:8A:33',
      hostName: 'Pak Fajar — R&D Engineering',
      purpose: 'Interview',
      visitStatus: 'INSIDE',
      validFrom: todayAt(9, 30),
      validUntil: todayAt(23, 0),
      checkedInAt: todayAt(9, 44),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-rd-lab'],
    },
    {
      id: 'vis-amalia-putri',
      nik: '3276026402930078',
      fullName: 'Amalia Putri',
      birthPlaceDate: 'Bogor, 24-02-1993',
      address: 'Jl. Pajajaran Indah No. 27, Bogor',
      company: 'Pertamina',
      phone: '+62 818-2345-6712',
      variant: 'female' as const,
      bgTint: '#D1FAE5',
      suitColor: '#0F172A',
      rfidUid: '4F:92:B5:12',
      hostName: 'Ibu Sari — Corporate Affairs',
      purpose: 'Guest',
      visitStatus: 'INSIDE',
      validFrom: todayAt(10, 0),
      validUntil: todayAt(22, 30),
      checkedInAt: todayAt(10, 12),
      checkedOutAt: null,
      zones: ['zone-turnstile-02', 'zone-meeting-a', 'zone-meeting-b'],
    },
    {
      id: 'vis-hendra-wijaya',
      nik: '3173090512870090',
      fullName: 'Hendra Wijaya',
      birthPlaceDate: 'Medan, 05-12-1987',
      address: 'Jl. Pluit Karang No. 88, Jakarta Utara',
      company: 'Traveloka',
      phone: '+62 812-3399-4488',
      variant: 'male' as const,
      bgTint: '#E5E7EB',
      suitColor: '#1E293B',
      rfidUid: '7C:3E:04:8A',
      hostName: 'Pak Yoga — Cloud Platform',
      purpose: 'Business',
      visitStatus: 'CHECKED_OUT',
      validFrom: todayAt(8, 30),
      validUntil: todayAt(13, 0),
      checkedInAt: todayAt(8, 40),
      checkedOutAt: todayAt(12, 48),
      zones: ['zone-turnstile-01', 'zone-boardroom'],
    },
    {
      id: 'vis-fitri-handayani',
      nik: '3172065004950011',
      fullName: 'Fitri Handayani',
      birthPlaceDate: 'Bekasi, 10-04-1995',
      address: 'Jl. Boulevard Barat No. 14, Jakarta Utara',
      company: 'BCA',
      phone: '+62 813-5566-7788',
      variant: 'female' as const,
      bgTint: '#EDE9FE',
      suitColor: '#334155',
      rfidUid: '8A:1B:5E:2C',
      hostName: 'Pak Kevin — Executive Office',
      purpose: 'Business',
      visitStatus: 'INSIDE',
      validFrom: todayAt(9, 0),
      validUntil: todayAt(23, 0),
      checkedInAt: todayAt(9, 10),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-exec-suite'],
    },
    {
      id: 'vis-ahmad-ridwan',
      nik: '3273011206890044',
      fullName: 'Ahmad Ridwan',
      birthPlaceDate: 'Bandung, 12-06-1989',
      address: 'Jl. Asia Afrika No. 64, Bandung',
      company: 'Telkomsel',
      phone: '+62 811-7788-9900',
      variant: 'male' as const,
      bgTint: '#E0E7FF',
      suitColor: '#1E293B',
      rfidUid: 'B2:7A:D4:56',
      hostName: 'Pak Andi — Network Security',
      purpose: 'Maintenance',
      visitStatus: 'OVERSTAY',
      validFrom: todayAt(7, 0),
      validUntil: new Date(now.getTime() - 25 * 60000).toISOString(),
      checkedInAt: todayAt(7, 15),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-exec-suite', 'zone-server-l3'],
    },
    {
      id: 'vis-michael-tan',
      nik: '3171040901920071',
      fullName: 'Michael Tan',
      birthPlaceDate: 'Jakarta, 09-01-1992',
      address: 'Jl. Pantai Indah Selatan No. 3, Jakarta Utara',
      company: 'Deloitte Indonesia',
      phone: '+62 816-2233-4455',
      variant: 'male' as const,
      bgTint: '#FEE2E2',
      suitColor: '#374151',
      rfidUid: 'F8:3C:E1:12',
      hostName: 'Ibu Nadia — Finance Audit',
      purpose: 'Business',
      visitStatus: 'INSIDE',
      validFrom: todayAt(9, 0),
      validUntil: todayAt(21, 0),
      checkedInAt: todayAt(9, 20),
      checkedOutAt: null,
      zones: ['zone-turnstile-02', 'zone-meeting-b'],
    },
    {
      id: 'vis-rizky-pratama',
      nik: '3578022803930062',
      fullName: 'Rizky Pratama',
      birthPlaceDate: 'Malang, 28-03-1993',
      address: 'Jl. Veteran No. 19, Malang',
      company: 'Bukalapak',
      phone: '+62 819-3344-5566',
      variant: 'male' as const,
      bgTint: '#DCFCE7',
      suitColor: '#1E3A8A',
      rfidUid: 'C3:4D:99:8A',
      hostName: 'Pak Bagus — Infrastructure',
      purpose: 'Vendor',
      visitStatus: 'INSIDE',
      validFrom: todayAt(9, 0),
      validUntil: todayAt(22, 0),
      checkedInAt: todayAt(9, 25),
      checkedOutAt: null,
      zones: ['zone-turnstile-01', 'zone-it-ops', 'zone-server-l3'],
    },
  ];

  // Generate object-storage PNG portraits & e-KTPs for all seeded visitors
  const visitorRows: Array<{
    id: string;
    nikHash: string;
    nikMasked: string;
    nikEncrypted: string;
    fullName: string;
    birthPlaceDate: string;
    address: string;
    company: string;
    phone: string;
    photoKey: string;
    ktpImageKey: string;
    faceEnrolled: boolean;
    createdAt: string;
  }> = [];
  const visitRows: Array<{
    id: string;
    visitorId: string;
    rfidUid: string;
    hostName: string;
    purpose: string;
    validFrom: string;
    validUntil: string;
    checkedInAt: string | null;
    checkedOutAt: string | null;
    status: string;
  }> = [];
  const visitZoneRows: Array<{
    id: string;
    visitId: string;
    zoneId: string;
  }> = [];

  for (const v of seedVisitors) {
    const photoKey = `${v.id}-portrait.png`;
    const ktpImageKey = `${v.id}-ktp.png`;

    await generateSeedPortraitPng(photoKey, v.fullName, v.variant, v.bgTint, v.suitColor);
    await generateSeedKtpPng(ktpImageKey, {
      nik: v.nik,
      fullName: v.fullName,
      birthPlaceDate: v.birthPlaceDate,
      address: v.address,
    });

    visitorRows.push({
      id: v.id,
      nikHash: hashNik(v.nik),
      nikMasked: maskNik(v.nik),
      nikEncrypted: encryptNik(v.nik),
      fullName: v.fullName,
      birthPlaceDate: v.birthPlaceDate,
      address: v.address,
      company: v.company,
      phone: v.phone,
      photoKey,
      ktpImageKey,
      faceEnrolled: true,
      createdAt: todayAt(8, 0),
    });

    const visitId = `visit-${v.id}`;
    visitRows.push({
      id: visitId,
      visitorId: v.id,
      rfidUid: v.rfidUid,
      hostName: v.hostName,
      purpose: v.purpose,
      validFrom: v.validFrom,
      validUntil: v.validUntil,
      checkedInAt: v.checkedInAt,
      checkedOutAt: v.checkedOutAt,
      status: v.visitStatus,
    });

    for (const zId of v.zones) {
      visitZoneRows.push({
        id: `vaz-${visitId}-${zId}`,
        visitId,
        zoneId: zId,
      });
    }
  }

  // 4. Rich Access Logs across Mon-Fri (last 5 days) and today's 08:00-18:00 hourly slots
  const logRows: Array<{
    id: string;
    visitId: string;
    zoneId: string;
    method: string;
    result: string;
    timestamp: string;
    durationMin: number;
    note: string;
  }> = [];

  const methods = ['FACE_RECOG', 'RFID_CARD', 'FACE_RECOG', 'RFID_CARD', 'MANUAL_KTP'];
  const allZoneIds = zoneData.map((z) => z.id);
  let logSeq = 1;

  // Historical logs across past 4 days + today so Pivot Grid has 5 daily columns with varied realistic volume
  for (let dayOffset = -4; dayOffset <= 0; dayOffset++) {
    const entriesForDay = dayOffset === 0 ? 22 : 16;
    for (let i = 0; i < entriesForDay; i++) {
      const v = seedVisitors[(i + Math.abs(dayOffset) * 3) % seedVisitors.length];
      const hour = 8 + (i % 11); // 08..18
      const min = (i * 11) % 55;
      const zoneId = allZoneIds[(i + Math.abs(dayOffset)) % allZoneIds.length];
      const method = methods[(i + Math.abs(dayOffset)) % methods.length];
      const isDenied =
        (v.id === 'vis-michael-tan' && dayOffset === 0 && i === 4) ||
        (i === 13 && dayOffset % 2 === 0);
      logRows.push({
        id: `log-hist-${logSeq++}`,
        visitId: `visit-${v.id}`,
        zoneId,
        method,
        result: isDenied ? 'DENIED' : 'GRANTED',
        timestamp: todayAt(hour, min, dayOffset),
        durationMin: 25 + ((i * 13 + Math.abs(dayOffset) * 7) % 45),
        note: isDenied ? 'Zone outside assigned clearance' : 'Verified entry check',
      });
    }
  }

  // Specific Budi Santoso logs matching mockup detail timeline
  logRows.push(
    {
      id: 'log-budi-01',
      visitId: 'visit-vis-budi-santoso',
      zoneId: 'zone-turnstile-02',
      method: 'RFID_CARD',
      result: 'GRANTED',
      timestamp: todayAt(8, 58),
      durationMin: 42,
      note: 'Lobby Gate 2 Entry',
    },
    {
      id: 'log-budi-02',
      visitId: 'visit-vis-budi-santoso',
      zoneId: 'zone-server-l3',
      method: 'FACE_RECOG',
      result: 'GRANTED',
      timestamp: todayAt(9, 2),
      durationMin: 58,
      note: 'Server Room L3 Biometric Match',
    }
  );

  // 5. Initial Notifications for the 2 overstay examples + 1 denied alert
  const notificationRows = [
    {
      id: 'notif-overstay-1',
      type: 'OVERSTAY',
      visitId: 'visit-vis-budi-hartono',
      message:
        'Overstay Alert: Budi Hartono (RFID: 5B:88:E2:0F) exceeded visit time at Server Room L3 by 42 mins.',
      isRead: false,
      createdAt: new Date(now.getTime() - 12 * 60000).toISOString(),
    },
    {
      id: 'notif-overstay-2',
      type: 'OVERSTAY',
      visitId: 'visit-vis-ahmad-ridwan',
      message:
        'Overstay Alert: Ahmad Ridwan (RFID: B2:7A:D4:56) exceeded visit time at Exec Boardroom L4 by 25 mins.',
      isRead: false,
      createdAt: new Date(now.getTime() - 5 * 60000).toISOString(),
    },
    {
      id: 'notif-denied-1',
      type: 'ACCESS_DENIED',
      visitId: 'visit-vis-michael-tan',
      message:
        'Access Denied: Michael Tan (RFID: F8:3C:E1:12) attempted unauthorized entry at Server Room L3.',
      isRead: false,
      createdAt: todayAt(9, 31),
    },
  ];

  const defaultSettings = [
    { key: 'organizationName', value: 'VMS Gate HQ — Menara Nusantara' },
    { key: 'overstayCheckSeconds', value: '30' },
    { key: 'defaultVisitHours', value: '4' },
    { key: 'autoRevokeOnOverstayMinutes', value: '120' },
  ];

  await runDb(
    async (db, s) => {
      db.insert(s.accessZones).values(zoneData).run();
      db.insert(s.rfidCards).values(rfidData).run();
      db.insert(s.visitors).values(visitorRows).run();
      db.insert(s.visits).values(visitRows).run();
      db.insert(s.visitAccessZones).values(visitZoneRows).run();
      db.insert(s.accessLogs).values(logRows).run();
      db.insert(s.notifications).values(notificationRows).run();
      db.insert(s.appSettings).values(defaultSettings).run();
    },
    async (db, s) => {
      await db.insert(s.accessZones).values(zoneData);
      await db.insert(s.rfidCards).values(rfidData);
      await db.insert(s.visitors).values(visitorRows);
      await db.insert(s.visits).values(visitRows);
      await db.insert(s.visitAccessZones).values(visitZoneRows);
      await db.insert(s.accessLogs).values(logRows);
      await db.insert(s.notifications).values(notificationRows);
      await db.insert(s.appSettings).values(defaultSettings);
    }
  );
}
