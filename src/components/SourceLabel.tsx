import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileSpreadsheet,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { DataSourceType } from '../types/nexora';

export const DataSourceTag: React.FC<{
  source: DataSourceType;
  className?: string;
}> = ({ source, className = '' }) => {
  if (source === 'organiser') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 whitespace-nowrap shrink-0 ${className}`}
      >
        <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
        <span>Organiser Dataset</span>
      </span>
    );
  }
  if (source === 'bundled_synthetic') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0 ${className}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
        <span>BUILT-IN SYNTHETIC DATA</span>
      </span>
    );
  }
  if (source === 'mixed') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0 ${className}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
        <span>MIXED CSV + SYNTHETIC DATA</span>
      </span>
    );
  }
  if (source === 'synthetic_preview') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap shrink-0 ${className}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
        <span>Synthetic Practice Data (Not Organiser CSV)</span>
      </span>
    );
  }
  if (source === 'demonstration') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 ${className}`}
      >
        <Database className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
        <span>DEMONSTRATION DATA</span>
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 whitespace-nowrap shrink-0 ${className}`}
    >
      <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
      <span>USER-ENTERED</span>
    </span>
  );
};

export type SemanticTone = 'nominal' | 'warning' | 'critical' | 'neutral';

export const SemanticStatusText: React.FC<{
  tone: SemanticTone;
  label: string;
  className?: string;
}> = ({ tone, label, className = '' }) => {
  const config: Record<
    SemanticTone,
    { text: string; bg: string; border: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    nominal: {
      text: 'text-emerald-800',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      Icon: CheckCircle2,
    },
    warning: {
      text: 'text-amber-800',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      Icon: Clock,
    },
    critical: {
      text: 'text-red-800',
      bg: 'bg-red-50',
      border: 'border-red-200',
      Icon: ShieldAlert,
    },
    neutral: {
      text: 'text-slate-700',
      bg: 'bg-slate-100',
      border: 'border-slate-200',
      Icon: Database,
    },
  };

  const { text, bg, border, Icon } = config[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap shrink-0 ${bg} ${text} ${border} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
