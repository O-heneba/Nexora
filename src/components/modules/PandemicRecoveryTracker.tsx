import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OrganiserDatasetState, PandemicPhase } from '../../types/nexora';
import { formatCurrency, formatNumber } from '../../utils/statistics';
import { OrganiserDataGate } from '../OrganiserDataGate';
import { DataSourceTag } from '../SourceLabel';

interface Props {
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
}

const PHASES: Array<{ key: PandemicPhase; subtitle: string }> = [
  { key: 'Pre-pandemic', subtitle: '2018 Q1–2020 Q1' },
  { key: 'Acute pandemic', subtitle: '2020 Q2–2021 Q3' },
  { key: 'Recovery', subtitle: '2021 Q4–2022 Q4' },
  { key: 'Post-pandemic', subtitle: '2023 Q1–2024 Q4' },
];

type RecoveryMetric =
  | 'icuOccupancyPct'
  | 'electiveWaitDays'
  | 'ed4hrPerformancePct'
  | 'avgLengthOfStayDays'
  | 'spendingPerCapita';

const METRICS: Array<{
  key: RecoveryMetric;
  label: string;
  unit: string;
  decimals: number;
  isCurrency?: boolean;
}> = [
  { key: 'icuOccupancyPct', label: 'ICU occupancy', unit: '%', decimals: 1 },
  { key: 'electiveWaitDays', label: 'Elective waiting time', unit: 'days', decimals: 0 },
  { key: 'ed4hrPerformancePct', label: 'ED 4-hour performance', unit: '%', decimals: 1 },
  { key: 'avgLengthOfStayDays', label: 'Average length of stay', unit: 'days', decimals: 2 },
  { key: 'spendingPerCapita', label: 'Healthcare spending per capita', unit: 'USD', decimals: 0, isCurrency: true },
];

