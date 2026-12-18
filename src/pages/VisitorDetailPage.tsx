import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ScanFace,
  ZoomIn,
  X,
} from 'lucide-react';
import type { VisitorDetailResponse } from '../types';
import { StatusPill } from '../components/StatusPill';

interface VisitorDetailPageProps {
  detail: VisitorDetailResponse | null;
  loading: boolean;
  onBack: () => void;
  onRevoke: (visitId: string) => Promise<void>;
  onCheckout: (visitId: string) => Promise<void>;
  onExtend: (visitId: string) => Promise<void>;
}

export const VisitorDetailPage: React.FC<VisitorDetailPageProps> = ({
  detail,
  loading,
  onBack,
  onRevoke,
  onCheckout,
  onExtend,
}) => {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  if (loading && !detail) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-8 w-64 bg-white/70 rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 vms-card h-96 bg-white/80" />
          <div className="lg:col-span-7 vms-card h-96 bg-white/80" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="vms-card p-10 text-center">
        <p className="text-[15px] font-semibold text-[#1E1B39]">Visitor not found</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Visitors
        </button>
      </div>
    );
  }

  const { visitor, activeVisit, logs } = detail;
  const visitStatus = activeVisit?.status || 'CHECKED_OUT';
  const isActive = visitStatus === 'INSIDE' || visitStatus === 'OVERSTAY';

  // Compute time validity progress percentage
  let progressPct = 100;
  if (activeVisit) {
    const start = new Date(activeVisit.validFrom).getTime();
    const end = new Date(activeVisit.validUntil).getTime();
    const now = Date.now();
    if (end > start) {
      progressPct = Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
    }
  }

  const handleAction = async (type: 'revoke' | 'checkout' | 'extend') => {
    if (!activeVisit) return;
    setBusyAction(type);
    try {
      if (type === 'revoke') await onRevoke(activeVisit.id);
      else if (type === 'checkout') await onCheckout(activeVisit.id);
      else await onExtend(activeVisit.id);
    } finally {
      setBusyAction(null);
    }
  };

  const formatMethodLabel = (m: string) => {
    if (m === 'FACE_RECOG') return 'Face Recog';
    if (m === 'RFID_CARD') return 'RFID Card';
    return 'Manual KTP';
  };

  const statusBadgeLabel =
    visitStatus === 'INSIDE'
      ? 'Active Inside'
      : visitStatus === 'OVERSTAY'
        ? 'Overstay'
        : visitStatus === 'REVOKED'
          ? 'Revoked'
          : 'Checked Out';

  const latestTurnstileLog = logs.find((l) => l.result === 'GRANTED') || logs[0];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Visitors
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
              Visitor Detail — {visitor.fullName}
            </h1>
            <StatusPill status={visitStatus} label={statusBadgeLabel} showIcon />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isActive && activeVisit && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleAction('revoke')}
                  className="rounded-xl border border-[#EAE7F2] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1E1B39] hover:border-[#DC2626] hover:text-[#DC2626] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Revoke Access
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleAction('extend')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCD6F7] bg-[#F5F3FF] px-3.5 py-2 text-[12.5px] font-semibold text-[#6052C9] hover:bg-[#ECE8FD] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Extend +1h
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleAction('checkout')}
                  className="rounded-xl border border-[#EAE7F2] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1E1B39] hover:border-[#15803D] hover:text-[#15803D] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Check Out Visitor
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                window.location.href = '/api/analytics/export';
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE7F2] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1E1B39] hover:border-[#7C6EE6] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#6E6A85]" />
              Export Report
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Card 1: Visitor Credentials & Identity */}
          <div className="vms-card p-5 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">
              Visitor Credentials & Identity
            </h2>

            <div className="flex flex-col sm:flex-row gap-4 items-start">
              {/* Portrait with Face Viewfinder Frame */}
              <div className="relative w-36 h-40 rounded-2xl overflow-hidden bg-[#ECEAF5] border border-[#E2DFF0] shrink-0 flex items-center justify-center">
                {visitor.photoUrl ? (
                  <img
                    src={visitor.photoUrl}
                    alt={visitor.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[28px] font-bold text-[#6052C9]">
                    {visitor.fullName
                      .split(' ')
                      .slice(0, 2)
                      .map((n) => n[0] || '')
                      .join('')
                      .toUpperCase()}
                  </span>
                )}
                {/* Corner Face-Verify Brackets */}
                <span className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-white/85 rounded-tl-sm pointer-events-none" />
                <span className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-white/85 rounded-tr-sm pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-white/85 rounded-bl-sm pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-white/85 rounded-br-sm pointer-events-none" />
              </div>

              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <h3 className="text-[19px] font-bold text-[#1E1B39] leading-tight">
                    {visitor.fullName}
                  </h3>
                  <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-[#EAE7F2] bg-[#FAF9FD] px-2.5 py-1 text-[11px] font-medium text-[#4B4665]">
                    <ScanFace className="w-3.5 h-3.5 text-[#7C6EE6]" />
                    Face Enrolled · Live Verify Check
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px]">
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">NIK</div>
                    <div className="font-mono-tabular font-semibold text-[#1E1B39]">
                      {visitor.nikMasked}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">Company</div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-semibold text-[#1E1B39]">{visitor.company}</span>
                      {isActive && <StatusPill status="ACTIVE" label="Active" />}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">Purpose</div>
                    <div className="font-medium text-[#1E1B39]">
                      {activeVisit?.purpose || 'Business'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">Face Recog Status</div>
                    <div className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {visitor.faceEnrolled ? 'Enrolled & Active' : 'Pending'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">Phone</div>
                    <div className="font-mono-tabular font-medium text-[#1E1B39]">
                      {visitor.phone}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#8E89A3] text-[11px]">Registration Time</div>
                    <div className="font-mono-tabular font-medium text-[#1E1B39]">
                      {visitor.registrationTime} WIB
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {activeVisit && (
              <div className="pt-3 border-t border-[#F2EFF9] flex items-center justify-between text-[12.5px]">
                <span className="text-[#6E6A85] flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-[#7C6EE6]" />
                  Assigned RFID Card UID
                </span>
                <span className="font-mono-tabular font-semibold text-[#1E1B39] bg-[#F5F3FF] px-2.5 py-1 rounded-lg border border-[#E5DFFB]">
                  {activeVisit.rfidUid}
                </span>
              </div>
            )}
          </div>

          {/* Card 2: e-KTP Mapping Preview */}
          <div className="vms-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#1E1B39]">e-KTP Mapping Preview</h2>
              {visitor.ktpImageUrl && (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#7C6EE6] hover:underline cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                  Inspect Scan
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-center">
              {visitor.ktpImageUrl ? (
                <button
                  type="button"
                  onClick={() => setZoomOpen(true)}
                  className="w-48 h-30 rounded-xl overflow-hidden border border-[#DDE7F3] shadow-2xs shrink-0 cursor-zoom-in group relative bg-[#E8F3FA]"
                >
                  <img
                    src={visitor.ktpImageUrl}
                    alt={`e-KTP scan of ${visitor.fullName}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
              ) : (
                <div className="w-48 h-30 rounded-xl border border-dashed border-[#D6D0EC] bg-[#FAF9FD] shrink-0 flex items-center justify-center text-[12px] text-[#6E6A85] text-center px-3">
                  Manual NIK entry (no e-KTP scan uploaded)
                </div>
              )}

              <div className="flex-1 space-y-2.5 text-[12.5px]">
                <div>
                  <div className="text-[11px] text-[#8E89A3]">Mapped Status</div>
                  <div className={`inline-flex items-center gap-1.5 font-semibold ${visitor.ktpImageUrl ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {visitor.ktpImageUrl ? 'Verified & Linked to RFID' : 'Manual Entry · Linked to RFID'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8E89A3]">Mapped Chip</div>
                  <div className="inline-flex items-center gap-1.5 font-medium text-[#1E1B39]">
                    <CreditCard className="w-3.5 h-3.5 text-[#6E6A85]" />
                    <span className="font-mono-tabular">
                      RFID Card · {activeVisit?.rfidUid || 'Unassigned'}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8E89A3]">Scanning Time</div>
                  <div className="font-mono-tabular font-medium text-[#1E1B39]">
                    {new Date(visitor.createdAt).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                    , {visitor.registrationTime}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card 3: Active Visit Information */}
          <div className="vms-card p-5 space-y-4">
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">Active Visit Information</h2>

            {activeVisit ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                  <div>
                    <div className="text-[11.5px] text-[#8E89A3]">Purpose</div>
                    <div className="font-semibold text-[#1E1B39] mt-0.5">{activeVisit.purpose}</div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[#8E89A3]">Host</div>
                    <div className="font-semibold text-[#1E1B39] mt-0.5">{activeVisit.hostName}</div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[#8E89A3]">Valid Period</div>
                    <div className="font-mono-tabular font-semibold text-[#1E1B39] mt-0.5">
                      {activeVisit.validFromLabel} - {activeVisit.validUntilLabel} WIB
                    </div>
                    <div className="text-[11px] text-[#8E89A3]">
                      {new Date(activeVisit.validFrom).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11.5px] text-[#8E89A3] mb-1.5">Eligible Rooms & Zones</div>
                  <div className="flex flex-wrap gap-2">
                    {activeVisit.eligibleZones.map((zone) => (
                      <span
                        key={zone.id}
                        className="inline-flex items-center rounded-full border border-[#EAE7F2] bg-[#FAF9FD] px-3 py-1 text-[12px] font-medium text-[#1E1B39]"
                      >
                        {zone.name}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <div className="text-[11.5px] text-[#8E89A3]">Access Status</div>
                    <div className="font-semibold text-[#1E1B39] mt-0.5">
                      {visitStatus === 'REVOKED'
                        ? 'Clearance Revoked'
                        : visitStatus === 'OVERSTAY'
                          ? 'Overstay Alert Triggered'
                          : visitStatus === 'CHECKED_OUT'
                            ? 'Visit Completed'
                            : 'Verified & Authorized'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[#8E89A3] mb-1">
                      Progress Access or Time Validity
                    </div>
                    <div
                      className={`rounded-xl border px-3 py-1.5 text-[11.5px] font-semibold ${
                        visitStatus === 'OVERSTAY'
                          ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                          : visitStatus === 'REVOKED'
                            ? 'bg-[#FEECEC] border-[#FECACA] text-[#DC2626]'
                            : 'bg-[#E8F8EE] border-[#C6F0D6] text-[#15803D]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>
                          Current Access: {activeVisit.validFromLabel} - {activeVisit.validUntilLabel}
                        </span>
                        <span className="tabular-nums">{progressPct}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/70 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            visitStatus === 'OVERSTAY'
                              ? 'bg-[#D97706]'
                              : visitStatus === 'REVOKED'
                                ? 'bg-[#DC2626]'
                                : 'bg-[#16A34A]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {latestTurnstileLog && (
                  <div className="pt-2 border-t border-[#F4F2FA]">
                    <div className="text-[11.5px] text-[#8E89A3]">Turnstile Entry Log</div>
                    <div className="text-[13px] font-medium text-[#1E1B39] mt-0.5">
                      {latestTurnstileLog.deviceRoom} — {latestTurnstileLog.result === 'GRANTED' ? 'Entered' : 'Blocked'} at{' '}
                      {latestTurnstileLog.timeLabel} WIB
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-[13px] text-[#6E6A85]">No visit record assigned.</p>
            )}
          </div>

          {/* Card 4: Access Logs & Visit History */}
          <div className="vms-card p-5">
            <h2 className="text-[16px] font-semibold text-[#1E1B39] mb-3">
              Access Logs & Visit History
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#F0EDF7] text-[12px] font-medium text-[#6E6A85]">
                    <th className="py-2.5 pr-3">Time</th>
                    <th className="py-2.5 pr-3">Device/Room</th>
                    <th className="py-2.5 pr-3">Method</th>
                    <th className="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4F2FA] text-[13px]">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#6E6A85]">
                        No turnstile or door events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#FAF9FD]">
                        <td className="py-2.5 pr-3 font-mono-tabular text-[12.5px] text-[#1E1B39] whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                          })}
                          , {log.timeLabel} WIB
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#1E1B39] whitespace-nowrap">
                          {log.deviceRoom}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="inline-flex items-center rounded-lg border border-[#EAE7F2] bg-[#FAF9FD] px-2.5 py-0.5 text-[11.5px] font-medium text-[#4B4665]">
                            {formatMethodLabel(log.method)}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <StatusPill
                            status={log.result === 'GRANTED' ? 'GRANTED' : 'DENIED'}
                            label={log.result === 'GRANTED' ? 'Access Granted' : 'Access Denied'}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Click-to-zoom e-KTP Lightbox Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B39]/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-[#EAE7F2] shadow-2xl max-w-2xl w-full p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-bold text-[#1E1B39]">
                  e-KTP Document Audit — {visitor.fullName}
                </h3>
                <p className="text-[12px] text-[#6E6A85]">
                  NIK {visitor.nikMasked} · Stored in Object Storage (RustFS)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="w-8 h-8 rounded-full border border-[#EAE7F2] flex items-center justify-center text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-[#EAE7F2] bg-[#F4F3F8]">
              <img
                src={visitor.ktpImageUrl}
                alt={`Full e-KTP scan of ${visitor.fullName}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[70vh] object-contain mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
