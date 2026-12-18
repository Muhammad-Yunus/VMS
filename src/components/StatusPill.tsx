import React from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock } from 'lucide-react';

interface StatusPillProps {
  status: string;
  label?: string;
  showIcon?: boolean;
}

export const StatusPill: React.FC<StatusPillProps> = ({ status, label, showIcon = false }) => {
  const norm = status.toUpperCase();

  let bg = 'bg-[#F1F0F6]';
  let text = 'text-[#5E5A75]';
  let border = 'border-[#E5E2EF]';
  let display = label || status;
  let Icon = Clock;

  if (
    norm === 'INSIDE' ||
    norm === 'ACTIVE_INSIDE' ||
    norm === 'APPROVED' ||
    norm === 'GRANTED' ||
    norm === 'ONLINE' ||
    norm === 'KTP_MAPPED' ||
    norm === 'ACTIVE' ||
    norm === 'ENROLLED'
  ) {
    bg = 'bg-[#E8F8EE]';
    text = 'text-[#15803D]';
    border = 'border-[#C6F0D6]';
    Icon = CheckCircle2;
    if (!label) {
      if (norm === 'INSIDE') display = 'Inside Building';
      else if (norm === 'GRANTED') display = 'Access Granted';
      else if (norm === 'ONLINE') display = 'Online';
    }
  } else if (norm === 'OVERSTAY') {
    bg = 'bg-[#FEF3C7]';
    text = 'text-[#B45309]';
    border = 'border-[#FDE68A]';
    Icon = AlertTriangle;
    if (!label) display = 'Overstay';
  } else if (norm === 'DENIED' || norm === 'REVOKED' || norm === 'OFFLINE') {
    bg = 'bg-[#FEECEC]';
    text = 'text-[#DC2626]';
    border = 'border-[#FECACA]';
    Icon = XCircle;
    if (!label) {
      if (norm === 'DENIED') display = 'Denied';
      else if (norm === 'REVOKED') display = 'Revoked';
      else if (norm === 'OFFLINE') display = 'Offline';
    }
  } else if (norm === 'CHECKED_OUT' || norm === 'COMPLETED') {
    bg = 'bg-[#F1F0F6]';
    text = 'text-[#5E5A75]';
    border = 'border-[#E4E1EE]';
    if (!label) display = norm === 'CHECKED_OUT' ? 'Checked Out' : 'Completed';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-4 whitespace-nowrap shrink-0 ${bg} ${text} ${border}`}
    >
      {showIcon && <Icon className="w-3 h-3 shrink-0" />}
      {display}
    </span>
  );
};
