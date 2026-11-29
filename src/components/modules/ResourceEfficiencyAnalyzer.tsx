import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import { JoinedHealthRecord, OrganiserDatasetState } from '../../types/nexora';
import { computeLinearRegression, formatNumber } from '../../utils/statistics';
import { OrganiserDataGate } from '../OrganiserDataGate';
import { DataSourceTag } from '../SourceLabel';

interface Props {
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
}

interface RelationshipSpec {
  id: string;
  title: string;
  xKey: keyof JoinedHealthRecord;
  xLabel: string;
  yKey: keyof JoinedHealthRecord;
  yLabel: string;
  contextNote: string;
}

const RELATIONSHIPS: RelationshipSpec[] = [
  {
    id: 'spending-ed',
    title: 'Healthcare Spending vs. ED 4-Hour Performance',
    xKey: 'spendingPerCapita',
    xLabel: 'Spending per capita (USD)',
    yKey: 'ed4hrPerformancePct',
    yLabel: 'ED 4-hour performance (%)',
    contextNote: 'Examines whether higher per-capita health expenditure aligns with emergency department timeliness.',
  },
  {
    id: 'doctors-beds',
    title: 'Doctors per 1,000 vs. Hospital Beds per 1,000',
    xKey: 'doctorsPer1000',
    xLabel: 'Doctors per 1,000 people',
    yKey: 'bedsPer1000',
    yLabel: 'Hospital beds per 1,000 people',
    contextNote: 'Examines co-variation between physician density and physical hospital bed capacity.',
  },
  {
    id: 'nurses-icu',
    title: 'Nurses per 1,000 vs. ICU Occupancy (%)',
    xKey: 'nursesPer1000',
    xLabel: 'Nurses per 1,000 people',
    yKey: 'icuOccupancyPct',
    yLabel: 'ICU occupancy (%)',
    contextNote: 'Explores how nursing workforce density relates to intensive care utilisation rates.',
  },
  {
    id: 'vacancy-burnout',
    title: 'Workforce Vacancy Rate vs. Burnout Index',
    xKey: 'vacancyRatePct',
    xLabel: 'Workforce vacancy rate (%)',
    yKey: 'burnoutIndex',
    yLabel: 'Workforce burnout index',
    contextNote: 'Assesses association between unfilled clinical posts and reported workforce strain.',
  },
  {
    id: 'wait-workforce',
    title: 'Nurses per 1,000 vs. Elective Waiting Time',
    xKey: 'nursesPer1000',
    xLabel: 'Nurses per 1,000 people',
    yKey: 'electiveWaitDays',
    yLabel: 'Elective waiting time (days)',
    contextNote: 'Tests whether higher nursing availability coincides with shorter elective care delays.',
  },
  {
    id: 'alos-icu',
    title: 'Average Length of Stay vs. ICU Occupancy (%)',
    xKey: 'avgLengthOfStayDays',
    xLabel: 'Average length of stay (days)',
    yKey: 'icuOccupancyPct',
    yLabel: 'ICU occupancy (%)',
    contextNote: 'Evaluates patient throughput duration against critical care bed pressure.',
  },
];

