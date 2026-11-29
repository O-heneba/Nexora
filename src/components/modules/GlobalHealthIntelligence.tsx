import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown } from 'lucide-react';
import { JoinedHealthRecord, OrganiserDatasetState } from '../../types/nexora';
import { computeSummaryStats, formatCurrency, formatNumber } from '../../utils/statistics';
import { OrganiserDataGate } from '../OrganiserDataGate';
import { DataSourceTag } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  dataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
}

type IndicatorKey =
  | 'spendingPerCapita'
  | 'bedsPer1000'
  | 'icuOccupancyPct'
  | 'ed4hrPerformancePct'
  | 'electiveWaitDays'
  | 'avgLengthOfStayDays'
  | 'doctorsPer1000'
  | 'nursesPer1000'
  | 'vacancyRatePct'
  | 'burnoutIndex';

const INDICATORS: Array<{
  key: IndicatorKey;
  label: string;
  unit: string;
  decimals: number;
  isCurrency?: boolean;
}> = [
  { key: 'spendingPerCapita', label: 'Healthcare spending per capita', unit: 'USD', decimals: 0, isCurrency: true },
  { key: 'bedsPer1000', label: 'Hospital beds per 1,000 people', unit: 'per 1,000', decimals: 2 },
  { key: 'icuOccupancyPct', label: 'ICU occupancy percentage', unit: '%', decimals: 1 },
  { key: 'ed4hrPerformancePct', label: 'ED four-hour performance', unit: '%', decimals: 1 },
  { key: 'electiveWaitDays', label: 'Elective waiting time', unit: 'days', decimals: 0 },
  { key: 'avgLengthOfStayDays', label: 'Average length of stay', unit: 'days', decimals: 2 },
  { key: 'doctorsPer1000', label: 'Doctors per 1,000 people', unit: 'per 1,000', decimals: 2 },
  { key: 'nursesPer1000', label: 'Nurses per 1,000 people', unit: 'per 1,000', decimals: 2 },
  { key: 'vacancyRatePct', label: 'Workforce vacancy rate', unit: '%', decimals: 1 },
  { key: 'burnoutIndex', label: 'Workforce burnout index', unit: 'index', decimals: 1 },
];

const LINE_COLORS = ['#0B1F3A', '#0D9488', '#2563EB', '#D97706', '#DC2626', '#475569'];

