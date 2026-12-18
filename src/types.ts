export type NavTab = 'overview' | 'visitors' | 'visit-logs' | 'access-zones' | 'devices' | 'settings';

export type VisitStatus = 'SCHEDULED' | 'INSIDE' | 'OVERSTAY' | 'CHECKED_OUT' | 'REVOKED';

export interface OverviewData {
  kpis: {
    activeVisitors: { value: number; delta: string; positive: boolean };
    turnstileEntries: { value: number; delta: string; positive: boolean };
    deniedAlerts: { value: number; delta: string; positive: boolean };
    activeRfidCards: { value: number; delta: string; positive: boolean };
  };
  hourlyTraffic: Array<{ hour: string; entries: number; denied: number }>;
  methodSplit: {
    total: number;
    items: Array<{
      key: string;
      name: string;
      value: number;
      pct: number;
      color: string;
    }>;
  };
  recentLogs: Array<{
    id: string;
    visitorId: string;
    visitorName: string;
    nikMasked: string;
    cardUid: string;
    eligibleZone: string;
    zoneName: string;
    method: string;
    time: string;
    timestamp: string;
    status: string;
    result: 'GRANTED' | 'DENIED';
  }>;
  deviceHealth: Array<{
    id: string;
    name: string;
    floorLabel: string;
    deviceType: string;
    status: 'ONLINE' | 'OFFLINE';
  }>;
}

export interface VisitorListItem {
  id: string;
  fullName: string;
  company: string;
  nikMasked: string;
  phone: string;
  photoUrl: string;
  ktpImageUrl: string;
  ktpMapped: boolean;
  faceEnrolled: boolean;
  visitId: string | null;
  rfidUid: string;
  hostName: string;
  purpose: string;
  status: VisitStatus;
  validFrom: string;
  validUntil: string;
  clearanceZones: string[];
}

export interface VisitorsResponse {
  items: VisitorListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  counts: {
    all: number;
    inside: number;
    overstay: number;
    checked_out: number;
    ktp_verified: number;
  };
}

export interface AccessZoneItem {
  id: string;
  name: string;
  floorLevel: number;
  floorLabel: string;
  deviceType: 'TURNSTILE' | 'DOOR_READER' | 'FACE_TERMINAL' | 'KIOSK';
  status: 'ONLINE' | 'OFFLINE';
  ipAddress: string;
  lastHeartbeat: string;
}

export interface VisitorDetailResponse {
  visitor: {
    id: string;
    fullName: string;
    nikMasked: string;
    birthPlaceDate: string;
    address: string;
    company: string;
    phone: string;
    photoUrl: string;
    ktpImageUrl: string;
    faceEnrolled: boolean;
    createdAt: string;
    registrationTime: string;
  };
  activeVisit: {
    id: string;
    visitorId: string;
    rfidUid: string;
    hostName: string;
    purpose: string;
    validFrom: string;
    validUntil: string;
    checkedInAt: string | null;
    checkedOutAt: string | null;
    status: VisitStatus;
    eligibleZones: AccessZoneItem[];
    validFromLabel: string;
    validUntilLabel: string;
  } | null;
  logs: Array<{
    id: string;
    visitId: string;
    zoneId: string;
    deviceRoom: string;
    method: string;
    result: 'GRANTED' | 'DENIED';
    timestamp: string;
    timeLabel: string;
    note: string;
  }>;
}

export interface PivotCellValue {
  visits: number;
  avgDuration: number;
  overstay: number;
}

export interface PivotChildRow {
  key: string;
  label: string;
  cells: Record<string, PivotCellValue>;
  summary: PivotCellValue;
}

export interface PivotParentRow extends PivotChildRow {
  children: PivotChildRow[];
}

export interface PivotResponse {
  config: {
    rows: string[];
    columns: string;
    values: string[];
  };
  columns: Array<{ key: string; label: string }>;
  rows: PivotParentRow[];
  grandTotal: {
    label: string;
    cells: Record<string, PivotCellValue>;
    summary: PivotCellValue;
  };
  sidebar: {
    summaryStats: {
      activeRfid: number;
      faceRecogHits: number;
      validKtpPct: string;
    };
    purposeDistribution: Array<{
      purpose: string;
      count: number;
      color: string;
    }>;
  };
}

export interface NotificationItem {
  id: string;
  type: 'OVERSTAY' | 'ACCESS_DENIED';
  visitId: string;
  visitorId: string;
  visitorName: string;
  rfidUid: string;
  visitStatus: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface RfidCardItem {
  uid: string;
  label: string;
  status: 'AVAILABLE' | 'ASSIGNED' | 'LOST';
}

export interface KtpOcrResponse {
  nik: string;
  nikValid?: boolean;
  isValidKtp?: boolean;
  fullName: string;
  birthPlaceDate: string;
  address: string;
  rtRw: string;
  kelDesa: string;
  kecamatan: string;
  confidence: number;
  warnings?: string[];
  passUsed?: string;
  rawText: string;
  ktpImageKey: string;
}
