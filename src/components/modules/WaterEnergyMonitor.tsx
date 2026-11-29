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
import { Plus, Trash2 } from 'lucide-react';
import { OperationalDataState, UtilityRecord } from '../../types/nexora';
import { DEMO_FACILITIES } from '../../data/demonstrationData';
import { formatNumber } from '../../utils/statistics';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  operational: OperationalDataState;
  onUpdateOperational: (next: OperationalDataState) => void;
}

function toKwh(qty: number, unit: UtilityRecord['unit']): number {
  return unit === 'MWh' ? qty * 1000 : qty;
}

function toCubicMeters(qty: number, unit: UtilityRecord['unit']): number {
  return unit === 'litres' ? qty / 1000 : qty;
}

export const WaterEnergyMonitor: React.FC<Props> = ({
  operational,
  onUpdateOperational,
}) => {
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'demonstration' | 'user'>('ALL');

  // Form
  const [resourceType, setResourceType] = useState<'Electricity' | 'Water'>('Electricity');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<UtilityRecord['unit']>('kWh');
  const [facility, setFacility] = useState(DEMO_FACILITIES[0]);
  const [reportingPeriod, setReportingPeriod] = useState('2026-11');
  const [measurementType, setMeasurementType] = useState<'Metered' | 'Estimated'>('Metered');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const facilities = useMemo(() => {
    const set = new Set(DEMO_FACILITIES);
    operational.utilityLogs.forEach((u) => set.add(u.facility));
    return Array.from(set).sort();
  }, [operational.utilityLogs]);

  const filtered = useMemo(() => {
    return operational.utilityLogs.filter((u) => {
      if (facilityFilter !== 'ALL' && u.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && u.dataSource !== sourceFilter) return false;
      return true;
    });
  }, [operational.utilityLogs, facilityFilter, sourceFilter]);

  // Anomaly detection: compare each reading against mean of same facility + resourceType
  const enrichedLogs = useMemo(() => {
    const baselines = new Map<string, number[]>();
    for (const u of operational.utilityLogs) {
      const key = `${u.facility}__${u.resourceType}`;
      const val =
        u.resourceType === 'Electricity'
          ? toKwh(u.quantity, u.unit)
          : toCubicMeters(u.quantity, u.unit);
      const list = baselines.get(key) ?? [];
      list.push(val);
      baselines.set(key, list);
    }

    return filtered.map((u) => {
      const key = `${u.facility}__${u.resourceType}`;
      const vals = baselines.get(key) ?? [];
      const val =
        u.resourceType === 'Electricity'
          ? toKwh(u.quantity, u.unit)
          : toCubicMeters(u.quantity, u.unit);
      const others = vals.length > 1 ? vals.filter((v) => v !== val) : vals;
      const baselineMean =
        others.length > 0 ? others.reduce((a, b) => a + b, 0) / others.length : val;
      const pctDiff = baselineMean > 0 ? ((val - baselineMean) / baselineMean) * 100 : 0;
      const isUnusual = vals.length >= 2 && pctDiff >= 20;
      return {
        record: u,
        normalizedValue: val,
        baselineMean,
        pctDiff,
        isUnusual,
      };
    });
  }, [filtered, operational.utilityLogs]);

  const totalKwh = useMemo(
    () =>
      filtered
        .filter((u) => u.resourceType === 'Electricity')
        .reduce((s, u) => s + toKwh(u.quantity, u.unit), 0),
    [filtered]
  );

  const totalWaterM3 = useMemo(
    () =>
      filtered
        .filter((u) => u.resourceType === 'Water')
        .reduce((s, u) => s + toCubicMeters(u.quantity, u.unit), 0),
    [filtered]
  );

  const unusualCount = enrichedLogs.filter((e) => e.isUnusual).length;

  const monthlyChartData = useMemo(() => {
    const byPeriod = new Map<string, { period: string; electricityKwh: number; waterM3: number }>();
    for (const u of filtered) {
      const cur = byPeriod.get(u.reportingPeriod) ?? {
        period: u.reportingPeriod,
        electricityKwh: 0,
        waterM3: 0,
      };
      if (u.resourceType === 'Electricity') {
        cur.electricityKwh += toKwh(u.quantity, u.unit);
      } else {
        cur.waterM3 += toCubicMeters(u.quantity, u.unit);
      }
      byPeriod.set(u.reportingPeriod, cur);
    }
    return Array.from(byPeriod.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [filtered]);

  const aiInsight = useMemo(() => {
    const electricityForecast = linearRegressionForecast(
      monthlyChartData.map((month) => month.electricityKwh)
    );
    const waterForecast = linearRegressionForecast(
      monthlyChartData.map((month) => month.waterM3)
    );
    const forecasts: MlForecastPoint[] = [{
      label: 'Next electricity',
      unit: ' kWh',
      forecast: electricityForecast.forecast,
      current: monthlyChartData.at(-1)?.electricityKwh ?? 0,
      change: electricityForecast.change,
      confidence: electricityForecast.confidence,
      direction: electricityForecast.direction,
      sufficientData: electricityForecast.sufficientData,
    }, {
      label: 'Next water',
      unit: ' m³',
      forecast: waterForecast.forecast,
      current: monthlyChartData.at(-1)?.waterM3 ?? 0,
      change: waterForecast.change,
      confidence: waterForecast.confidence,
      direction: waterForecast.direction,
      sufficientData: waterForecast.sufficientData,
    }, {
      label: 'Unusual readings',
      unit: '',
      forecast: unusualCount,
      current: unusualCount,
      change: 0,
      confidence: filtered.length >= 5 ? 70 : 30,
      direction: unusualCount > 0 ? 'up' : 'stable',
      sufficientData: true,
    }];
    return {
      forecasts,
      summary: electricityForecast.sufficientData || waterForecast.sufficientData
        ? `Recent trends are projected at ${formatNumber(electricityForecast.forecast, 0)} kWh electricity and ${formatNumber(waterForecast.forecast, 1)} m³ water for the next period. ${unusualCount > 0 ? `${unusualCount} reading(s) exceed the facility baseline.` : 'No reading currently exceeds the 20% anomaly threshold.'}`
        : 'More monthly metered observations are needed for reliable utility forecasts.',
    };
  }, [monthlyChartData, unusualCount, filtered.length]);

  const conservationOpportunities = useMemo(() => {
    const items: string[] = [];
    for (const e of enrichedLogs) {
      if (e.isUnusual) {
        items.push(
          `${e.record.facility} (${e.record.reportingPeriod}): ${e.record.resourceType} rose +${formatNumber(
            e.pctDiff,
            1
          )}% above prior facility mean. Inspect HVAC chillers, sterilisation loops, or sub-meter leaks.`
        );
      }
    }
    const estCount = filtered.filter((u) => u.measurementType === 'Estimated').length;
    if (estCount > 0) {
      items.push(
        `${estCount} consumption record(s) rely on estimates rather than sub-meter readings. Installing interval metering improves baseline accuracy before verifying conservation gains.`
      );
    }
    if (items.length === 0) {
      items.push(
        'No unusual >20% spikes detected in the filtered periods. Review night-time HVAC setback schedules and autoclave water-recirculation opportunities.'
      );
    }
    return items;
  }, [enrichedLogs, filtered]);

  const handleResourceTypeChange = (next: 'Electricity' | 'Water') => {
    setResourceType(next);
    setUnit(next === 'Electricity' ? 'kWh' : 'm³');
  };

  const handleAddUtility = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Consumption quantity must be greater than zero.');
      return;
    }
    if (!facility.trim() || !reportingPeriod.match(/^\d{4}-\d{2}$/)) {
      setFormError('Specify a facility and reporting period in YYYY-MM format.');
      return;
    }
    setFormError(null);

    const newRec: UtilityRecord = {
      id: `utl-user-${Date.now()}`,
      resourceType,
      quantity: qty,
      unit,
      facility: facility.trim(),
      reportingPeriod,
      measurementType,
      notes: notes.trim(),
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      utilityLogs: [newRec, ...operational.utilityLogs],
    });
    setQuantity('');
    setNotes('');
  };

  const handleDelete = (id: string) => {
    onUpdateOperational({
      ...operational,
      utilityLogs: operational.utilityLogs.filter((u) => u.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Water & Energy Resource Monitoring
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Track monthly electricity and water consumption across healthcare facilities, compare reporting periods, and detect unusual spikes (&ge; 20% above facility baseline).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            aria-label="Filter by facility"
          >
            <option value="ALL">All Facilities</option>
            {facilities.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            aria-label="Filter by source"
          >
            <option value="ALL">All Data Sources</option>
            <option value="demonstration">Demonstration Data</option>
            <option value="user">User-Entered Only</option>
          </select>
        </div>
      </div>

      <AiInsightPanel
        title="Utility Consumption Forecast"
        scopeLabel="Filtered facilities · monthly electricity and water projection"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Monthly electricity and water totals',
          'Facility and resource-type baselines',
          'Readings exceeding the 20% anomaly threshold',
        ]}
        recommendedActions={[
          'Verify metered readings and estimated entries before conservation claims.',
          'Inspect HVAC, sterilisation, or suspected leak locations for flagged spikes.',
          'Record authorised follow-up findings alongside the operational logs.',
        ]}
        sourceLabel="Source: mixed demonstration and user-entered utility logs."
        limitations={[
          'A linear trend cannot capture weather, equipment failures, or seasonal demand.',
          'Forecasts should not be used to certify utility savings.',
        ]}
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Electricity Recorded</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatNumber(totalKwh, 0)} kWh
          </div>
          <div className="text-xs text-slate-500 mt-1">
            ({formatNumber(totalKwh / 1000, 1)} MWh across filtered periods)
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Water Recorded</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatNumber(totalWaterM3, 0)} m³
          </div>
          <div className="text-xs text-slate-500 mt-1">
            ({formatNumber(totalWaterM3 * 1000, 0)} litres equivalent)
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Unusual Consumption Indicators</div>
          <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
            {unusualCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Readings ≥ 20% above facility baseline</div>
        </div>
      </div>

      {/* Entry Form */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Record Utility Consumption (Saved as User-Entered Data)
        </h3>
        {formError && (
          <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
            {formError}
          </div>
        )}
        <form onSubmit={handleAddUtility} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Resource *</label>
            <select
              value={resourceType}
              onChange={(e) =>
                handleResourceTypeChange(e.target.value as 'Electricity' | 'Water')
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Electricity">Electricity</option>
              <option value="Water">Water</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as UtilityRecord['unit'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {resourceType === 'Electricity' ? (
                  <>
                    <option value="kWh">kWh</option>
                    <option value="MWh">MWh</option>
                  </>
                ) : (
                  <>
                    <option value="m³">m³</option>
                    <option value="litres">litres</option>
                  </>
                )}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Reporting Period (YYYY-MM) *
            </label>
            <input
              type="month"
              required
              value={reportingPeriod}
              onChange={(e) => setReportingPeriod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Facility *</label>
            <input
              type="text"
              required
              list="util-fac-list"
              value={facility}
              onChange={(e) => setFacility(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <datalist id="util-fac-list">
              {facilities.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Measurement Basis</label>
            <select
              value={measurementType}
              onChange={(e) => setMeasurementType(e.target.value as 'Metered' | 'Estimated')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Metered">Metered</option>
              <option value="Estimated">Estimated</option>
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional sub-meter or operational context"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Log Consumption</span>
            </button>
          </div>
        </form>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Monthly Electricity Trend (kWh)
          </h3>
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 10, right: 16, left: 4, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="electricityKwh" name="Electricity (kWh)" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Monthly Water Consumption Trend (m³)
          </h3>
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyChartData} margin={{ top: 10, right: 16, left: 4, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="waterM3"
                  name="Water (m³)"
                  stroke="#0D9488"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Conservation Opportunities */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-2">
          Potential Conservation & Audit Opportunities
        </h3>
        <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
          {conservationOpportunities.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </div>

      {/* Logs Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Period</th>
                <th className="py-2.5 px-3 font-semibold">Resource</th>
                <th className="py-2.5 px-3 font-semibold">Facility</th>
                <th className="py-2.5 px-3 font-semibold text-right">Consumption</th>
                <th className="py-2.5 px-3 font-semibold">Indicator</th>
                <th className="py-2.5 px-3 font-semibold">Basis</th>
                <th className="py-2.5 px-3 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {enrichedLogs.map(({ record, pctDiff, isUnusual }) => (
                <tr key={record.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                    {record.reportingPeriod}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">
                    {record.resourceType}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">{record.facility}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {record.quantity.toLocaleString()} {record.unit}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {isUnusual ? (
                      <SemanticStatusText
                        tone="warning"
                        label={`Unusual Spike (+${formatNumber(pctDiff, 0)}%)`}
                      />
                    ) : (
                      <SemanticStatusText tone="nominal" label="Normal Range" />
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{record.measurementType}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <DataSourceTag source={record.dataSource} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(record.id)}
                      className="p-1 text-red-600 hover:bg-red-50 rounded"
                      aria-label="Delete utility record"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
