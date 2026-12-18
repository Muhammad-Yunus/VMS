import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  FileSpreadsheet,
  LayoutGrid,
  MonitorSmartphone,
  Settings,
  ShieldCheck,
  Users,
  Clock,
  LogOut,
  ExternalLink,
  CheckCheck,
} from 'lucide-react';
import { Popover, PopoverSurface, PopoverTrigger, Tooltip } from '@fluentui/react-components';
import type { NavTab, NotificationItem } from '../types';

interface AppShellProps {
  activeTab: NavTab;
  onNavigate: (tab: NavTab) => void;
  onOpenVisitor: (visitorId: string) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onExtendVisit: (visitId: string) => Promise<void>;
  onCheckoutVisit: (visitId: string) => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  children: React.ReactNode;
}

const TOP_NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'visitors', label: 'Visitors' },
  { id: 'visit-logs', label: 'Visit Logs' },
  { id: 'access-zones', label: 'Access Zones' },
  { id: 'devices', label: 'Devices' },
];

const RAIL_ITEMS: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'visitors', label: 'Visitors', icon: Users },
  { id: 'visit-logs', label: 'Visit Logs & Pivot', icon: FileSpreadsheet },
  { id: 'access-zones', label: 'Access Zones', icon: ShieldCheck },
  { id: 'devices', label: 'Devices & Gates', icon: MonitorSmartphone },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onNavigate,
  onOpenVisitor,
  notifications,
  unreadCount,
  onExtendVisit,
  onCheckoutVisit,
  onMarkRead,
  onMarkAllRead,
  children,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);

  const handleExtend = async (notif: NotificationItem) => {
    setBusyVisitId(notif.visitId);
    try {
      await onExtendVisit(notif.visitId);
      await onMarkRead(notif.id);
    } finally {
      setBusyVisitId(null);
    }
  };

  const handleCheckout = async (notif: NotificationItem) => {
    setBusyVisitId(notif.visitId);
    try {
      await onCheckoutVisit(notif.visitId);
      await onMarkRead(notif.id);
    } finally {
      setBusyVisitId(null);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col">
      {/* Top Navigation Bar */}
      <header className="w-full max-w-[1440px] mx-auto px-5 lg:px-8 pt-4 pb-2 flex items-center justify-between gap-6">
        {/* Left: VMS Gate Brand */}
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C6EE6] rounded-xl px-1 py-0.5"
        >
          <span className="w-9 h-9 rounded-xl bg-white border border-[#EAE7F2] shadow-xs flex items-center justify-center text-[#1E1B39] group-hover:border-[#7C6EE6] transition-colors">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M4 20V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14" strokeLinecap="round" />
              <path d="M9 20V9h6v11" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M7 13h2M15 13h2" strokeLinecap="round" />
            </svg>
          </span>
          <span className="text-[19px] font-bold tracking-tight text-[#1E1B39] whitespace-nowrap shrink-0">
            VMS Gate
          </span>
        </button>

        {/* Center: Floating White Pill Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1 bg-white/95 border border-[#EAE7F2] rounded-full p-1.5 shadow-[0_2px_12px_rgba(30,27,57,0.04)]"
        >
          {TOP_NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#F4F3F8] text-[#1E1B39] font-semibold shadow-2xs'
                    : 'text-[#6E6A85] hover:text-[#1E1B39] hover:bg-[#FAF9FD]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: Notification Bell, Settings, Interactive Admin Profile Menu */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Popover open={notifOpen} onOpenChange={(_, data) => setNotifOpen(data.open)} positioning="below-end">
            <PopoverTrigger disableButtonEnhancement>
              <button
                type="button"
                aria-label="Overstay and access alerts"
                className="relative w-10 h-10 rounded-full bg-white border border-[#EAE7F2] shadow-2xs flex items-center justify-center text-[#4B4665] hover:border-[#7C6EE6] hover:text-[#1E1B39] transition-colors cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                    {unreadCount}
                  </span>
                )}
              </button>
            </PopoverTrigger>
            <PopoverSurface className="!p-0 !rounded-2xl !border !border-[#EAE7F2] !shadow-lg w-[380px] max-w-[92vw] overflow-hidden bg-white">
              <div className="px-4 py-3 border-b border-[#EAE7F2] flex items-center justify-between bg-[#FAF9FD]">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#1E1B39]">Security & Overstay Alerts</h3>
                  <p className="text-[11px] text-[#6E6A85]">{unreadCount} active unread notifications</p>
                </div>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7C6EE6] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-[360px] overflow-y-auto divide-y divide-[#F1EFF7]">
                {notifications.length === 0 ? (
                  <div className="p-6 text-center text-[13px] text-[#6E6A85]">
                    No active overstay or security alerts.
                  </div>
                ) : (
                  notifications.slice(0, 10).map((n) => (
                    <div
                      key={n.id}
                      className={`p-3.5 transition-colors ${n.isRead ? 'bg-white opacity-75' : 'bg-[#FDFCFE]'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            n.type === 'OVERSTAY'
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : 'bg-[#FEECEC] text-[#DC2626]'
                          }`}
                        >
                          {n.type === 'OVERSTAY' ? 'Overstay Alert' : 'Access Denied'}
                        </span>
                        <span className="text-[11px] text-[#8E89A3] font-mono-tabular">
                          {new Date(n.createdAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Asia/Jakarta',
                          })}{' '}
                          WIB
                        </span>
                      </div>
                      <p className="mt-1.5 text-[12.5px] leading-snug text-[#1E1B39]">{n.message}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {n.visitorId && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenVisitor(n.visitorId);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#EAE7F2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1E1B39] hover:border-[#7C6EE6] cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            View Detail
                          </button>
                        )}
                        {(n.visitStatus === 'OVERSTAY' || n.visitStatus === 'INSIDE') && (
                          <>
                            <button
                              type="button"
                              disabled={busyVisitId === n.visitId}
                              onClick={() => handleExtend(n)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#EFECFD] px-2.5 py-1 text-[11px] font-semibold text-[#6052C9] hover:bg-[#E4DFFB] cursor-pointer disabled:opacity-50"
                            >
                              <Clock className="w-3 h-3" />
                              Extend Time (+1h)
                            </button>
                            <button
                              type="button"
                              disabled={busyVisitId === n.visitId}
                              onClick={() => handleCheckout(n)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#E8F8EE] px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-[#D5F2E0] cursor-pointer disabled:opacity-50"
                            >
                              <LogOut className="w-3 h-3" />
                              Check Out Now
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </PopoverSurface>
          </Popover>

          <Tooltip content="System Settings" relationship="label">
            <button
              type="button"
              aria-label="Settings"
              onClick={() => onNavigate('settings')}
              className={`w-10 h-10 rounded-full border shadow-2xs flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#EFECFD] border-[#7C6EE6] text-[#7C6EE6]'
                  : 'bg-white border-[#EAE7F2] text-[#4B4665] hover:border-[#7C6EE6] hover:text-[#1E1B39]'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </Tooltip>

          <Popover open={profileOpen} onOpenChange={(_, data) => setProfileOpen(data.open)} positioning="below-end">
            <PopoverTrigger disableButtonEnhancement>
              <button
                type="button"
                className="hidden sm:flex items-center gap-2.5 rounded-full bg-white border border-[#EAE7F2] pl-1.5 pr-3 py-1 shadow-2xs hover:border-[#D5CFE8] transition-colors cursor-pointer"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#7C6EE6] to-[#A79AF2] text-white text-[12px] font-bold flex items-center justify-center shrink-0">
                  JL
                </span>
                <span className="text-left leading-tight">
                  <span className="block text-[12.5px] font-semibold text-[#1E1B39] whitespace-nowrap">
                    John Lasala
                  </span>
                  <span className="block text-[10.5px] text-[#6E6A85] whitespace-nowrap">Admin</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#8E89A3]" />
              </button>
            </PopoverTrigger>
            <PopoverSurface className="!p-2 !rounded-2xl !border !border-[#EAE7F2] !shadow-lg w-[220px] bg-white">
              <div className="px-3 py-2 border-b border-[#F2EFF9] mb-1">
                <div className="text-[13px] font-semibold text-[#1E1B39]">John Lasala</div>
                <div className="text-[11px] text-[#6E6A85]">Security Operations Admin</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('devices');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-[12.5px] text-[#1E1B39] hover:bg-[#FAF9FD] cursor-pointer flex items-center gap-2"
              >
                <MonitorSmartphone className="w-3.5 h-3.5 text-[#7C6EE6]" />
                Gate & Turnstile Simulator
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('access-zones');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-[12.5px] text-[#1E1B39] hover:bg-[#FAF9FD] cursor-pointer flex items-center gap-2"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#7C6EE6]" />
                Access Zones & Floors
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('settings');
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-[12.5px] text-[#1E1B39] hover:bg-[#FAF9FD] cursor-pointer flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-[#7C6EE6]" />
                System Settings
              </button>
            </PopoverSurface>
          </Popover>
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <div className="md:hidden px-4 pb-2 flex items-center gap-1.5 overflow-x-auto">
        {TOP_NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap shrink-0 border ${
              activeTab === item.id
                ? 'bg-[#7C6EE6] text-white border-[#7C6EE6]'
                : 'bg-white text-[#6E6A85] border-[#EAE7F2]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content Area with Floating Left Vertical Icon Rail */}
      <div className="w-full max-w-[1440px] mx-auto px-4 lg:px-8 py-4 flex-1 flex items-start gap-5">
        <aside
          aria-label="Workspace icon rail"
          className="hidden lg:flex flex-col items-center gap-2 bg-white/95 border border-[#EAE7F2] rounded-2xl p-2 shadow-[0_2px_12px_rgba(30,27,57,0.04)] sticky top-6 mt-14 shrink-0"
        >
          {RAIL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Tooltip key={item.id} content={item.label} relationship="label" positioning="after">
                <button
                  type="button"
                  aria-label={item.label}
                  onClick={() => onNavigate(item.id)}
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#EFECFD] text-[#6B5CE0] shadow-2xs'
                      : 'text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1E1B39]'
                  }`}
                >
                  <Icon className="w-[19px] h-[19px]" />
                </button>
              </Tooltip>
            );
          })}
        </aside>

        <main className="flex-1 min-w-0 pb-10">{children}</main>
      </div>
    </div>
  );
};
