import React, { useState } from 'react';
import { Activity, MonitorSmartphone, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import type { AccessZoneItem, VisitorListItem } from '../types';
import { StatusPill } from '../components/StatusPill';

interface DevicesPageProps {
  zones: AccessZoneItem[];
  visitors: VisitorListItem[];
  onToggleStatus: (id: string, status: 'ONLINE' | 'OFFLINE') => Promise<void>;
  onAfterVerify: () => Promise<void>;
}

export const DevicesPage: React.FC<DevicesPageProps> = ({
  zones,
  visitors,
  onToggleStatus,
  onAfterVerify,
}) => {
  const activeVisitors = visitors.filter((v) => v.rfidUid && v.rfidUid !== 'Unassigned');
  const [selectedRfid, setSelectedRfid] = useState<string>(activeVisitors[0]?.rfidUid || '04:A2:8C:1E');
  const [selectedZone, setSelectedZone] = useState<string>(zones[0]?.id || 'zone-turnstile-01');
  const [method, setMethod] = useState<'RFID_CARD' | 'FACE_RECOG' | 'MANUAL_KTP'>('RFID_CARD');
  const [verifying, setVerifying] = useState(false);
  const [lastResult, setLastResult] = useState<{
    result: 'GRANTED' | 'DENIED';
    note: string;
    visitorName?: string;
    zoneName?: string;
  } | null>(null);

  const handleSimulateScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const res = await api.verifyAccess({
        rfidUid: selectedRfid,
        zoneId: selectedZone,
        method,
      });
      setLastResult(res);
      await onAfterVerify();
    } catch (err) {
      setLastResult({
        result: 'DENIED',
        note: err instanceof Error ? err.message : 'Verification error',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
          Devices, Turnstiles & Access Simulator
        </h1>
        <p className="text-[13px] text-[#6E6A85] mt-0.5">
          Monitor gate hardware health and test physical access verification webhooks in real time
        </p>
      </div>

      {/* Hardware Turnstile / Door Access Webhook Simulator */}
      <div className="vms-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-[#EFECFD] text-[#6B5CE0] flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-[15.5px] font-semibold text-[#1E1B39]">
                Live Physical Access Simulator
              </h2>
              <p className="text-[12px] text-[#6E6A85]">
                Dispatches POST /api/access/verify to test turnstile clearance & emit real-time logs
              </p>
            </div>
          </div>
          {lastResult && (
            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[12.5px] font-semibold ${
                lastResult.result === 'GRANTED'
                  ? 'bg-[#E8F8EE] border-[#C6F0D6] text-[#15803D]'
                  : 'bg-[#FEECEC] border-[#FECACA] text-[#DC2626]'
              }`}
            >
              {lastResult.result === 'GRANTED' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              <span>
                {lastResult.result}: {lastResult.note}
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSimulateScan} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Visitor / RFID Card UID
            </label>
            <select
              value={selectedRfid}
              onChange={(e) => setSelectedRfid(e.target.value)}
              className="w-full rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            >
              {activeVisitors.map((v) => (
                <option key={v.id} value={v.rfidUid}>
                  {v.fullName} ({v.rfidUid}) — {v.status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Target Gate / Door Reader
            </label>
            <select
              value={selectedZone}
              onChange={(e) => setSelectedZone(e.target.value)}
              className="w-full rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.name} ({z.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Authentication Method
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'RFID_CARD' | 'FACE_RECOG' | 'MANUAL_KTP')}
              className="w-full rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            >
              <option value="RFID_CARD">RFID Card Tap</option>
              <option value="FACE_RECOG">Face Recognition</option>
              <option value="MANUAL_KTP">Manual e-KTP Check</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={verifying}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-4 py-2 text-[13px] font-semibold shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            {verifying ? 'Verifying...' : 'Trigger Gate Scan'}
          </button>
        </form>
      </div>

      {/* Hardware Fleet Table */}
      <div className="vms-card p-5">
        <h2 className="text-[16px] font-semibold text-[#1E1B39] mb-3">
          Connected Turnstiles & Biometric Terminals
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[#F0EDF7] text-[12px] font-medium text-[#6E6A85]">
                <th className="py-2.5 pr-3">Device Name</th>
                <th className="py-2.5 pr-3">Type</th>
                <th className="py-2.5 pr-3">Floor Location</th>
                <th className="py-2.5 pr-3">IP Address</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F2FA]">
              {zones.map((z) => (
                <tr key={z.id} className="hover:bg-[#FAF9FD]">
                  <td className="py-3 pr-3 font-semibold text-[#1E1B39] whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <MonitorSmartphone className="w-4 h-4 text-[#7C6EE6]" />
                      {z.name}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-[#4B4665] whitespace-nowrap">
                    {z.deviceType.replace('_', ' ')}
                  </td>
                  <td className="py-3 pr-3 text-[#6E6A85] whitespace-nowrap">{z.floorLabel}</td>
                  <td className="py-3 pr-3 font-mono-tabular text-[12px] text-[#4B4665]">
                    {z.ipAddress}
                  </td>
                  <td className="py-3 pr-3">
                    <StatusPill status={z.status} />
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(z.id, z.status === 'ONLINE' ? 'OFFLINE' : 'ONLINE')}
                      className="rounded-lg border border-[#EAE7F2] bg-white px-3 py-1 text-[11.5px] font-medium text-[#4B4665] hover:border-[#7C6EE6] cursor-pointer"
                    >
                      {z.status === 'ONLINE' ? 'Take Offline' : 'Bring Online'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
