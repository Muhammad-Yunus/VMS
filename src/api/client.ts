import type {
  AccessZoneItem,
  KtpOcrResponse,
  NotificationItem,
  OverviewData,
  PivotResponse,
  RfidCardItem,
  VisitorDetailResponse,
  VisitorsResponse,
} from '../types';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getOverview: () => fetchJson<OverviewData>('/api/overview'),
  getVisitors: (params: { q?: string; filter?: string; page?: number; pageSize?: number }) => {
    const usp = new URLSearchParams();
    if (params.q) usp.set('q', params.q);
    if (params.filter) usp.set('filter', params.filter);
    if (params.page) usp.set('page', String(params.page));
    if (params.pageSize) usp.set('pageSize', String(params.pageSize));
    return fetchJson<VisitorsResponse>(`/api/visitors?${usp.toString()}`);
  },
  getVisitorDetail: (id: string) => fetchJson<VisitorDetailResponse>(`/api/visitors/${encodeURIComponent(id)}`),
  createVisitor: (payload: Record<string, unknown>) =>
    fetchJson<{ visitorId: string; visitId: string; photoUrl: string; ktpImageUrl: string }>(
      '/api/visitors',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  checkoutVisit: (visitId: string) =>
    fetchJson<{ ok: boolean; status: string }>(`/api/visits/${encodeURIComponent(visitId)}/checkout`, {
      method: 'POST',
    }),
  revokeVisit: (visitId: string) =>
    fetchJson<{ ok: boolean; status: string }>(`/api/visits/${encodeURIComponent(visitId)}/revoke`, {
      method: 'POST',
    }),
  extendVisit: (visitId: string, minutes = 60) =>
    fetchJson<{ ok: boolean; validUntil: string; status: string }>(
      `/api/visits/${encodeURIComponent(visitId)}/extend`,
      { method: 'POST', body: JSON.stringify({ minutes }) }
    ),
  getPivot: (params: { rows: string[]; columns: string; values: string[] }) => {
    const usp = new URLSearchParams({
      rows: params.rows.join(','),
      columns: params.columns,
      values: params.values.join(','),
    });
    return fetchJson<PivotResponse>(`/api/analytics/pivot?${usp.toString()}`);
  },
  getZones: () => fetchJson<{ items: AccessZoneItem[] }>('/api/zones'),
  createZone: (payload: Partial<AccessZoneItem>) =>
    fetchJson<AccessZoneItem>('/api/zones', { method: 'POST', body: JSON.stringify(payload) }),
  updateZoneStatus: (id: string, status: 'ONLINE' | 'OFFLINE') =>
    fetchJson<{ ok: boolean }>(`/api/zones/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getRfidCards: () => fetchJson<{ items: RfidCardItem[] }>('/api/rfid-cards'),
  verifyAccess: (payload: { rfidUid?: string; visitorId?: string; zoneId: string; method: string }) =>
    fetchJson<{ result: 'GRANTED' | 'DENIED'; note: string; logId: string; visitorName?: string; zoneName?: string }>(
      '/api/access/verify',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getNotifications: () =>
    fetchJson<{ items: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (id: string) =>
    fetchJson<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    fetchJson<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  scanOverstays: () =>
    fetchJson<{ ok: boolean; transitioned: number }>('/api/notifications/scan-overstay', { method: 'POST' }),
  getSettings: () =>
    fetchJson<{
      settings: Record<string, string>;
      runtime: { dbDialect: string; storage: { mode: string; endpoint: string; bucket: string } };
    }>('/api/settings'),
  updateSettings: (payload: Record<string, string>) =>
    fetchJson<{ ok: boolean }>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  ocrKtp: (imageBase64: string) =>
    fetchJson<KtpOcrResponse>('/api/ocr/ktp', {
      method: 'POST',
      body: JSON.stringify({ imageBase64 }),
    }),
};
