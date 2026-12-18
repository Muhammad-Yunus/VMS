import React, { useEffect, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Popover, PopoverSurface, PopoverTrigger } from '@fluentui/react-components';
import { api } from '../api/client';
import type { PivotResponse } from '../types';

const ROW_OPTIONS = [
  { id: 'floor', label: 'Floor / Room Level' },
  { id: 'purpose', label: 'Visitor Purpose' },
  { id: 'company', label: 'Company' },
  { id: 'host', label: 'Host' },
  { id: 'zone', label: 'Specific Zone' },
];

const COLUMN_OPTIONS = [
  { id: 'daily', label: 'Time Bucket: Daily' },
  { id: 'hourly', label: 'Time Bucket: Hourly' },
  { id: 'weekly', label: 'Time Bucket: Weekly' },
];

const VALUE_OPTIONS = [
  { id: 'visits', label: 'Total Visits (Sum)' },
  { id: 'avg_duration', label: 'Avg Duration (min)' },
  { id: 'overstay', label: 'Overstay Count' },
];

export const VisitLogsPivotPage: React.FC = () => {
  const [rowFields, setRowFields] = useState<string[]>(['floor', 'purpose']);
  const [colField, setColField] = useState<string>('daily');
  const [valFields, setValFields] = useState<string[]>(['visits', 'avg_duration']);
  const [pivot, setPivot] = useState<PivotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({
    'Level 1 — Lobby & Reception': true,
    'Level 2 — Meeting Rooms': true,
    'Level 3 — Server & R&D Lab': true,
    'Level 4 — Executive Suites & Offices': false,
  });
  const [showConfigBar, setShowConfigBar] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getPivot({ rows: rowFields, columns: colField, values: valFields })
      .then((res) => {
        if (!cancelled) {
          setPivot(res);
          // Auto-expand first 3 parent rows if dimensions changed
          setExpandedKeys((prev) => {
            const next = { ...prev };
            res.rows.slice(0, 3).forEach((r) => {
              if (next[r.key] === undefined) next[r.key] = true;
            });
            return next;
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rowFields, colField, valFields]);

  const toggleRowExpand = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const removeRowField = (id: string) => {
    if (rowFields.length <= 1) return;
    setRowFields((prev) => prev.filter((f) => f !== id));
  };

  const addRowField = (id: string) => {
    if (!rowFields.includes(id)) {
      setRowFields((prev) => [...prev, id]);
    }
  };

  const removeValField = (id: string) => {
    if (valFields.length <= 1) return;
    setValFields((prev) => prev.filter((f) => f !== id));
  };

  const addValField = (id: string) => {
    if (!valFields.includes(id)) {
      setValFields((prev) => [...prev, id]);
    }
  };

  const labelForRow = (id: string) => ROW_OPTIONS.find((o) => o.id === id)?.label || id;
  const labelForVal = (id: string) => VALUE_OPTIONS.find((o) => o.id === id)?.label || id;
  const labelForCol = (id: string) => COLUMN_OPTIONS.find((o) => o.id === id)?.label || id;

  const showVisits = valFields.includes('visits');
  const showAvgDur = valFields.includes('avg_duration');
  const showOverstay = valFields.includes('overstay');
  const subColCount = (showVisits ? 1 : 0) + (showAvgDur ? 1 : 0) + (showOverstay ? 1 : 0);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[26px] font-bold tracking-tight text-[#1E1B39]">
          Visit Analytics & Pivot Grid
        </h1>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowConfigBar((s) => !s)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#EAE7F2] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1E1B39] shadow-2xs hover:border-[#7C6EE6] cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#6E6A85]" />
            Configure Fields
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/api/analytics/export';
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-[#EAE7F2] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#1E1B39] shadow-2xs hover:border-[#7C6EE6] cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#6E6A85]" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Pivot Field Configuration Bar */}
      {showConfigBar && (
        <div className="vms-card px-5 py-3.5 space-y-2.5">
          <div className="text-[12.5px] font-semibold text-[#1E1B39]">Pivot Field Configuration</div>
          <div className="flex flex-wrap items-center gap-y-2.5 gap-x-4 text-[12px]">
            {/* Rows */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#6E6A85] mr-1">Rows:</span>
              {rowFields.map((rf) => (
                <span
                  key={rf}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECFD] border border-[#DFDAFB] px-2.5 py-1 text-[11.5px] font-medium text-[#3D347F]"
                >
                  {labelForRow(rf)}
                  {rowFields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeRowField(rf)}
                      className="text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              <Popover positioning="below-start">
                <PopoverTrigger disableButtonEnhancement>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-[#EAE7F2] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#4B4665] hover:border-[#7C6EE6] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add
                  </button>
                </PopoverTrigger>
                <PopoverSurface className="!p-1.5 !rounded-xl !border !border-[#EAE7F2] bg-white">
                  <div className="flex flex-col min-w-[160px]">
                    {ROW_OPTIONS.filter((o) => !rowFields.includes(o.id)).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => addRowField(opt.id)}
                        className="text-left px-3 py-1.5 rounded-lg text-[12px] text-[#1E1B39] hover:bg-[#F5F3FF] cursor-pointer"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </PopoverSurface>
              </Popover>
            </div>

            <span className="hidden md:inline-block h-4 w-px bg-[#E5E2EF]" />

            {/* Columns */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#6E6A85] mr-1">Columns:</span>
              <Popover positioning="below-start">
                <PopoverTrigger disableButtonEnhancement>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECFD] border border-[#DFDAFB] px-2.5 py-1 text-[11.5px] font-medium text-[#3D347F] cursor-pointer"
                  >
                    {labelForCol(colField)}
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </PopoverTrigger>
                <PopoverSurface className="!p-1.5 !rounded-xl !border !border-[#EAE7F2] bg-white">
                  <div className="flex flex-col min-w-[170px]">
                    {COLUMN_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setColField(opt.id)}
                        className={`text-left px-3 py-1.5 rounded-lg text-[12px] cursor-pointer ${
                          colField === opt.id
                            ? 'bg-[#EFECFD] font-semibold text-[#3D347F]'
                            : 'text-[#1E1B39] hover:bg-[#F5F3FF]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </PopoverSurface>
              </Popover>
            </div>

            <span className="hidden md:inline-block h-4 w-px bg-[#E5E2EF]" />

            {/* Values */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-[#6E6A85] mr-1">Values:</span>
              {valFields.map((vf) => (
                <span
                  key={vf}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EFECFD] border border-[#DFDAFB] px-2.5 py-1 text-[11.5px] font-medium text-[#3D347F]"
                >
                  {labelForVal(vf)}
                  {valFields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeValField(vf)}
                      className="text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              <Popover positioning="below-start">
                <PopoverTrigger disableButtonEnhancement>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-[#EAE7F2] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#4B4665] hover:border-[#7C6EE6] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    Add
                  </button>
                </PopoverTrigger>
                <PopoverSurface className="!p-1.5 !rounded-xl !border !border-[#EAE7F2] bg-white">
                  <div className="flex flex-col min-w-[160px]">
                    {VALUE_OPTIONS.filter((o) => !valFields.includes(o.id)).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => addValField(opt.id)}
                        className="text-left px-3 py-1.5 rounded-lg text-[12px] text-[#1E1B39] hover:bg-[#F5F3FF] cursor-pointer"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </PopoverSurface>
              </Popover>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Split: Pivot Grid (9 cols) + Pivot Summary Sidebar (3 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Pivot Data Grid */}
        <div className="xl:col-span-9 vms-card overflow-hidden">
          {loading && !pivot ? (
            <div className="p-10 text-center text-[13px] text-[#6E6A85]">
              Aggregating server-side SQL pivot matrix...
            </div>
          ) : pivot ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="bg-[#FAF9FD] border-b border-[#EAE7F2]">
                    <th
                      rowSpan={2}
                      className="px-4 py-3 font-semibold text-[#1E1B39] min-w-[260px] border-r border-[#EAE7F2] align-middle"
                    >
                      {rowFields.map(labelForRow).join(' & ')}
                    </th>
                    {pivot.columns.map((col) => (
                      <th
                        key={col.key}
                        colSpan={subColCount}
                        className="px-3 py-2 text-center font-semibold text-[#1E1B39] border-r border-[#EAE7F2] whitespace-nowrap"
                      >
                        {col.label}
                      </th>
                    ))}
                    <th
                      colSpan={subColCount}
                      className="px-3 py-2 text-center font-semibold text-[#1E1B39] bg-[#F5F3FB] whitespace-nowrap"
                    >
                      Total / Summary
                    </th>
                  </tr>
                  <tr className="bg-[#FAF9FD] border-b border-[#EAE7F2] text-[11px] font-medium text-[#6E6A85]">
                    {[...pivot.columns, { key: '__summary', label: 'Summary' }].map((col) => (
                      <React.Fragment key={col.key}>
                        {showVisits && (
                          <th className="px-2.5 py-1.5 text-right whitespace-nowrap border-l border-[#F0EDF7]">
                            Visits
                          </th>
                        )}
                        {showAvgDur && (
                          <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Avg Dur (m)</th>
                        )}
                        {showOverstay && (
                          <th className="px-2.5 py-1.5 text-right whitespace-nowrap">Overstay</th>
                        )}
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2EFF9]">
                  {pivot.rows.map((parent) => {
                    const isExpanded = Boolean(expandedKeys[parent.key]);
                    const hasChildren = parent.children && parent.children.length > 0;

                    return (
                      <React.Fragment key={parent.key}>
                        {/* Parent Row */}
                        <tr
                          onClick={() => hasChildren && toggleRowExpand(parent.key)}
                          className={`bg-white hover:bg-[#FAF9FD] transition-colors ${
                            hasChildren ? 'cursor-pointer' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5 font-semibold text-[#1E1B39] border-r border-[#F0EDF7] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {hasChildren ? (
                                isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-[#6E6A85]" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5 text-[#6E6A85]" />
                                )
                              ) : (
                                <span className="w-3.5 inline-block" />
                              )}
                              {parent.label}
                            </span>
                          </td>
                          {pivot.columns.map((col) => {
                            const c = parent.cells[col.key] || {
                              visits: 0,
                              avgDuration: 0,
                              overstay: 0,
                            };
                            return (
                              <React.Fragment key={col.key}>
                                {showVisits && (
                                  <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-[#1E1B39] border-l border-[#F4F2FA]">
                                    {c.visits}
                                  </td>
                                )}
                                {showAvgDur && (
                                  <td className="px-2.5 py-2.5 text-right tabular-nums text-[#4B4665]">
                                    {c.avgDuration}m
                                  </td>
                                )}
                                {showOverstay && (
                                  <td className="px-2.5 py-2.5 text-right tabular-nums text-[#B45309]">
                                    {c.overstay}
                                  </td>
                                )}
                              </React.Fragment>
                            );
                          })}
                          {showVisits && (
                            <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[#1E1B39] bg-[#FAF9FD] border-l border-[#F0EDF7]">
                              {parent.summary.visits}
                            </td>
                          )}
                          {showAvgDur && (
                            <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-[#4B4665] bg-[#FAF9FD]">
                              {parent.summary.avgDuration}m
                            </td>
                          )}
                          {showOverstay && (
                            <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-[#B45309] bg-[#FAF9FD]">
                              {parent.summary.overstay}
                            </td>
                          )}
                        </tr>

                        {/* Child Rows */}
                        {isExpanded &&
                          parent.children.map((child) => (
                            <tr key={child.key} className="bg-[#FDFCFE] hover:bg-[#F7F5FC]">
                              <td className="pl-10 pr-4 py-2 text-[#4B4665] border-r border-[#F0EDF7] whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
                                  <ChevronRight className="w-3 h-3 text-[#A5A0B8]" />
                                  {child.label}
                                </span>
                              </td>
                              {pivot.columns.map((col) => {
                                const c = child.cells[col.key] || {
                                  visits: 0,
                                  avgDuration: 0,
                                  overstay: 0,
                                };
                                return (
                                  <React.Fragment key={col.key}>
                                    {showVisits && (
                                      <td className="px-2.5 py-2 text-right tabular-nums text-[#4B4665] border-l border-[#F4F2FA]">
                                        {c.visits}
                                      </td>
                                    )}
                                    {showAvgDur && (
                                      <td className="px-2.5 py-2 text-right tabular-nums text-[#6E6A85]">
                                        {c.avgDuration}m
                                      </td>
                                    )}
                                    {showOverstay && (
                                      <td className="px-2.5 py-2 text-right tabular-nums text-[#B45309]">
                                        {c.overstay}
                                      </td>
                                    )}
                                  </React.Fragment>
                                );
                              })}
                              {showVisits && (
                                <td className="px-2.5 py-2 text-right font-medium tabular-nums text-[#1E1B39] bg-[#FAF9FD] border-l border-[#F0EDF7]">
                                  {child.summary.visits}
                                </td>
                              )}
                              {showAvgDur && (
                                <td className="px-2.5 py-2 text-right tabular-nums text-[#6E6A85] bg-[#FAF9FD]">
                                  {child.summary.avgDuration}m
                                </td>
                              )}
                              {showOverstay && (
                                <td className="px-2.5 py-2 text-right tabular-nums text-[#B45309] bg-[#FAF9FD]">
                                  {child.summary.overstay}
                                </td>
                              )}
                            </tr>
                          ))}
                      </React.Fragment>
                    );
                  })}

                  {/* Soft Pastel Grand Total Row */}
                  <tr className="bg-[#EFEBFD] font-bold text-[#1E1B39] border-t-2 border-[#DED7F9]">
                    <td className="px-4 py-3 border-r border-[#DED7F9] whitespace-nowrap">
                      {pivot.grandTotal.label}
                    </td>
                    {pivot.columns.map((col) => {
                      const c = pivot.grandTotal.cells[col.key] || {
                        visits: 0,
                        avgDuration: 0,
                        overstay: 0,
                      };
                      return (
                        <React.Fragment key={col.key}>
                          {showVisits && (
                            <td className="px-2.5 py-3 text-right tabular-nums border-l border-[#E4DDFB]">
                              {c.visits}
                            </td>
                          )}
                          {showAvgDur && (
                            <td className="px-2.5 py-3 text-right tabular-nums">{c.avgDuration}m</td>
                          )}
                          {showOverstay && (
                            <td className="px-2.5 py-3 text-right tabular-nums">{c.overstay}</td>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {showVisits && (
                      <td className="px-2.5 py-3 text-right tabular-nums border-l border-[#E4DDFB]">
                        {pivot.grandTotal.summary.visits.toLocaleString()}
                      </td>
                    )}
                    {showAvgDur && (
                      <td className="px-2.5 py-3 text-right tabular-nums">
                        {pivot.grandTotal.summary.avgDuration}m
                      </td>
                    )}
                    {showOverstay && (
                      <td className="px-2.5 py-3 text-right tabular-nums">
                        {pivot.grandTotal.summary.overstay}
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        {/* Right Sidebar: Pivot Summary */}
        <div className="xl:col-span-3 vms-card p-5 space-y-5">
          <div>
            <h2 className="text-[16px] font-semibold text-[#1E1B39]">Pivot Summary</h2>
            <p className="text-[12px] text-[#6E6A85] mt-0.5">Summary Stats</p>
          </div>

          {pivot && (
            <>
              <div className="space-y-3 text-[13px] border-b border-[#F2EFF9] pb-4">
                <div className="flex items-center justify-between">
                  <span className="text-[#4B4665]">Active RFID</span>
                  <span className="font-bold tabular-nums text-[#1E1B39]">
                    {pivot.sidebar.summaryStats.activeRfid.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4B4665]">Face Recog Hits</span>
                  <span className="font-bold tabular-nums text-[#1E1B39]">
                    {pivot.sidebar.summaryStats.faceRecogHits.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4B4665]">Valid e-KTP Maps</span>
                  <span className="font-bold tabular-nums text-[#1E1B39]">
                    {pivot.sidebar.summaryStats.validKtpPct}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="text-[13.5px] font-semibold text-[#1E1B39] mb-2">
                  Purpose Distribution
                </h3>
                <div className="flex items-center gap-3">
                  <div className="w-28 h-28 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pivot.sidebar.purposeDistribution}
                          dataKey="count"
                          nameKey="purpose"
                          innerRadius={28}
                          outerRadius={48}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {pivot.sidebar.purposeDistribution.map((entry) => (
                            <Cell key={entry.purpose} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #EAE7F2',
                            fontSize: '11.5px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    {pivot.sidebar.purposeDistribution.map((p) => (
                      <div key={p.purpose} className="flex items-center justify-between text-[12px]">
                        <span className="flex items-center gap-1.5 text-[#4B4665] truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          {p.purpose}
                        </span>
                        <span className="font-semibold tabular-nums text-[#1E1B39]">{p.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
