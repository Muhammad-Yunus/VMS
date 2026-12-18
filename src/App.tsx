import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  FluentProvider,
  Toast,
  ToastBody,
  Toaster,
  ToastTitle,
  useToastController,
} from '@fluentui/react-components';
import { api } from './api/client';
import { AddVisitorModal } from './components/AddVisitorModal';
import { AppShell } from './components/AppShell';
import { AccessZonesPage } from './pages/AccessZonesPage';
import { DevicesPage } from './pages/DevicesPage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { VisitLogsPivotPage } from './pages/VisitLogsPivotPage';
import { VisitorDetailPage } from './pages/VisitorDetailPage';
import { VisitorsPage } from './pages/VisitorsPage';
import { vmsLightTheme } from './theme';
import type {
  AccessZoneItem,
  NavTab,
  NotificationItem,
  OverviewData,
  RfidCardItem,
  VisitorDetailResponse,
  VisitorsResponse,
} from './types';

function parseRouteFromPath(pathname: string): { tab: NavTab; visitorId: string | null } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/visitors/')) {
    const id = decodeURIComponent(clean.slice('/visitors/'.length));
    return { tab: 'visitors', visitorId: id || null };
  }
  if (clean === '/visitors') return { tab: 'visitors', visitorId: null };
  if (clean === '/visit-logs') return { tab: 'visit-logs', visitorId: null };
  if (clean === '/access-zones') return { tab: 'access-zones', visitorId: null };
  if (clean === '/devices') return { tab: 'devices', visitorId: null };
  if (clean === '/settings') return { tab: 'settings', visitorId: null };
  return { tab: 'overview', visitorId: null };
}

function buildPathForRoute(tab: NavTab, visitorId: string | null): string {
  if (tab === 'visitors' && visitorId) return `/visitors/${encodeURIComponent(visitorId)}`;
  if (tab === 'overview') return '/';
  return `/${tab}`;
}

