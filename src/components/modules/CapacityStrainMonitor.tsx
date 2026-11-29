import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import { OrganiserDatasetState } from '../../types/nexora';
import { formatNumber } from '../../utils/statistics';
import { OrganiserDataGate } from '../OrganiserDataGate';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
}

const WEIGHTS = {
  icu: 0.3,
  beds: 0.2,
  ed: 0.2,
  wait: 0.15,
  alos: 0.15,
};

export const CapacityStrainMonitor: React.FC<Props> = ({
  dataset,
  onDatasetUpdate,
  onDatasetClear,
}) => {
  const [selectedCountry, setSelectedCountry] = useState<string>('ALL');
  const [showComposite, setShowComposite] = useState<boolean>(false);

  const countries = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.records.map((r) => r.countryName))).sort();
  }, [dataset]);

  // Compute latest available snapshot per country
  const countryProfiles = useMemo(() => {
    if (!dataset) return [];
    const byCountry = new Map<string, typeof dataset.records>();
    for (const r of dataset.records) {
      const list = byCountry.get(r.countryName) ?? [];
      list.push(r);
      byCountry.set(r.countryName, list);
    }

    const latestList = Array.from(byCountry.entries()).map(([countryName, rows]) => {
      const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
      const latest = sorted[sorted.length - 1];
      const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
      return {
        countryName,
        latest,
        prev,
      };
    });

    // Compute cohort min-max ranges for optional transparent composite score
    const validVals = (fn: (r: (typeof latestList)[0]['latest']) => number | null) =>
      latestList.map((p) => fn(p.latest)).filter((v): v is number => v !== null);

    const range = (vals: number[]) => ({
      min: vals.length ? Math.min(...vals) : 0,
      max: vals.length ? Math.max(...vals) : 1,
    });

    const icuRange = range(validVals((r) => r.icuOccupancyPct));
    const bedsRange = range(validVals((r) => r.bedsPer1000));
    const edRange = range(validVals((r) => r.ed4hrPerformancePct));
    const waitRange = range(validVals((r) => r.electiveWaitDays));
    const alosRange = range(validVals((r) => r.avgLengthOfStayDays));

    const normHighBad = (v: number | null, r: { min: number; max: number }) => {
      if (v === null || r.max === r.min) return null;
      return (v - r.min) / (r.max - r.min);
    };
    const normLowBad = (v: number | null, r: { min: number; max: number }) => {
      if (v === null || r.max === r.min) return null;
      return (r.max - v) / (r.max - r.min);
    };

    return latestList.map(({ countryName, latest, prev }) => {
      const reasons: string[] = [];
      if (latest.icuOccupancyPct !== null && latest.icuOccupancyPct >= 85) {
        reasons.push(
          `ICU occupancy at ${formatNumber(latest.icuOccupancyPct, 1)}% (exceeds 85% critical buffer threshold)`
        );
      }
      if (latest.bedsPer1000 !== null && latest.bedsPer1000 < 3.0) {
        reasons.push(
          `Low acute bed supply at ${formatNumber(latest.bedsPer1000, 2)} beds per 1,000 (below 3.0 benchmark)`
        );
      }
      if (latest.ed4hrPerformancePct !== null && latest.ed4hrPerformancePct < 75) {
        reasons.push(
          `ED 4-hour performance at ${formatNumber(latest.ed4hrPerformancePct, 1)}% (below 75% operational target)`
        );
      }
      if (latest.electiveWaitDays !== null && latest.electiveWaitDays >= 75) {
        reasons.push(
          `Extended elective waiting time of ${formatNumber(latest.electiveWaitDays, 0)} days (>= 75 days)`
        );
      }
      if (
        latest.avgLengthOfStayDays !== null &&
        prev?.avgLengthOfStayDays !== null &&
        prev?.avgLengthOfStayDays !== undefined &&
        latest.avgLengthOfStayDays - prev.avgLengthOfStayDays >= 0.4
      ) {
        reasons.push(
          `Average length of stay rose by +${formatNumber(
            latest.avgLengthOfStayDays - prev.avgLengthOfStayDays,
            2
          )} days vs prior period`
        );
      }

      // Optional normalized composite index (only computed if all 5 indicators exist or weighted over available)
      const components = [
        { val: normHighBad(latest.icuOccupancyPct, icuRange), w: WEIGHTS.icu },
        { val: normLowBad(latest.bedsPer1000, bedsRange), w: WEIGHTS.beds },
        { val: normLowBad(latest.ed4hrPerformancePct, edRange), w: WEIGHTS.ed },
        { val: normHighBad(latest.electiveWaitDays, waitRange), w: WEIGHTS.wait },
        { val: normHighBad(latest.avgLengthOfStayDays, alosRange), w: WEIGHTS.alos },
      ];
      const availableWeight = components.reduce((s, c) => (c.val !== null ? s + c.w : s), 0);
      const compositeScore =
        availableWeight > 0
          ? (components.reduce((s, c) => (c.val !== null ? s + c.val * c.w : s), 0) /
              availableWeight) *
            100
          : null;

      return {
        countryName,
        periodLabel: latest.periodLabel,
        icuOccupancyPct: latest.icuOccupancyPct,
        bedsPer1000: latest.bedsPer1000,
        ed4hrPerformancePct: latest.ed4hrPerformancePct,
        electiveWaitDays: latest.electiveWaitDays,
        avgLengthOfStayDays: latest.avgLengthOfStayDays,
        reasons,
        pressureLevel:
          reasons.length >= 2 ? 'High Pressure' : reasons.length === 1 ? 'Elevated Watch' : 'Within Benchmarks',
        compositeScore,
      };
    });
  }, [dataset]);

  const trendSeries = useMemo(() => {
    if (!dataset) return [];
    const byPeriod = new Map<
      string,
      {
        periodLabel: string;
        sortOrder: number;
        icuSum: number;
        icuCount: number;
        edSum: number;
        edCount: number;
        waitSum: number;
        waitCount: number;
      }
    >();

    for (const r of dataset.records) {
      if (selectedCountry !== 'ALL' && r.countryName !== selectedCountry) continue;
      const cur = byPeriod.get(r.periodLabel) ?? {
        periodLabel: r.periodLabel,
        sortOrder: r.sortOrder,
        icuSum: 0,
        icuCount: 0,
        edSum: 0,
        edCount: 0,
        waitSum: 0,
        waitCount: 0,
      };
      if (r.icuOccupancyPct !== null) {
        cur.icuSum += r.icuOccupancyPct;
        cur.icuCount++;
      }
      if (r.ed4hrPerformancePct !== null) {
        cur.edSum += r.ed4hrPerformancePct;
        cur.edCount++;
      }
      if (r.electiveWaitDays !== null) {
        cur.waitSum += r.electiveWaitDays;
        cur.waitCount++;
      }
      byPeriod.set(r.periodLabel, cur);
    }

    return Array.from(byPeriod.values())
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((d) => ({
        periodLabel: d.periodLabel,
        icuOccupancyPct: d.icuCount ? Number((d.icuSum / d.icuCount).toFixed(1)) : null,
        ed4hrPerformancePct: d.edCount ? Number((d.edSum / d.edCount).toFixed(1)) : null,
        electiveWaitDays: d.waitCount ? Number((d.waitSum / d.waitCount).toFixed(1)) : null,
      }));
  }, [dataset, selectedCountry]);

  const aiForecast = useMemo(() => {
    const icu = linearRegressionForecast(
      trendSeries.map((point) => point.icuOccupancyPct)
    );
    const ed = linearRegressionForecast(
      trendSeries.map((point) => point.ed4hrPerformancePct)
    );
    const wait = linearRegressionForecast(
      trendSeries.map((point) => point.electiveWaitDays)
    );

    const forecasts: MlForecastPoint[] = [
      {
        label: 'ICU occupancy',
        unit: '%',
        forecast: icu.forecast,
        current: trendSeries.at(-1)?.icuOccupancyPct ?? 0,
        change: icu.change,
        confidence: icu.confidence,
        direction: icu.direction,
        sufficientData: icu.sufficientData,
      },
      {
        label: 'ED 4-hour performance',
        unit: '%',
        forecast: ed.forecast,
        current: trendSeries.at(-1)?.ed4hrPerformancePct ?? 0,
        change: ed.change,
        direction: ed.direction,
        confidence: ed.confidence,
        sufficientData: ed.sufficientData,
      },
      {
        label: 'Elective wait',
        unit: 'd',
        forecast: wait.forecast,
        current: trendSeries.at(-1)?.electiveWaitDays ?? 0,
        change: wait.change,
        direction: wait.direction,
        confidence: wait.confidence,
        sufficientData: wait.sufficientData,
      },
    ];

    const riskiest = [
      icu.sufficientData && icu.forecast >= 85
        ? 'ICU occupancy is projected above the 85% critical buffer threshold'
        : null,
      ed.sufficientData && ed.forecast < 75
        ? 'ED 4-hour performance is projected below the 75% operational target'
        : null,
      wait.sufficientData && wait.forecast >= 75
        ? 'elective waiting time is projected to reach 75 days or more'
        : null,
    ].filter((item): item is string => item !== null);

    return {
      forecasts,
      summary: riskiest.length
        ? `${riskiest.join('; ')} for the next period. This is an indicative trend projection, not a clinical forecast or confirmed outcome.`
        : 'No major direct threshold breach is indicated in the next-period linear trend. Continue routine monitoring because the model may miss abrupt events or data gaps.',
      factors: [
        'Direction and slope of the recent period averages',
        'ICU occupancy, ED performance, and elective wait trajectories',
        'Availability of at least three historical observations',
      ],
      actions: [
        'Review the forecast alongside current staffing and bed availability.',
        'Validate unusual movements against local operational records.',
        'Record an authorised review decision before taking action.',
      ],
    };
  }, [trendSeries]);

  if (!dataset || dataset.records.length === 0) {
    return (
      <OrganiserDataGate
        moduleTitle="Module 2: Healthcare Capacity Strain Monitor"
        moduleDescription="Monitor ICU occupancy, acute bed availability, emergency department 4-hour performance, elective waiting times, and length of stay to identify countries experiencing operational capacity pressures."
        dataset={dataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
      />
    );
  }

  const flaggedCountries = countryProfiles.filter((c) => c.reasons.length > 0);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Healthcare Capacity Strain Monitor
            </h2>
            <DataSourceTag source={dataset.origin} />
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Evaluates direct capacity thresholds across {countryProfiles.length} countries in their latest uploaded period. {flaggedCountries.length} {flaggedCountries.length === 1 ? 'country exhibits' : 'countries exhibit'} one or more threshold pressures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="strain-country" className="text-xs font-medium text-slate-600">
              Trend Scope
            </label>
            <select
              id="strain-country"
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="ALL">All countries (cohort average)</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-600">Optional Composite Index</span>
            <button
              type="button"
              onClick={() => setShowComposite(!showComposite)}
              className={`px-3.5 py-2 text-sm font-medium rounded-md border transition-colors whitespace-nowrap ${
                showComposite
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {showComposite ? 'Hide Composite Index' : 'Show Documented Composite'}
            </button>
          </div>
        </div>
      </div>

      <AiInsightPanel
        title="Next-Period Capacity Forecast"
        scopeLabel={
          selectedCountry === 'ALL'
            ? 'Cross-country average · one-period linear trend forecast'
            : `${selectedCountry} · one-period linear trend forecast`
        }
        forecasts={aiForecast.forecasts}
        summary={aiForecast.summary}
        factors={aiForecast.factors}
        recommendedActions={aiForecast.actions}
        sourceLabel={
          dataset.origin === 'bundled_synthetic'
            ? 'Source: built-in synthetic health-system data.'
            : dataset.origin === 'synthetic_preview'
              ? 'Source: synthetic practice data.'
              : 'Source: uploaded health-system data.'
        }
        limitations={[
          'The in-browser linear model assumes the recent trend continues and does not capture sudden shocks.',
          'It requires at least three observations and should not be used for clinical decisions.',
          'Low-confidence forecasts and data gaps require separate human validation.',
        ]}
      />

      {/* Optional Composite Formula & Limitations Disclosure */}
      {showComposite && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Info className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Composite Strain Index Methodology & Limitations</span>
          </div>
          <p className="text-xs text-slate-700 leading-relaxed">
            <strong>Formula:</strong> Each indicator is min-max normalized across the uploaded country cohort (`[0, 1]`, inverted for Bed Supply and ED 4-Hour Performance where lower values signify higher strain), then combined via weighted average:
            <span className="font-mono ml-1">
              Score = 100 × (0.30·ICU_norm + 0.20·Beds_inv + 0.20·ED_inv + 0.15·Wait_norm + 0.15·ALOS_norm)
            </span>.
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Limitations:</strong> Min-max scaling is relative strictly to the countries present in the loaded dataset (not an absolute clinical standard); high average length of stay may reflect rehabilitation/elderly care models rather than acute bottlenecks; weights are heuristic administrative priors. Always inspect the raw individual indicators below.
          </p>
        </div>
      )}

      {/* Trend Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            ICU Occupancy & ED 4-Hour Performance Trends
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            {selectedCountry === 'ALL' ? 'Cross-country average trajectory' : selectedCountry} · Dashed reference at 85% ICU capacity threshold
          </p>
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={85} stroke="#DC2626" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey="icuOccupancyPct"
                  name="ICU Occupancy (%)"
                  stroke="#DC2626"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
                <Line
                  type="monotone"
                  dataKey="ed4hrPerformancePct"
                  name="ED 4-Hour Performance (%)"
                  stroke="#0D9488"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Elective Waiting Time Trajectory
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            {selectedCountry === 'ALL' ? 'Cross-country average waiting days' : selectedCountry} · Reference line at 75 days
          </p>
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} unit="d" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={75} stroke="#D97706" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey="electiveWaitDays"
                  name="Elective Waiting Time (days)"
                  stroke="#0B1F3A"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Highlighted Countries & Explanations */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Country Capacity Assessment & Flag Explanations
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Thresholds evaluated: ICU ≥ 85%, Beds &lt; 3.0/1k, ED 4-hr &lt; 75%, Elective wait ≥ 75 days, or ALOS period jump ≥ +0.4 days.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Country</th>
                <th className="py-2.5 px-3 font-semibold">Latest Period</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold text-right">ICU %</th>
                <th className="py-2.5 px-3 font-semibold text-right">Beds/1k</th>
                <th className="py-2.5 px-3 font-semibold text-right">ED 4-Hr %</th>
                <th className="py-2.5 px-3 font-semibold text-right">Wait (d)</th>
                <th className="py-2.5 px-3 font-semibold text-right">ALOS (d)</th>
                {showComposite && (
                  <th className="py-2.5 px-3 font-semibold text-right">Composite</th>
                )}
                <th className="py-2.5 px-4 font-semibold">Reason Highlighted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {countryProfiles.map((c) => (
                <tr key={c.countryName} className="hover:bg-slate-50 align-top">
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {c.countryName}
                  </td>
                  <td className="py-3 px-3 text-slate-600 whitespace-nowrap">{c.periodLabel}</td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <SemanticStatusText
                      tone={
                        c.pressureLevel === 'High Pressure'
                          ? 'critical'
                          : c.pressureLevel === 'Elevated Watch'
                          ? 'warning'
                          : 'nominal'
                      }
                      label={c.pressureLevel}
                    />
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {c.icuOccupancyPct !== null ? `${formatNumber(c.icuOccupancyPct, 1)}%` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatNumber(c.bedsPer1000, 2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {c.ed4hrPerformancePct !== null ? `${formatNumber(c.ed4hrPerformancePct, 1)}%` : '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatNumber(c.electiveWaitDays, 0)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono">
                    {formatNumber(c.avgLengthOfStayDays, 2)}
                  </td>
                  {showComposite && (
                    <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900">
                      {c.compositeScore !== null ? formatNumber(c.compositeScore, 1) : '—'}
                    </td>
                  )}
                  <td className="py-3 px-4 text-slate-700 min-w-[260px]">
                    {c.reasons.length > 0 ? (
                      <ul className="list-disc list-inside space-y-0.5">
                        {c.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-slate-500">
                        All available capacity indicators within reference benchmarks.
                      </span>
                    )}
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
