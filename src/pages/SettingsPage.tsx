import React, { useEffect, useState } from 'react';
import { BellRing, Database, HardDrive, Save } from 'lucide-react';
import { api } from '../api/client';

interface SettingsPageProps {
  onScanOverstays: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ onScanOverstays }) => {
  const [settings, setSettings] = useState<Record<string, string>>({
    organizationName: 'VMS Gate HQ — Menara Nusantara',
    overstayCheckSeconds: '30',
    defaultVisitHours: '4',
  });
  const [runtime, setRuntime] = useState<{
    dbDialect: string;
    storage: { mode: string; endpoint: string; bucket: string };
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    api.getSettings().then((res) => {
      setSettings((prev) => ({ ...prev, ...res.settings }));
      setRuntime(res.runtime);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await api.updateSettings(settings);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">System Settings</h1>
        <p className="text-[13px] text-[#6E6A85] mt-0.5">
          Manage building policy defaults, overstay alerts, and storage backend configuration
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form onSubmit={handleSave} className="vms-card p-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#1E1B39]">Facility & Visit Policy</h2>

          <div>
            <label className="block text-[12px] font-semibold text-[#6E6A85] mb-1">
              Facility / Organization Name
            </label>
            <input
              type="text"
              value={settings.organizationName || ''}
              onChange={(e) => setSettings((s) => ({ ...s, organizationName: e.target.value }))}
              className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#6E6A85] mb-1">
                Default Visit Hours
              </label>
              <input
                type="number"
                min={1}
                max={24}
                value={settings.defaultVisitHours || '4'}
                onChange={(e) => setSettings((s) => ({ ...s, defaultVisitHours: e.target.value }))}
                className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] font-mono-tabular focus:outline-none focus:border-[#7C6EE6]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#6E6A85] mb-1">
                Overstay Interval (sec)
              </label>
              <input
                type="number"
                min={15}
                max={300}
                value={settings.overstayCheckSeconds || '30'}
                onChange={(e) => setSettings((s) => ({ ...s, overstayCheckSeconds: e.target.value }))}
                className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] font-mono-tabular focus:outline-none focus:border-[#7C6EE6]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            {savedNotice ? (
              <span className="text-[12.5px] font-semibold text-[#15803D]">Settings saved</span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </form>

        <div className="vms-card p-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#1E1B39]">Infrastructure & Scheduler</h2>

          <div className="space-y-3 text-[13px]">
            <div className="flex items-center justify-between py-2 border-b border-[#F2EFF9]">
              <span className="flex items-center gap-2 text-[#4B4665]">
                <Database className="w-4 h-4 text-[#7C6EE6]" />
                Drizzle Database Driver
              </span>
              <span className="font-mono-tabular font-semibold uppercase text-[#1E1B39]">
                {runtime?.dbDialect || 'sqlite'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#F2EFF9]">
              <span className="flex items-center gap-2 text-[#4B4665]">
                <HardDrive className="w-4 h-4 text-[#7C6EE6]" />
                Object Storage (S3 / RustFS)
              </span>
              <span className="font-mono-tabular font-semibold text-[#1E1B39]">
                {runtime?.storage.mode || 'local-s3-bucket'} ({runtime?.storage.bucket || 'vms-assets'})
              </span>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onScanOverstays}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#EAE7F2] bg-[#FAF9FD] hover:border-[#7C6EE6] px-4 py-2.5 text-[13px] font-semibold text-[#1E1B39] cursor-pointer"
            >
              <BellRing className="w-4 h-4 text-[#7C6EE6]" />
              Run Overstay Scheduler Check Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