function VmsGateApp() {
  const toasterId = useId();
  const { dispatchToast } = useToastController(toasterId);

  const initialRoute = parseRouteFromPath(window.location.pathname);
  const [activeTab, setActiveTab] = useState<NavTab>(initialRoute.tab);
  const [selectedVisitorId, setSelectedVisitorId] = useState<string | null>(initialRoute.visitorId);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const [visitorsData, setVisitorsData] = useState<VisitorsResponse | null>(null);
  const [visitorsLoading, setVisitorsLoading] = useState(false);
  const [visitorQuery, setVisitorQuery] = useState('');
  const [visitorFilter, setVisitorFilter] = useState('all');
  const [visitorPage, setVisitorPage] = useState(1);

  const [visitorDetail, setVisitorDetail] = useState<VisitorDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [zones, setZones] = useState<AccessZoneItem[]>([]);
  const [rfidCards, setRfidCards] = useState<RfidCardItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [addModalOpen, setAddModalOpen] = useState(false);

  const navigate = useCallback((tab: NavTab, visitorId: string | null = null) => {
    setActiveTab(tab);
    setSelectedVisitorId(visitorId);
    const nextPath = buildPathForRoute(tab, visitorId);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      const r = parseRouteFromPath(window.location.pathname);
      setActiveTab(r.tab);
      setSelectedVisitorId(r.visitorId);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await api.getOverview();
      setOverview(data);
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadVisitors = useCallback(async () => {
    setVisitorsLoading(true);
    try {
      const data = await api.getVisitors({
        q: visitorQuery,
        filter: visitorFilter,
        page: visitorPage,
        pageSize: 8,
      });
      setVisitorsData(data);
    } finally {
      setVisitorsLoading(false);
    }
  }, [visitorQuery, visitorFilter, visitorPage]);

  const loadZonesAndCards = useCallback(async () => {
    const [zRes, cRes] = await Promise.all([api.getZones(), api.getRfidCards()]);
    setZones(zRes.items);
    setRfidCards(cRes.items);
  }, []);

  const loadNotifications = useCallback(async () => {
    const res = await api.getNotifications();
    setNotifications(res.items);
    setUnreadCount(res.unreadCount);
  }, []);

  const loadVisitorDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await api.getVisitorDetail(id);
      setVisitorDetail(res);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadOverview();
    loadZonesAndCards();
    loadNotifications();
  }, [loadOverview, loadZonesAndCards, loadNotifications]);

  // Visitors list reactive load
  useEffect(() => {
    if (activeTab === 'visitors' || activeTab === 'devices') {
      loadVisitors();
    }
  }, [activeTab, loadVisitors]);

  // Visitor detail reactive load
  useEffect(() => {
    if (activeTab === 'visitors' && selectedVisitorId) {
      loadVisitorDetail(selectedVisitorId);
    } else {
      setVisitorDetail(null);
    }
  }, [activeTab, selectedVisitorId, loadVisitorDetail]);

  // Keep latest callbacks in ref for WebSocket handler
  const refreshRef = useRef({
    loadOverview,
    loadVisitors,
    loadZonesAndCards,
    loadNotifications,
    loadVisitorDetail,
    selectedVisitorId,
  });
  refreshRef.current = {
    loadOverview,
    loadVisitors,
    loadZonesAndCards,
    loadNotifications,
    loadVisitorDetail,
    selectedVisitorId,
  };

  // Real-time WebSocket connection (with automatic reconnect)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const refs = refreshRef.current;

          if (msg.type === 'OVERSTAY_ALERT' && msg.data?.notification) {
            const notif = msg.data.notification as { message: string };
            dispatchToast(
              <Toast>
                <ToastTitle>Overstay Alert</ToastTitle>
                <ToastBody>{notif.message}</ToastBody>
              </Toast>,
              { intent: 'warning', timeout: 7000 }
            );
            refs.loadNotifications();
            refs.loadOverview();
            refs.loadVisitors();
            if (refs.selectedVisitorId) refs.loadVisitorDetail(refs.selectedVisitorId);
          } else if (msg.type === 'ACCESS_LOG') {
            if (msg.data?.result === 'DENIED') {
              dispatchToast(
                <Toast>
                  <ToastTitle>Access Denied Alert</ToastTitle>
                  <ToastBody>
                    {msg.data.visitorName} at {msg.data.zoneName} — {msg.data.note}
                  </ToastBody>
                </Toast>,
                { intent: 'error', timeout: 6000 }
              );
            }
            refs.loadOverview();
            refs.loadNotifications();
            if (refs.selectedVisitorId) refs.loadVisitorDetail(refs.selectedVisitorId);
          } else if (msg.type === 'VISITOR_UPDATED' || msg.type === 'NOTIFICATION_UPDATED') {
            refs.loadOverview();
            refs.loadVisitors();
            refs.loadZonesAndCards();
            refs.loadNotifications();
            if (refs.selectedVisitorId) refs.loadVisitorDetail(refs.selectedVisitorId);
          } else if (msg.type === 'DEVICE_UPDATED') {
            refs.loadOverview();
            refs.loadZonesAndCards();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3500);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [dispatchToast]);

  const handleCheckoutVisit = async (visitId: string) => {
    await api.checkoutVisit(visitId);
    await Promise.all([
      loadOverview(),
      loadVisitors(),
      loadZonesAndCards(),
      loadNotifications(),
      selectedVisitorId ? loadVisitorDetail(selectedVisitorId) : Promise.resolve(),
    ]);
    dispatchToast(
      <Toast>
        <ToastTitle>Visitor Checked Out</ToastTitle>
        <ToastBody>RFID card returned to available inventory.</ToastBody>
      </Toast>,
      { intent: 'success' }
    );
  };

  const handleRevokeVisit = async (visitId: string) => {
    await api.revokeVisit(visitId);
    await Promise.all([
      loadOverview(),
      loadVisitors(),
      loadZonesAndCards(),
      loadNotifications(),
      selectedVisitorId ? loadVisitorDetail(selectedVisitorId) : Promise.resolve(),
    ]);
    dispatchToast(
      <Toast>
        <ToastTitle>Access Revoked</ToastTitle>
        <ToastBody>Turnstile and door clearance immediately disabled.</ToastBody>
      </Toast>,
      { intent: 'warning' }
    );
  };

  const handleExtendVisit = async (visitId: string) => {
    await api.extendVisit(visitId, 60);
    await Promise.all([
      loadOverview(),
      loadVisitors(),
      loadNotifications(),
      selectedVisitorId ? loadVisitorDetail(selectedVisitorId) : Promise.resolve(),
    ]);
    dispatchToast(
      <Toast>
        <ToastTitle>Visit Extended (+1h)</ToastTitle>
        <ToastBody>Visitor clearance validity updated.</ToastBody>
      </Toast>,
      { intent: 'success' }
    );
  };

  return (
    <>
      <Toaster toasterId={toasterId} position="top-end" />
      <AppShell
        activeTab={activeTab}
        onNavigate={(tab) => navigate(tab, null)}
        onOpenVisitor={(id) => navigate('visitors', id)}
        notifications={notifications}
        unreadCount={unreadCount}
        onExtendVisit={handleExtendVisit}
        onCheckoutVisit={handleCheckoutVisit}
        onMarkRead={async (id) => {
          await api.markNotificationRead(id);
          await loadNotifications();
        }}
        onMarkAllRead={async () => {
          await api.markAllNotificationsRead();
          await loadNotifications();
        }}
      >
        {activeTab === 'overview' && (
          <OverviewPage
            data={overview}
            loading={overviewLoading}
            onNavigate={(tab) => navigate(tab, null)}
            onSelectVisitor={(id) => navigate('visitors', id)}
          />
        )}

        {activeTab === 'visitors' && !selectedVisitorId && (
          <VisitorsPage
            data={visitorsData}
            loading={visitorsLoading}
            searchQuery={visitorQuery}
            onSearchChange={(q) => {
              setVisitorQuery(q);
              setVisitorPage(1);
            }}
            activeFilter={visitorFilter}
            onFilterChange={(f) => {
              setVisitorFilter(f);
              setVisitorPage(1);
            }}
            page={visitorPage}
            onPageChange={setVisitorPage}
            onSelectVisitor={(id) => navigate('visitors', id)}
            onOpenAddVisitor={() => {
              loadZonesAndCards();
              setAddModalOpen(true);
            }}
          />
        )}

        {activeTab === 'visitors' && selectedVisitorId && (
          <VisitorDetailPage
            detail={visitorDetail}
            loading={detailLoading}
            onBack={() => navigate('visitors', null)}
            onRevoke={handleRevokeVisit}
            onCheckout={handleCheckoutVisit}
            onExtend={handleExtendVisit}
          />
        )}

        {activeTab === 'visit-logs' && <VisitLogsPivotPage />}

        {activeTab === 'access-zones' && (
          <AccessZonesPage
            zones={zones}
            onCreateZone={async (payload) => {
              await api.createZone(payload);
              await Promise.all([loadZonesAndCards(), loadOverview()]);
            }}
            onToggleZoneStatus={async (id, nextStatus) => {
              await api.updateZoneStatus(id, nextStatus);
              await Promise.all([loadZonesAndCards(), loadOverview()]);
            }}
          />
        )}

        {activeTab === 'devices' && (
          <DevicesPage
            zones={zones}
            visitors={visitorsData?.items || []}
            onToggleStatus={async (id, nextStatus) => {
              await api.updateZoneStatus(id, nextStatus);
              await Promise.all([loadZonesAndCards(), loadOverview()]);
            }}
            onAfterVerify={async () => {
              await Promise.all([loadOverview(), loadNotifications()]);
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            onScanOverstays={async () => {
              const res = await api.scanOverstays();
              await Promise.all([loadNotifications(), loadVisitors(), loadOverview()]);
              dispatchToast(
                <Toast>
                  <ToastTitle>Overstay Check Completed</ToastTitle>
                  <ToastBody>
                    {res.transitioned > 0
                      ? `${res.transitioned} expired visit(s) flagged as Overstay.`
                      : 'No newly expired visits found.'}
                  </ToastBody>
                </Toast>,
                { intent: 'info' }
              );
            }}
          />
        )}
      </AppShell>

      <AddVisitorModal
        open={addModalOpen}
        zones={zones}
        rfidCards={rfidCards}
        onClose={() => setAddModalOpen(false)}
        onSuccess={async (newVisitorId) => {
          setAddModalOpen(false);
          await Promise.all([loadOverview(), loadVisitors(), loadZonesAndCards()]);
          navigate('visitors', newVisitorId);
          dispatchToast(
            <Toast>
              <ToastTitle>Visitor Registered</ToastTitle>
              <ToastBody>e-KTP, portrait, and RFID clearance saved.</ToastBody>
            </Toast>,
            { intent: 'success' }
          );
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <FluentProvider theme={vmsLightTheme}>
      <VmsGateApp />
    </FluentProvider>
  );
}
