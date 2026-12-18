import React, { useState } from 'react';
import { Building2, Plus, ShieldCheck } from 'lucide-react';
import type { AccessZoneItem } from '../types';
import { StatusPill } from '../components/StatusPill';

interface AccessZonesPageProps {
  zones: AccessZoneItem[];
  onCreateZone: (payload: Partial<AccessZoneItem>) => Promise<void>;
  onToggleZoneStatus: (id: string, nextStatus: 'ONLINE' | 'OFFLINE') => Promise<void>;
}

export const AccessZonesPage: React.FC<AccessZonesPageProps> = ({
  zones,
  onCreateZone,
  onToggleZoneStatus,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [floorLevel, setFloorLevel] = useState(2);
  const [deviceType, setDeviceType] = useState<AccessZoneItem['deviceType']>('DOOR_READER');
  const [ipAddress, setIpAddress] = useState('10.20.2.50');
  const [saving, setSaving] = useState(false);

  const floorLabels: Record<number, string> = {
    1: 'Level 1 — Lobby & Reception',
    2: 'Level 2 — Meeting Rooms',
    3: 'Level 3 — Server & R&D Lab',
    4: 'Level 4 — Executive Suites & Offices',
  };

  const groupedByFloor = zones.reduce<Record<string, AccessZoneItem[]>>((acc, z) => {
    const key = z.floorLabel || `Level ${z.floorLevel}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(z);
    return acc;
  }, {});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onCreateZone({
        name: name.trim(),
        floorLevel,
        floorLabel: floorLabels[floorLevel] || `Level ${floorLevel}`,
        deviceType,
        ipAddress,
      });
      setName('');
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
            Access Zones & Clearance Levels
          </h1>
          <p className="text-[13px] text-[#6E6A85] mt-0.5">
            Configure building floors, restricted rooms, and physical security clearance boundaries
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-4 py-2 text-[13px] font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Zone
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleSubmit} className="vms-card p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Room / Zone Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Data Vault L3"
              className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            />
          </div>
          <div>
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Floor Level
            </label>
            <select
              value={floorLevel}
              onChange={(e) => setFloorLevel(Number(e.target.value))}
              className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] bg-white focus:outline-none focus:border-[#7C6EE6]"
            >
              <option value={1}>Level 1 — Lobby</option>
              <option value={2}>Level 2 — Meeting</option>
              <option value={3}>Level 3 — Server & R&D</option>
              <option value={4}>Level 4 — Executive</option>
            </select>
          </div>
          <div>
            <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
              Reader Type
            </label>
            <select
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value as AccessZoneItem['deviceType'])}
              className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] bg-white focus:outline-none focus:border-[#7C6EE6]"
            >
              <option value="TURNSTILE">Turnstile</option>
              <option value="DOOR_READER">Door Reader</option>
              <option value="FACE_TERMINAL">Face Terminal</option>
              <option value="KIOSK">e-KTP Kiosk</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              placeholder="10.20.x.x"
              aria-label="IP Address"
              className="w-28 rounded-xl border border-[#EAE7F2] px-2.5 py-2 font-mono-tabular text-[12px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            />
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-[#7C6EE6] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {Object.entries(groupedByFloor).map(([floorLabel, floorZones]) => (
          <div key={floorLabel} className="vms-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F2EFF9] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#EFECFD] text-[#6B5CE0] flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-[#1E1B39]">{floorLabel}</h2>
                  <p className="text-[11.5px] text-[#6E6A85]">{floorZones.length} controlled access points</p>
                </div>
              </div>
              <ShieldCheck className="w-4 h-4 text-[#7C6EE6]" />
            </div>

            <div className="divide-y divide-[#F4F2FA]">
              {floorZones.map((z) => (
                <div key={z.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#1E1B39]">{z.name}</div>
                    <div className="text-[11.5px] text-[#6E6A85] flex items-center gap-2">
                      <span>{z.deviceType.replace('_', ' ')}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{z.ipAddress}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <StatusPill status={z.status} />
                    <button
                      type="button"
                      onClick={() => onToggleZoneStatus(z.id, z.status === 'ONLINE' ? 'OFFLINE' : 'ONLINE')}
                      className="rounded-lg border border-[#EAE7F2] bg-white px-2.5 py-1 text-[11px] font-medium text-[#4B4665] hover:border-[#7C6EE6] cursor-pointer"
                    >
                      {z.status === 'ONLINE' ? 'Set Offline' : 'Set Online'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