export const ResourceEfficiencyAnalyzer: React.FC<Props> = ({
  dataset,
  onDatasetUpdate,
  onDatasetClear,
}) => {
  const [selectedId, setSelectedId] = useState<string>(RELATIONSHIPS[0].id);
  const [aggregationMode, setAggregationMode] = useState<'all' | 'country_mean'>('country_mean');

  const activeSpec = RELATIONSHIPS.find((r) => r.id === selectedId) ?? RELATIONSHIPS[0];

  const points = useMemo(() => {
    if (!dataset) return [];
    if (aggregationMode === 'all') {
      return dataset.records
        .map((r) => {
          const x = r[activeSpec.xKey];
          const y = r[activeSpec.yKey];
          if (typeof x !== 'number' || typeof y !== 'number') return null;
          return {
            x,
            y,
            label: `${r.countryName} (${r.periodLabel})`,
            country: r.countryName,
          };
        })
        .filter((p): p is { x: number; y: number; label: string; country: string } => p !== null);
    }

    // Country mean mode avoids pseudo-replication across time periods
    const byCountry = new Map<string, { xs: number[]; ys: number[] }>();
    for (const r of dataset.records) {
      const x = r[activeSpec.xKey];
      const y = r[activeSpec.yKey];
      if (typeof x !== 'number' || typeof y !== 'number') continue;
      const cur = byCountry.get(r.countryName) ?? { xs: [], ys: [] };
      cur.xs.push(x);
      cur.ys.push(y);
      byCountry.set(r.countryName, cur);
    }
    return Array.from(byCountry.entries()).map(([country, { xs, ys }]) => ({
      x: Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)),
      y: Number((ys.reduce((a, b) => a + b, 0) / ys.length).toFixed(2)),
      label: `${country} (mean across ${xs.length} periods)`,
      country,
    }));
  }, [dataset, activeSpec, aggregationMode]);

  const regression = useMemo(() => computeLinearRegression(points), [points]);

  const trendLineData = useMemo(() => {
    if (points.length < 3 || regression.slope === null || regression.intercept === null) {
      return [];
    }
    const xs = points.map((p) => p.x);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    return [
      { x: minX, trendY: regression.slope * minX + regression.intercept },
      { x: maxX, trendY: regression.slope * maxX + regression.intercept },
    ];
  }, [points, regression]);

  if (!dataset || dataset.records.length === 0) {
    return (
      <OrganiserDataGate
        moduleTitle="Module 4: Resource Efficiency Analyzer"
        moduleDescription="Analyse statistical associations between healthcare spending, clinical workforce density, vacancies, burnout, waiting times, and bed utilisation."
        dataset={dataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-slate-900">
              Resource Efficiency Analyzer
            </h2>
            <DataSourceTag source={dataset.origin} />
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Exploratory correlation and regression analysis across spending, workforce capacity, and operational outcomes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="rel-select" className="text-xs font-medium text-slate-600">
              Analytical Relationship
            </label>
            <select
              id="rel-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-600">Observation Level</span>
            <div className="inline-flex p-1 bg-slate-100 rounded-md border border-slate-200">
              <button
                type="button"
                onClick={() => setAggregationMode('country_mean')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  aggregationMode === 'country_mean'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Country Means
              </button>
              <button
                type="button"
                onClick={() => setAggregationMode('all')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  aggregationMode === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Period Rows
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Causation Safeguard Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-950 space-y-1 leading-relaxed">
          <p className="font-semibold">
            Methodological Safeguard: Correlation Does Not Establish Causation
          </p>
          <p>
            Observed statistical associations in macro health-system data can be driven by unmeasured confounders (demographics, disease burden, financing structure, reporting definitions, and pandemic policy timing). Linear fit statistics below describe co-variation only and must not be interpreted as causal effects.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Scatter & Trend Chart */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">{activeSpec.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{activeSpec.contextNote}</p>
          </div>
          <div className="h-80 w-full min-w-0">
            {points.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart margin={{ top: 12, right: 20, bottom: 20, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name={activeSpec.xLabel}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    label={{
                      value: activeSpec.xLabel,
                      position: 'insideBottom',
                      offset: -10,
                      fontSize: 11,
                      fill: '#475569',
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={activeSpec.yLabel}
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <ZAxis range={[60, 60]} />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as {
                        x: number;
                        y: number;
                        label?: string;
                      };
                      if (!pt.label) return null;
                      return (
                        <div className="bg-white border border-slate-200 rounded p-2.5 shadow-sm text-xs">
                          <div className="font-semibold text-slate-900">{pt.label}</div>
                          <div className="text-slate-600 mt-1 tabular-nums">
                            {activeSpec.xLabel}: <span className="font-mono">{formatNumber(pt.x, 2)}</span>
                          </div>
                          <div className="text-slate-600 tabular-nums">
                            {activeSpec.yLabel}: <span className="font-mono">{formatNumber(pt.y, 2)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter name="Observations" data={points} fill="#0D9488" />
                  {trendLineData.length === 2 && (
                    <Line
                      data={trendLineData}
                      dataKey="trendY"
                      type="linear"
                      stroke="#0B1F3A"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No paired observations are available for this variable combination in the dataset.
              </div>
            )}
          </div>
        </div>

        {/* Correlation Summary Panel */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Statistical Summary
          </h3>
          <div className="space-y-3 text-sm tabular-nums">
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Paired Observations (n)</span>
              <span className="font-mono font-semibold text-slate-900">{regression.n}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Pearson Correlation (r)</span>
              <span className="font-mono font-semibold text-slate-900">
                {formatNumber(regression.pearsonR, 3)}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Variance Explained (R²)</span>
              <span className="font-mono font-semibold text-slate-900">
                {regression.rSquared !== null
                  ? `${formatNumber(regression.rSquared * 100, 1)}%`
                  : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Direction</span>
              <span className="font-medium text-slate-900">{regression.directionLabel}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-slate-600">Strength</span>
              <span className="font-medium text-slate-900 text-right">
                {regression.strengthLabel}
              </span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs text-slate-700 leading-relaxed">
            <p className="font-semibold text-slate-900 mb-1">Interpretation Guide</p>
            <p>
              {regression.pearsonR === null
                ? 'At least 3 valid paired observations with non-zero variance are required to compute Pearson r.'
                : `In the ${
                    aggregationMode === 'country_mean' ? 'country-mean' : 'all-period'
                  } sample (n=${regression.n}), ${activeSpec.xLabel.toLowerCase()} and ${activeSpec.yLabel.toLowerCase()} show a ${regression.directionLabel.toLowerCase()} (${regression.strengthLabel.toLowerCase()}, r = ${formatNumber(
                    regression.pearsonR,
                    3
                  )}). Use Country Means to avoid repeated-measure inflation across quarters.`}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
