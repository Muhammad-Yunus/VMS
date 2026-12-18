import React from 'react';
import { ChevronLeft, ChevronRight, CreditCard, Plus, Search, CheckCircle2 } from 'lucide-react';
import type { VisitorsResponse } from '../types';
import { StatusPill } from '../components/StatusPill';

interface VisitorsPageProps {
  data: VisitorsResponse | null;
  loading: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeFilter: string;
  onFilterChange: (filter: string) => void;
  page: number;
  onPageChange: (page: number) => void;
  onSelectVisitor: (visitorId: string) => void;
  onOpenAddVisitor: () => void;
}

export const VisitorsPage: React.FC<VisitorsPageProps> = ({
  data,
  loading,
  searchQuery,
  onSearchChange,
  activeFilter,
  onFilterChange,
  page,
  onPageChange,
  onSelectVisitor,
  onOpenAddVisitor,
}) => {
  const counts = data?.counts || { all: 0, inside: 0, overstay: 0, checked_out: 0, ktp_verified: 0 };

  const filterChips = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'inside', label: 'Inside Building', count: counts.inside },
    { id: 'overstay', label: 'Overstay', count: counts.overstay },
    { id: 'checked_out', label: 'Checked Out', count: counts.checked_out },
    { id: 'ktp_verified', label: 'KTP Verified', count: counts.ktp_verified },
  ];

  const items = data?.items || [];
  const total = data?.total || 0;
  const totalPages = data?.totalPages || 1;
  const startIdx = total === 0 ? 0 : (page - 1) * (data?.pageSize || 8) + 1;
  const endIdx = Math.min(total, page * (data?.pageSize || 8));

  return (
    <div className="space-y-5">
      {/* Header + Search + Primary Add Visitor Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
            Registered Visitors
          </h1>
          <p className="text-[13px] text-[#6E6A85] mt-0.5">
            Manage visitor access, e-KTP mapping, RFID cards, and eligible zone permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8E89A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search visitors, NIK, RFID..."
              className="w-full rounded-xl bg-white border border-[#EAE7F2] pl-9 pr-3.5 py-2 text-[13px] text-[#1E1B39] placeholder-[#9B97AE] focus:outline-none focus:border-[#7C6EE6] shadow-2xs"
            />
          </div>
          <button
            type="button"
            onClick={onOpenAddVisitor}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-4 py-2 text-[13px] font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Visitor
          </button>
        </div>
      </div>

      {/* Filter Chips Row */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {filterChips.map((chip) => {
          const isActive = activeFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onFilterChange(chip.id)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white border-[#7C6EE6] text-[#1E1B39] shadow-xs'
                  : 'bg-white/80 border-[#EAE7F2] text-[#6E6A85] hover:border-[#D3CDE7] hover:text-[#1E1B39]'
              }`}
            >
              <span>{chip.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums leading-none ${
                  isActive ? 'bg-[#7C6EE6] text-white' : 'bg-[#F1EFF8] text-[#6E6A85]'
                }`}
              >
                {chip.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 4-Column Responsive Visitor Card Grid */}
      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 animate-pulse">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="vms-card h-64 bg-white/80" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="vms-card p-12 text-center">
          <p className="text-[15px] font-semibold text-[#1E1B39]">No visitors match your filter</p>
          <p className="text-[13px] text-[#6E6A85] mt-1">
            Try clearing your search query or register a new visitor via e-KTP webcam capture.
          </p>
          <button
            type="button"
            onClick={onOpenAddVisitor}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Visitor
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((v) => (
            <div
              key={v.id}
              onClick={() => onSelectVisitor(v.id)}
              className="vms-card p-4 flex flex-col justify-between gap-3.5 hover:border-[#C7BFE8] hover:shadow-md transition-all cursor-pointer group"
            >
              {/* Top: Portrait + Identity */}
              <div className="flex items-start gap-3">
                <div className="relative w-[56px] h-[56px] rounded-xl overflow-hidden bg-[#F1EFF8] border border-[#EAE7F2] shrink-0 flex items-center justify-center">
                  {v.photoUrl ? (
                    <img
                      src={v.photoUrl}
                      alt={v.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[16px] font-bold text-[#6052C9]">
                      {v.fullName
                        .split(' ')
                        .slice(0, 2)
                        .map((n) => n[0] || '')
                        .join('')
                        .toUpperCase()}
                    </span>
                  )}
                  {v.ktpMapped && (
                    <span
                      title="e-KTP Verified"
                      className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center ring-2 ring-white"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-[14.5px] font-semibold text-[#1E1B39] truncate group-hover:text-[#6B5CE0] transition-colors">
                    {v.fullName}
                  </h3>
                  <p className="text-[12px] text-[#6E6A85] truncate">{v.company}</p>
                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    {v.ktpMapped && (
                      <span className="inline-flex items-center rounded-md bg-[#E8F8EE] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#15803D]">
                        KTP Mapped
                      </span>
                    )}
                    <span className="font-mono-tabular text-[11px] text-[#6E6A85]">
                      {v.nikMasked}
                    </span>
                  </div>
                </div>
              </div>

              {/* RFID UID + Clearance Zones + Status */}
              <div className="space-y-2.5 pt-2 border-t border-[#F4F2FA]">
                <div className="flex items-center gap-2 text-[12px] text-[#1E1B39]">
                  <CreditCard className="w-3.5 h-3.5 text-[#6E6A85] shrink-0" />
                  <span className="font-mono-tabular font-medium">RFID: {v.rfidUid}</span>
                </div>

                <div>
                  <div className="text-[11px] text-[#8E89A3] mb-1">Access Clearance</div>
                  <div className="flex flex-wrap gap-1.5">
                    {v.clearanceZones.slice(0, 2).map((zone) => (
                      <span
                        key={zone}
                        className="inline-flex items-center rounded-full border border-[#EAE7F2] bg-[#FAF9FD] px-2.5 py-0.5 text-[11px] text-[#4B4665] truncate max-w-[140px]"
                      >
                        {zone}
                      </span>
                    ))}
                    {v.clearanceZones.length > 2 && (
                      <span className="inline-flex items-center rounded-full border border-[#EAE7F2] bg-[#FAF9FD] px-2 py-0.5 text-[11px] text-[#6E6A85]">
                        +{v.clearanceZones.length - 2}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <StatusPill status={v.status} />
                </div>
              </div>

              {/* Card Footer */}
              <div className="pt-2.5 border-t border-[#F4F2FA] flex items-center justify-between text-[12.5px] font-semibold text-[#1E1B39] group-hover:text-[#7C6EE6] transition-colors">
                <span>View Details</span>
                <ChevronRight className="w-4 h-4 text-[#8E89A3] group-hover:text-[#7C6EE6]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <span className="text-[12.5px] text-[#6E6A85] tabular-nums">
          Showing {startIdx}-{endIdx} of {total} visitors
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#EAE7F2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B4665] hover:border-[#7C6EE6] disabled:opacity-45 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Previous
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`w-8 h-8 rounded-xl text-[12.5px] font-semibold tabular-nums cursor-pointer border transition-colors ${
                p === page
                  ? 'bg-[#EFECFD] border-[#7C6EE6] text-[#6052C9]'
                  : 'bg-white border-[#EAE7F2] text-[#6E6A85] hover:border-[#C7BFE8]'
              }`}
            >
              {p}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#EAE7F2] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B4665] hover:border-[#7C6EE6] disabled:opacity-45 cursor-pointer"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