export const GlobalHealthIntelligence: React.FC<Props> = ({
  dataset,
  onDatasetUpdate,
  onDatasetClear,
}) => {
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('ALL_LATEST');
  const [activeIndicator, setActiveIndicator] = useState<IndicatorKey>('icuOccupancyPct');
  const [sortCol, setSortCol] = useState<IndicatorKey | 'countryName'>('countryName');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const countries = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.records.map((r) => r.countryName))).sort();
  }, [dataset]);

  const periods = useMemo(() => {
    if (!dataset) return [];
    const seen = new Map<string, number>();
    for (const r of dataset.records) {
      if (!seen.has(r.periodLabel)) seen.set(r.periodLabel, r.sortOrder);
    }
    return Array.from(seen.entries())
      .sort((a, b) => a[1] - b[1])
      .map((e) => e[0]);
  }, [dataset]);

  const activeCountryList = useMemo(() => {
    if (selectedCountries.length === 0) return countries;
    return countries.filter((c) => selectedCountries.includes(c));
  }, [countries, selectedCountries]);

  const filteredRecords = useMemo(() => {
    if (!dataset) return [];
    return dataset.records.filter((r) => activeCountryList.includes(r.countryName));
  }, [dataset, activeCountryList]);

  // Snapshot rows per country (either selected period or country mean across available periods)
  const countryRows = useMemo(() => {
    const map = new Map<string, JoinedHealthRecord[]>();
    for (const r of filteredRecords) {
      if (selectedPeriod !== 'ALL_LATEST' && selectedPeriod !== 'MEAN' && r.periodLabel !== selectedPeriod) {
        continue;
      }
      const list = map.get(r.countryName) ?? [];
      list.push(r);
      map.set(r.countryName, list);
    }

    const avg = (arr: Array<number | null>): number | null => {
      const valid = arr.filter((v): v is number => v !== null && Number.isFinite(v));
      if (valid.length === 0) return null;
      return valid.reduce((a, b) => a + b, 0) / valid.length;
    };

    return Array.from(map.entries()).map(([countryName, rows]) => {
      const sorted = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
      const targetRows = selectedPeriod === 'ALL_LATEST' ? [sorted[sorted.length - 1]] : sorted;
      const sample = targetRows[0];
      return {
        countryName,
        isoCode: sample.isoCode,
        region: sample.region,
        periodUsed:
          selectedPeriod === 'MEAN'
            ? `Mean (${sorted.length} periods)`
            : sample.periodLabel,
        spendingPerCapita: avg(targetRows.map((r) => r.spendingPerCapita)),
        bedsPer1000: avg(targetRows.map((r) => r.bedsPer1000)),
        icuOccupancyPct: avg(targetRows.map((r) => r.icuOccupancyPct)),
        ed4hrPerformancePct: avg(targetRows.map((r) => r.ed4hrPerformancePct)),
        electiveWaitDays: avg(targetRows.map((r) => r.electiveWaitDays)),
        avgLengthOfStayDays: avg(targetRows.map((r) => r.avgLengthOfStayDays)),
        doctorsPer1000: avg(targetRows.map((r) => r.doctorsPer1000)),
        nursesPer1000: avg(targetRows.map((r) => r.nursesPer1000)),
        vacancyRatePct: avg(targetRows.map((r) => r.vacancyRatePct)),
        burnoutIndex: avg(targetRows.map((r) => r.burnoutIndex)),
      };
    });
  }, [filteredRecords, selectedPeriod]);

  const sortedCountryRows = useMemo(() => {
    const copy = [...countryRows];
    copy.sort((a, b) => {
      if (sortCol === 'countryName') {
        return sortAsc
          ? a.countryName.localeCompare(b.countryName)
          : b.countryName.localeCompare(a.countryName);
      }
      const va = a[sortCol] ?? -Infinity;
      const vb = b[sortCol] ?? -Infinity;
      return sortAsc ? va - vb : vb - va;
    });
    return copy;
  }, [countryRows, sortCol, sortAsc]);

  const indicatorMeta = INDICATORS.find((i) => i.key === activeIndicator) ?? INDICATORS[0];
  const indicatorStats = useMemo(
    () => computeSummaryStats(countryRows.map((r) => r[activeIndicator])),
    [countryRows, activeIndicator]
  );

  // Time series for LineChart (top 6 active countries)
  const trendCountries = activeCountryList.slice(0, 6);
  const trendData = useMemo(() => {
    const byPeriod = new Map<string, { periodLabel: string; sortOrder: number; [k: string]: number | string | null }>();
    for (const r of filteredRecords) {
      if (!trendCountries.includes(r.countryName)) continue;
      const entry = byPeriod.get(r.periodLabel) ?? {
        periodLabel: r.periodLabel,
        sortOrder: r.sortOrder,
      };
      entry[r.countryName] = r[activeIndicator];
      byPeriod.set(r.periodLabel, entry);
    }
    return Array.from(byPeriod.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [filteredRecords, trendCountries, activeIndicator]);

  const aiInsight = useMemo(() => {
    const series = trendData.map((period) =>
      trendCountries
        .map((country) => period[country])
        .filter((value): value is number => typeof value === 'number')
    ).map((values) =>
      values.length
        ? values.reduce((sum, value) => sum + value, 0) / values.length
        : null
    );
    const forecast = linearRegressionForecast(series);
    const current = series.filter((value): value is number => value !== null).at(-1) ?? 0;
    const forecasts: MlForecastPoint[] = [{
      label: indicatorMeta.label,
      unit: indicatorMeta.unit === '%' ? '%' : indicatorMeta.unit === 'days' ? 'd' : '',
      forecast: forecast.forecast,
      current,
      change: forecast.change,
      confidence: forecast.confidence,
      direction: forecast.direction,
      sufficientData: forecast.sufficientData,
    }, {
      label: 'Countries compared',
      unit: '',
      forecast: countryRows.length,
      current: countryRows.length,
      change: 0,
      confidence: 100,
      direction: 'stable',
      sufficientData: true,
    }, {
      label: 'Reporting periods',
      unit: '',
      forecast: periods.length,
      current: periods.length,
      change: 0,
      confidence: periods.length >= 3 ? 80 : 40,
      direction: 'stable',
      sufficientData: true,
    }];
    const movement =
      forecast.direction === 'up'
        ? 'is projected to rise'
        : forecast.direction === 'down'
          ? 'is projected to decline'
          : 'shows little projected movement';
    return {
      forecasts,
      summary: forecast.sufficientData
        ? `${indicatorMeta.label} ${movement} for the next reporting period in the selected country cohort. The result is a trend estimate and does not establish causation or clinical risk.`
        : `More than three comparable reporting periods are needed to forecast ${indicatorMeta.label}.`,
    };
  }, [trendData, trendCountries, indicatorMeta, countryRows.length, periods.length]);

  if (!dataset || dataset.records.length === 0) {
    return (
      <OrganiserDataGate
        moduleTitle="Module 1: Global Health Intelligence"
        moduleDescription="Compare healthcare spending, hospital bed capacity, ICU occupancy, emergency performance, waiting times, length of stay, and clinical workforce metrics across countries."
        dataset={dataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
      />
    );
  }

  const toggleCountry = (country: string) => {
    setSelectedCountries((prev) =>
      prev.includes(country) ? prev.filter((c) => c !== country) : [...prev, country]
    );
  };

  const handleSort = (col: IndicatorKey | 'countryName') => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      setSortAsc(col === 'countryName');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Global Health Intelligence
              </h2>
              <DataSourceTag source={dataset.origin} />
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Cross-national indicator exploration across {countries.length} countries and {periods.length} reporting periods ({dataset.records.length.toLocaleString()} joined records).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="ghi-indicator" className="text-xs font-medium text-slate-600">
                Primary Indicator
              </label>
              <select
                id="ghi-indicator"
                value={activeIndicator}
                onChange={(e) => setActiveIndicator(e.target.value as IndicatorKey)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {INDICATORS.map((ind) => (
                  <option key={ind.key} value={ind.key}>
                    {ind.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="ghi-period" className="text-xs font-medium text-slate-600">
                Table Aggregation
              </label>
              <select
                id="ghi-period"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="ALL_LATEST">Latest available period per country</option>
                <option value="MEAN">Multi-period mean across dataset</option>
                {periods.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Country Filter Buttons */}
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-medium text-slate-600">
              Country Filter ({activeCountryList.length} of {countries.length} selected)
            </span>
            {selectedCountries.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCountries([])}
                className="text-xs font-medium text-teal-700 hover:text-teal-900"
              >
                Select all countries
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {countries.map((c) => {
              const active =
                selectedCountries.length === 0 || selectedCountries.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleCountry(c)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:border-slate-400'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <AiInsightPanel
        title="Global Health Trend Forecast"
        scopeLabel={`${indicatorMeta.label} · selected country cohort`}
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Selected primary indicator across comparable periods',
          'Country cohort size and reporting coverage',
          'Cross-national averages that hide within-country variation',
        ]}
        recommendedActions={[
          'Compare the forecast with the latest-period table before interpretation.',
          'Inspect country-level differences and missing observations.',
          'Use the relationship analyzer for exploratory associations, not causal claims.',
        ]}
        sourceLabel={
          dataset.origin === 'bundled_synthetic'
            ? 'Source: built-in synthetic health-system data.'
            : dataset.origin === 'synthetic_preview'
              ? 'Source: synthetic practice data.'
              : 'Source: uploaded or mixed health-system data.'
        }
        limitations={[
          'Linear forecasting assumes recent cross-country trends continue.',
          'Synthetic and mixed provenance can significantly affect interpretation.',
        ]}
      />

      {/* Summary Statistics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Countries in View</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {countryRows.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {selectedPeriod === 'ALL_LATEST' ? 'Latest period' : selectedPeriod === 'MEAN' ? 'Multi-period mean' : selectedPeriod}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Cohort Mean</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {indicatorMeta.isCurrency
              ? formatCurrency(indicatorStats.mean, indicatorMeta.decimals)
              : `${formatNumber(indicatorStats.mean, indicatorMeta.decimals)} ${indicatorMeta.unit}`}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">{indicatorMeta.label}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Cohort Median</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {indicatorMeta.isCurrency
              ? formatCurrency(indicatorStats.median, indicatorMeta.decimals)
              : `${formatNumber(indicatorStats.median, indicatorMeta.decimals)} ${indicatorMeta.unit}`}
          </div>
          <div className="text-xs text-slate-500 mt-1">n = {indicatorStats.count} countries</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Minimum</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {indicatorMeta.isCurrency
              ? formatCurrency(indicatorStats.min, indicatorMeta.decimals)
              : `${formatNumber(indicatorStats.min, indicatorMeta.decimals)} ${indicatorMeta.unit}`}
          </div>
          <div className="text-xs text-slate-500 mt-1">Lowest observed</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Maximum</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {indicatorMeta.isCurrency
              ? formatCurrency(indicatorStats.max, indicatorMeta.decimals)
              : `${formatNumber(indicatorStats.max, indicatorMeta.decimals)} ${indicatorMeta.unit}`}
          </div>
          <div className="text-xs text-slate-500 mt-1">Highest observed</div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Country Comparison: {indicatorMeta.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Values in {indicatorMeta.unit} ({selectedPeriod === 'ALL_LATEST' ? 'latest available period' : selectedPeriod === 'MEAN' ? 'multi-period mean' : selectedPeriod})
            </p>
          </div>
          <div className="h-80 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sortedCountryRows} margin={{ top: 10, right: 16, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="countryName"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  angle={-18}
                  textAnchor="end"
                  height={50}
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(val: unknown) => [
                    typeof val === 'number'
                      ? indicatorMeta.isCurrency
                        ? formatCurrency(val, indicatorMeta.decimals)
                        : `${formatNumber(val, indicatorMeta.decimals)} ${indicatorMeta.unit}`
                      : '—',
                    indicatorMeta.label,
                  ]}
                />
                <Bar dataKey={activeIndicator} fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Longitudinal Trend: {indicatorMeta.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Quarterly/period trajectory across up to 6 selected countries
            </p>
          </div>
          <div className="h-80 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="periodLabel" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {trendCountries.map((country, idx) => (
                  <Line
                    key={country}
                    type="monotone"
                    dataKey={country}
                    stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Indicator Comparison Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Multi-Indicator Country Comparison Matrix
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any column header to sort. Missing values (“—”) reflect absent observations in the dataset.
            </p>
          </div>
          <DataSourceTag source={dataset.origin} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('countryName')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Country</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Period</th>
                {INDICATORS.map((ind) => (
                  <th
                    key={ind.key}
                    className="py-2.5 px-3 font-semibold text-right whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(ind.key)}
                      className="inline-flex items-center justify-end gap-1 hover:text-slate-900"
                    >
                      <span>{ind.label.replace('Healthcare ', '').replace('Workforce ', '').replace(' per 1,000 people', '/1k')}</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {sortedCountryRows.map((row) => (
                <tr key={row.countryName} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-medium text-slate-900 whitespace-nowrap">
                    {row.countryName}
                    <span className="text-slate-400 font-normal ml-1.5">{row.isoCode}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                    {row.periodUsed}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatCurrency(row.spendingPerCapita, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.bedsPer1000, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {row.icuOccupancyPct !== null ? `${formatNumber(row.icuOccupancyPct, 1)}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {row.ed4hrPerformancePct !== null ? `${formatNumber(row.ed4hrPerformancePct, 1)}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.electiveWaitDays, 0)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.avgLengthOfStayDays, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.doctorsPer1000, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.nursesPer1000, 2)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {row.vacancyRatePct !== null ? `${formatNumber(row.vacancyRatePct, 1)}%` : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-800">
                    {formatNumber(row.burnoutIndex, 1)}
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
