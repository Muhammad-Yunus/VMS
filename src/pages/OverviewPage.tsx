import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import type { NavTab, OverviewData } from '../types';
import { StatusPill } from '../components/StatusPill';

interface OverviewPageProps {
  data: OverviewData | null;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onSelectVisitor: (visitorId: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  data,
  loading,
  onNavigate,
  onSelectVisitor,
}) => {
  const handleExport = () => {
    window.location.href = '/api/analytics/export';
  };

  if (loading && !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-9 w-72 bg-white/70 rounded-xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="vms-card h-28 bg-white/80" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 vms-card h-80 bg-white/80" />
          <div className="lg:col-span-4 vms-card h-80 bg-white/80" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const kpiCards = [
    { label: 'Active Visitors', ...data.kpis.activeVisitors },
    { label: 'Turnstile Entries', ...data.kpis.turnstileEntries },
    { label: 'Denied / Alerts', ...data.kpis.deniedAlerts },
    { label: 'Active RFID Cards', ...data.kpis.activeRfidCards },
  ];

  const faceSplit = data.methodSplit.items.find((i) => i.key === 'FACE_RECOG');
  const rfidSplit = data.methodSplit.items.find((i) => i.key === 'RFID_CARD');
  const ktpSplit = data.methodSplit.items.find((i) => i.key === 'MANUAL_KTP');

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
          Visitor Access Overview
        </h1>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl bg-white border border-[#EAE7F2] px-4 py-2 text-[13px] font-semibold text-[#1E1B39] shadow-2xs hover:border-[#7C6EE6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4 text-[#6E6A85]" />
          Export Report
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="vms-card px-5 py-4 flex flex-col justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#6E6A85]">{card.label}</span>
            <div className="flex items-center gap-3">
              <span className="text-[30px] font-bold tracking-tight text-[#1E1B39] tabular-nums">
                {card.value.toLocaleString()}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  card.positive
                    ? 'bg-[#E8F8EE] text-[#15803D]'
                    : 'bg-[#FEECEC] text-[#DC2626]'
                }`}
              >
                {card.positive ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {card.delta}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Middle Row: Bar Chart (2/3) + Donut Chart (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 vms-card p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">
              Hourly Visitor Traffic & Entries
            </h2>
            <p className="text-[12.5px] text-[#6E6A85]">
              Track real-time turnstile entries and access checks
            </p>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.hourlyTraffic} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="vmsBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D6CCFF" />
                    <stop offset="50%" stopColor="#A996F7" />
                    <stop offset="100%" stopColor="#947FF4" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0EDF7" />
                <XAxis
                  dataKey="hour"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#6E6A85', fontSize: 11.5 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  tick={{ fill: '#6E6A85', fontSize: 11.5 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(124, 110, 230, 0.06)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #EAE7F2',
                    boxShadow: '0 8px 24px rgba(30,27,57,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="entries"
                  name="Turnstile Entries"
                  fill="url(#vmsBarGrad)"
                  radius={[10, 10, 10, 10]}
                  barSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 vms-card p-5 flex flex-col justify-between">
          <h2 className="text-[16px] font-semibold text-[#1E1B39]">Access Method Split</h2>
          <div className="relative h-[200px] w-full flex items-center justify-center my-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.methodSplit.items}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={76}
                  paddingAngle={3}
                  stroke="none"
                >
                  {data.methodSplit.items.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #EAE7F2',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Center Total Label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[22px] font-bold text-[#1E1B39] tabular-nums">
                {data.methodSplit.total.toLocaleString()}
              </span>
              <span className="text-[11.5px] text-[#6E6A85]">Total</span>
            </div>

            {/* Clean floating percentage callout chips matching mockup */}
            {faceSplit && (
              <div className="hidden sm:block absolute top-3 left-2 bg-white border border-[#EAE7F2] rounded-xl px-2.5 py-1 shadow-xs text-center">
                <div className="text-[10.5px] text-[#6E6A85]">Face Recog</div>
                <div className="text-[11.5px] font-bold text-[#1E1B39] tabular-nums">{faceSplit.pct}%</div>
              </div>
            )}
            {rfidSplit && (
              <div className="hidden sm:block absolute top-4 right-2 bg-white border border-[#EAE7F2] rounded-xl px-2.5 py-1 shadow-xs text-center">
                <div className="text-[10.5px] text-[#6E6A85]">RFID Card</div>
                <div className="text-[11.5px] font-bold text-[#1E1B39] tabular-nums">{rfidSplit.pct}%</div>
              </div>
            )}
            {ktpSplit && (
              <div className="hidden sm:block absolute bottom-2 right-2 bg-white border border-[#EAE7F2] rounded-xl px-2.5 py-1 shadow-xs text-center">
                <div className="text-[10.5px] text-[#6E6A85]">Manual KTP</div>
                <div className="text-[11.5px] font-bold text-[#1E1B39] tabular-nums">{ktpSplit.pct}%</div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-4 pt-1 flex-wrap">
            {data.methodSplit.items.map((item) => (
              <div key={item.key} className="flex items-center gap-1.5 text-[11.5px] text-[#4B4665]">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span>{item.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Turnstile & Room Logs (2/3) + Device & Gate Health (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 vms-card p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">Recent Turnstile & Room Logs</h2>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7F2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B4665] hover:border-[#7C6EE6] hover:text-[#1E1B39] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Data
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F0EDF7] text-[12px] font-medium text-[#6E6A85]">
                  <th className="py-2.5 pr-3">Visitor</th>
                  <th className="py-2.5 pr-3">KTP / ID</th>
                  <th className="py-2.5 pr-3">Card UID</th>
                  <th className="py-2.5 pr-3">Eligible Zone</th>
                  <th className="py-2.5 pr-3">Time</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F2FA] text-[13px]">
                {data.recentLogs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => log.visitorId && onSelectVisitor(log.visitorId)}
                    className="hover:bg-[#FAF9FD] transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-medium text-[#1E1B39] whitespace-nowrap">
                      {log.visitorName}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[12px] text-[#6E6A85] whitespace-nowrap">
                      {log.nikMasked}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[12px] text-[#4B4665] whitespace-nowrap">
                      {log.cardUid}
                    </td>
                    <td className="py-2.5 pr-3 text-[#4B4665] whitespace-nowrap">{log.zoneName}</td>
                    <td className="py-2.5 pr-3 font-mono-tabular text-[12px] text-[#6E6A85] whitespace-nowrap">
                      {log.time}
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusPill
                        status={log.result === 'GRANTED' ? 'APPROVED' : 'DENIED'}
                        label={log.status}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 vms-card p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">Device & Gate Health</h2>
            <button
              type="button"
              onClick={() => onNavigate('devices')}
              className="rounded-lg border border-[#EAE7F2] bg-white px-3 py-1 text-[12px] font-medium text-[#4B4665] hover:border-[#7C6EE6] hover:text-[#1E1B39] cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="divide-y divide-[#F4F2FA] flex-1">
            {data.deviceHealth.map((dev) => (
              <div key={dev.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-[#1E1B39] truncate">{dev.name}</div>
                  <div className="text-[11px] text-[#8E89A3] truncate">{dev.floorLabel}</div>
                </div>
                <StatusPill status={dev.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