export const PandemicRecoveryTracker: React.FC<Props> = ({
  dataset,
  onDatasetUpdate,
  onDatasetClear,
}) => {
  const [countryA, setCountryA] = useState<string>('ALL');
  const [countryB, setCountryB] = useState<string>('NONE');
  const [metric, setMetric] = useState<RecoveryMetric>('icuOccupancyPct');

  const countries = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.records.map((r) => r.countryName))).sort();
  }, [dataset]);

  const computePhaseAverages = (countryFilter: string) => {
    if (!dataset) return [];
    return PHASES.map((phase) => {
      const rows = dataset.records.filter(
        (r) =>
          r.pandemicPhase === phase.key &&
          (countryFilter === 'ALL' || r.countryName === countryFilter)
      );
      const meanOf = (fn: (r: (typeof rows)[0]) => number | null): number | null => {
        const valid = rows.map(fn).filter((v): v is number => v !== null && Number.isFinite(v));
        if (valid.length === 0) return null;
        return valid.reduce((a, b) => a + b, 0) / valid.length;
      };
      return {
        phase: phase.key,
        subtitle: phase.subtitle,
        n: rows.length,
        icuOccupancyPct: meanOf((r) => r.icuOccupancyPct),
        electiveWaitDays: meanOf((r) => r.electiveWaitDays),
        ed4hrPerformancePct: meanOf((r) => r.ed4hrPerformancePct),
        avgLengthOfStayDays: meanOf((r) => r.avgLengthOfStayDays),
        spendingPerCapita: meanOf((r) => r.spendingPerCapita),
      };
    });
  };

  const phaseDataA = useMemo(() => computePhaseAverages(countryA), [dataset, countryA]);
  const phaseDataB = useMemo(
    () => (countryB !== 'NONE' ? computePhaseAverages(countryB) : []),
    [dataset, countryB]
  );

  const chartData = useMemo(() => {
    return PHASES.map((p, idx) => {
      const aVal = phaseDataA[idx]?.[metric] ?? null;
      const bVal = countryB !== 'NONE' ? phaseDataB[idx]?.[metric] ?? null : undefined;
      return {
        phase: `${p.key}\n(${p.subtitle})`,
        shortPhase: p.key,
        subtitle: p.subtitle,
        [countryA === 'ALL' ? 'All Countries (Mean)' : countryA]:
          aVal !== null ? Number(aVal.toFixed(2)) : null,
        ...(countryB !== 'NONE'
          ? { [countryB]: bVal !== null && bVal !== undefined ? Number(bVal.toFixed(2)) : null }
          : {}),
      };
    });
  }, [phaseDataA, phaseDataB, metric, countryA, countryB]);

  const countryComparisonTable = useMemo(() => {
    if (!dataset) return [];
    return countries.map((c) => {
      const rows = dataset.records.filter((r) => r.countryName === c);
      const meanPhase = (phase: PandemicPhase) => {
        const pRows = rows.filter((r) => r.pandemicPhase === phase);
        const vals = pRows
          .map((r) => r[metric])
          .filter((v): v is number => v !== null && Number.isFinite(v));
        return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      };
      const pre = meanPhase('Pre-pandemic');
      const acute = meanPhase('Acute pandemic');
      const recovery = meanPhase('Recovery');
      const post = meanPhase('Post-pandemic');
      const deltaPostVsPre = pre !== null && post !== null ? post - pre : null;
      return { country: c, pre, acute, recovery, post, deltaPostVsPre };
    });
  }, [dataset, countries, metric]);

  if (!dataset || dataset.records.length === 0) {
    return (
      <OrganiserDataGate
        moduleTitle="Module 3: Pandemic Recovery Tracker"
        moduleDescription="Compare health system indicators across Pre-pandemic (2018 Q1–2020 Q1), Acute pandemic (2020 Q2–2021 Q3), Recovery (2021 Q4–2022 Q4), and Post-pandemic (2023 Q1–2024 Q4) phases."
        dataset={dataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
      />
    );
  }

  const metricMeta = METRICS.find((m) => m.key === metric) ?? METRICS[0];
  const preVal = phaseDataA[0]?.[metric] ?? null;
  const postVal = phaseDataA[3]?.[metric] ?? null;
  const netDelta = preVal !== null && postVal !== null ? postVal - preVal : null;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Pandemic Recovery Tracker
            </h2>
            <DataSourceTag source={dataset.origin} />
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Compares healthcare performance across the four defined COVID-19 recovery periods (2018 Q1–2024 Q4).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="rec-metric" className="text-xs font-medium text-slate-600">
              Indicator
            </label>
            <select
              id="rec-metric"
              value={metric}
              onChange={(e) => setMetric(e.target.value as RecoveryMetric)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rec-country-a" className="text-xs font-medium text-slate-600">
              Primary Country / Cohort
            </label>
            <select
              id="rec-country-a"
              value={countryA}
              onChange={(e) => setCountryA(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="ALL">All Countries (Mean)</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="rec-country-b" className="text-xs font-medium text-slate-600">
              Compare Against
            </label>
            <select
              id="rec-country-b"
              value={countryB}
              onChange={(e) => setCountryB(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="NONE">No comparison country</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Four Phase Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {phaseDataA.map((p) => (
          <div key={p.phase} className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-semibold text-slate-900">{p.phase}</div>
            <div className="text-[11px] text-slate-500">{p.subtitle}</div>
            <div className="text-2xl font-semibold text-slate-900 mt-2 tabular-nums">
              {metricMeta.isCurrency
                ? formatCurrency(p[metric], metricMeta.decimals)
                : `${formatNumber(p[metric], metricMeta.decimals)} ${metricMeta.unit}`}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">{p.n} observations</div>
          </div>
        ))}

        <div className="bg-slate-900 text-white rounded-lg p-4">
          <div className="text-xs font-semibold text-slate-200">Post vs Pre Shift</div>
          <div className="text-[11px] text-slate-400">2023–24 minus 2018–20 Q1</div>
          <div className="text-2xl font-semibold mt-2 tabular-nums">
            {netDelta === null
              ? '—'
              : `${netDelta > 0 ? '+' : ''}${
                  metricMeta.isCurrency
                    ? formatCurrency(netDelta, metricMeta.decimals)
                    : `${formatNumber(netDelta, metricMeta.decimals)} ${metricMeta.unit}`
                }`}
          </div>
          <div className="text-xs text-slate-300 mt-1 truncate">
            {countryA === 'ALL' ? 'All countries' : countryA}
          </div>
        </div>
      </div>

      {/* Period Comparison Chart */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Four-Phase Comparison: {metricMeta.label}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Period averages grouped by pandemic phase ({metricMeta.unit})
          </p>
        </div>
        <div className="h-80 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="shortPhase" tick={{ fontSize: 12, fill: '#334155' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar
                dataKey={countryA === 'ALL' ? 'All Countries (Mean)' : countryA}
                fill="#0B1F3A"
                radius={[3, 3, 0, 0]}
              />
              {countryB !== 'NONE' && (
                <Bar dataKey={countryB} fill="#0D9488" radius={[3, 3, 0, 0]} />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Country-by-Country Recovery Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Country-by-Country Recovery Breakdown: {metricMeta.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean values per phase and net post-pandemic change compared against pre-pandemic baseline
            </p>
          </div>
          <DataSourceTag source={dataset.origin} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Country</th>
                <th className="py-2.5 px-3 font-semibold text-right">Pre-pandemic</th>
                <th className="py-2.5 px-3 font-semibold text-right">Acute pandemic</th>
                <th className="py-2.5 px-3 font-semibold text-right">Recovery</th>
                <th className="py-2.5 px-3 font-semibold text-right">Post-pandemic</th>
                <th className="py-2.5 px-4 font-semibold text-right">Net Change (Post - Pre)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {countryComparisonTable.map((row) => (
                <tr key={row.country} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-medium text-slate-900">{row.country}</td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {metricMeta.isCurrency ? formatCurrency(row.pre, 0) : formatNumber(row.pre, metricMeta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {metricMeta.isCurrency ? formatCurrency(row.acute, 0) : formatNumber(row.acute, metricMeta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {metricMeta.isCurrency ? formatCurrency(row.recovery, 0) : formatNumber(row.recovery, metricMeta.decimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono">
                    {metricMeta.isCurrency ? formatCurrency(row.post, 0) : formatNumber(row.post, metricMeta.decimals)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                    {row.deltaPostVsPre === null
                      ? '—'
                      : `${row.deltaPostVsPre > 0 ? '+' : ''}${
                          metricMeta.isCurrency
                            ? formatCurrency(row.deltaPostVsPre, 0)
                            : formatNumber(row.deltaPostVsPre, metricMeta.decimals)
                        }`}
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
