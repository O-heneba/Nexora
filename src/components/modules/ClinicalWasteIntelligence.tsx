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
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import {
  ClinicalWasteRecord,
  OperationalDataState,
  WasteCategory,
} from '../../types/nexora';
import { DEMO_FACILITIES } from '../../data/demonstrationData';
import { formatNumber } from '../../utils/statistics';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';

interface Props {
  operational: OperationalDataState;
  onUpdateOperational: (next: OperationalDataState) => void;
}

const WASTE_CATEGORIES: WasteCategory[] = [
  'General healthcare waste',
  'Infectious waste',
  'Sharps',
  'Pharmaceutical waste',
  'Recyclable packaging',
];

function toKg(qty: number, unit: ClinicalWasteRecord['unit']): number {
  if (unit === 'tonnes') return qty * 1000;
  return qty; // kg or ~1kg/L approximation noted clearly
}

export const ClinicalWasteIntelligence: React.FC<Props> = ({
  operational,
  onUpdateOperational,
}) => {
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'demonstration' | 'user'>('ALL');

  // Form state
  const [category, setCategory] = useState<WasteCategory>(WASTE_CATEGORIES[0]);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<ClinicalWasteRecord['unit']>('kg');
  const [dateRecorded, setDateRecorded] = useState('2026-11-28');
  const [facility, setFacility] = useState(DEMO_FACILITIES[0]);
  const [disposalMethod, setDisposalMethod] = useState('Autoclave & Shredding');
  const [measurementType, setMeasurementType] = useState<'Measured' | 'Estimated'>('Measured');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const facilities = useMemo(() => {
    const set = new Set(DEMO_FACILITIES);
    operational.wasteLogs.forEach((w) => set.add(w.facility));
    return Array.from(set).sort();
  }, [operational.wasteLogs]);

  const filteredLogs = useMemo(() => {
    return operational.wasteLogs.filter((w) => {
      if (facilityFilter !== 'ALL' && w.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && w.dataSource !== sourceFilter) return false;
      return true;
    });
  }, [operational.wasteLogs, facilityFilter, sourceFilter]);

  const totalKg = useMemo(
    () => filteredLogs.reduce((sum, w) => sum + toKg(w.quantity, w.unit), 0),
    [filteredLogs]
  );

  const measuredSharePct = useMemo(() => {
    if (filteredLogs.length === 0) return 0;
    const measuredCount = filteredLogs.filter((w) => w.measurementType === 'Measured').length;
    return (measuredCount / filteredLogs.length) * 100;
  }, [filteredLogs]);

  const byCategoryData = useMemo(() => {
    return WASTE_CATEGORIES.map((cat) => {
      const kg = filteredLogs
        .filter((w) => w.category === cat)
        .reduce((s, w) => s + toKg(w.quantity, w.unit), 0);
      return {
        category: cat.replace(' healthcare waste', '').replace(' waste', ''),
        fullCategory: cat,
        kg: Number(kg.toFixed(1)),
      };
    });
  }, [filteredLogs]);

  const monthlyTrendData = useMemo(() => {
    const byMonth = new Map<string, { month: string; measuredKg: number; estimatedKg: number }>();
    for (const w of filteredLogs) {
      const month = w.dateRecorded.slice(0, 7);
      const cur = byMonth.get(month) ?? { month, measuredKg: 0, estimatedKg: 0 };
      const kg = toKg(w.quantity, w.unit);
      if (w.measurementType === 'Measured') cur.measuredKg += kg;
      else cur.estimatedKg += kg;
      byMonth.set(month, cur);
    }
    return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredLogs]);

  const aiInsight = useMemo(() => {
    const wasteForecast = linearRegressionForecast(
      monthlyTrendData.map((month) => month.measuredKg + month.estimatedKg)
    );
    const pharmaKg = filteredLogs
      .filter((log) => log.category === 'Pharmaceutical waste')
      .reduce((sum, log) => sum + toKg(log.quantity, log.unit), 0);
    const currentKg = monthlyTrendData.at(-1)
      ? monthlyTrendData.at(-1)!.measuredKg + monthlyTrendData.at(-1)!.estimatedKg
      : 0;
    const forecasts: MlForecastPoint[] = [{
      label: 'Next-period total waste',
      unit: ' kg',
      forecast: wasteForecast.forecast,
      current: currentKg,
      change: wasteForecast.change,
      confidence: wasteForecast.confidence,
      direction: wasteForecast.direction,
      sufficientData: wasteForecast.sufficientData,
    }, {
      label: 'Pharmaceutical waste',
      unit: ' kg',
      forecast: pharmaKg,
      current: pharmaKg,
      change: 0,
      confidence: measuredSharePct,
      direction: 'stable',
      sufficientData: true,
    }, {
      label: 'Measured waste share',
      unit: '%',
      forecast: measuredSharePct,
      current: measuredSharePct,
      change: 0,
      confidence: measuredSharePct,
      direction: 'stable',
      sufficientData: true,
    }];
    return {
      forecasts,
      summary: wasteForecast.sufficientData
        ? `The linear trend projects ${formatNumber(wasteForecast.forecast, 1)} kg of waste next period. ${
            wasteForecast.direction === 'up'
              ? 'An upward movement warrants waste-segregation review.'
              : 'The projected direction is stable or declining.'
          }`
        : 'More monthly waste observations are needed before a reliable trend forecast.',
    };
  }, [monthlyTrendData, filteredLogs, measuredSharePct]);

  const facilityComparisonData = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of filteredLogs) {
      map.set(w.facility, (map.get(w.facility) ?? 0) + toKg(w.quantity, w.unit));
    }
    return Array.from(map.entries()).map(([fac, kg]) => ({
      facility: fac.replace(' Medical Center', '').replace(' Hospital', '').replace(' Clinic', ''),
      fullFacility: fac,
      kg: Number(kg.toFixed(1)),
    }));
  }, [filteredLogs]);

  const opportunities = useMemo(() => {
    const list: string[] = [];
    const generalKg = filteredLogs
      .filter((w) => w.category === 'General healthcare waste')
      .reduce((s, w) => s + toKg(w.quantity, w.unit), 0);
    const recyclableKg = filteredLogs
      .filter((w) => w.category === 'Recyclable packaging')
      .reduce((s, w) => s + toKg(w.quantity, w.unit), 0);
    const pharmaKg = filteredLogs
      .filter((w) => w.category === 'Pharmaceutical waste')
      .reduce((s, w) => s + toKg(w.quantity, w.unit), 0);

    if (totalKg > 0 && generalKg / totalKg > 0.4) {
      list.push(
        `General healthcare waste accounts for ${formatNumber(
          (generalKg / totalKg) * 100,
          1
        )}% of recorded mass; ward-level packaging separation audits may divert non-clinical paper/plastics into recycling streams.`
      );
    }
    if (pharmaKg > 0) {
      list.push(
        `${formatNumber(
          pharmaKg,
          1
        )} kg of pharmaceutical waste recorded. Linking FEFO (First-Expired, First-Out) dispensing with Module 9 surplus redistribution can help prevent future batch expiry.`
      );
    }
    if (totalKg > 0 && recyclableKg / totalKg < 0.2) {
      list.push(
        `Recyclable packaging represents ${formatNumber(
          (recyclableKg / totalKg) * 100,
          1
        )}% of logged waste. Review clean outer carton segregation in central pharmacies and supply bays.`
      );
    }
    if (measuredSharePct < 75) {
      list.push(
        `Only ${formatNumber(
          measuredSharePct,
          0
        )}% of entries are directly weighed (Measured). Transitioning estimated logs to calibrated weighbridge checks is required before claiming verified reductions.`
      );
    }
    return list;
  }, [filteredLogs, totalKg, measuredSharePct]);

  const handleAddWaste = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Quantity must be greater than zero.');
      return;
    }
    if (!facility.trim() || !disposalMethod.trim() || !dateRecorded) {
      setFormError('Please specify facility, disposal method, and date recorded.');
      return;
    }
    setFormError(null);

    const newRecord: ClinicalWasteRecord = {
      id: `wst-user-${Date.now()}`,
      category,
      quantity: qty,
      unit,
      dateRecorded,
      facility: facility.trim(),
      disposalMethod: disposalMethod.trim(),
      measurementType,
      notes: notes.trim(),
      dataSource: 'user',
    };

    onUpdateOperational({
      ...operational,
      wasteLogs: [newRecord, ...operational.wasteLogs],
    });
    setQuantity('');
    setNotes('');
  };

  const handleDeleteWaste = (id: string) => {
    onUpdateOperational({
      ...operational,
      wasteLogs: operational.wasteLogs.filter((w) => w.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Clinical Waste Intelligence
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Monitor waste streams across general, infectious, sharps, pharmaceutical, and recyclable categories in support of SDG 12.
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
            aria-label="Filter by data source"
          >
            <option value="ALL">All Data Sources</option>
            <option value="demonstration">Demonstration Data</option>
            <option value="user">User-Entered Only</option>
          </select>
        </div>
      </div>

      <AiInsightPanel
        title="Clinical Waste Forecast"
        scopeLabel="Filtered waste records · monthly trend projection"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Monthly measured and estimated waste totals',
          'Pharmaceutical waste proportion',
          'Share of directly measured entries',
        ]}
        recommendedActions={[
          'Review segregation and packaging audits where waste is rising.',
          'Prioritise measured weighbridge data before reporting verified savings.',
          'Coordinate pharmaceutical expiry prevention with inventory and procurement.',
        ]}
        sourceLabel="Source: mixed demonstration and user-entered waste logs."
        limitations={[
          'Litres are treated as an approximate 1 kg/L only in existing app conversions.',
          'Trend projections require enough monthly observations and do not predict disposal incidents.',
        ]}
      />

      {/* Responsible Data Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-950 leading-relaxed">
          <strong>Environmental Reporting Boundary:</strong> Simulated demonstration records and estimated measurements must not be represented as verified environmental impact audits or certified carbon/waste savings. Only direct weighbridge manifests (`Measured`) qualify for regulatory reporting.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Waste Recorded</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatNumber(totalKg, 1)} kg
          </div>
          <div className="text-xs text-slate-500 mt-1">{filteredLogs.length} log entries</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Directly Measured Entries</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {formatNumber(measuredSharePct, 0)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">Measured vs. estimated ratio</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Reduction Opportunities Flagged</div>
          <div className="text-2xl font-semibold text-teal-800 mt-1 tabular-nums">
            {opportunities.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Based on category & measurement mix</div>
        </div>
      </div>

      {/* Record New Waste Entry Form */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Record Clinical Waste Entry (Saved as User-Entered Data)
        </h3>
        {formError && (
          <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800">
            {formError}
          </div>
        )}
        <form onSubmit={handleAddWaste} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as WasteCategory)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {WASTE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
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
                onChange={(e) => setUnit(e.target.value as ClinicalWasteRecord['unit'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="kg">kg</option>
                <option value="tonnes">tonnes</option>
                <option value="litres">litres</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Date Recorded *</label>
            <input
              type="date"
              required
              value={dateRecorded}
              onChange={(e) => setDateRecorded(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Facility *</label>
            <input
              type="text"
              required
              list="waste-fac-list"
              value={facility}
              onChange={(e) => setFacility(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <datalist id="waste-fac-list">
              {facilities.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Disposal Method *</label>
            <input
              type="text"
              required
              value={disposalMethod}
              onChange={(e) => setDisposalMethod(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Basis *</label>
            <select
              value={measurementType}
              onChange={(e) => setMeasurementType(e.target.value as 'Measured' | 'Estimated')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="Measured">Measured (Weighed)</option>
              <option value="Estimated">Estimated</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional manifest reference"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Log Waste Record</span>
            </button>
          </div>
        </form>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Waste by Category (kg)</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategoryData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} angle={-15} textAnchor="end" height={45} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="kg" name="Weight (kg)" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Monthly Waste Trends</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrendData} margin={{ top: 8, right: 12, left: 0, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="measuredKg" name="Measured (kg)" stroke="#0D9488" strokeWidth={2} />
                <Line type="monotone" dataKey="estimatedKg" name="Estimated (kg)" stroke="#D97706" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Facility Comparison (kg)</h3>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={facilityComparisonData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="facility" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="kg" name="Total (kg)" fill="#0D9488" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Waste Reduction Opportunities */}
      {opportunities.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-2">
            Identified Waste Reduction Opportunities
          </h3>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700">
            {opportunities.map((opp, i) => (
              <li key={i}>{opp}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Waste Records Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-4 font-semibold">Date</th>
                <th className="py-2.5 px-3 font-semibold">Category</th>
                <th className="py-2.5 px-3 font-semibold">Facility</th>
                <th className="py-2.5 px-3 font-semibold text-right">Quantity</th>
                <th className="py-2.5 px-3 font-semibold">Disposal Method</th>
                <th className="py-2.5 px-3 font-semibold">Measurement</th>
                <th className="py-2.5 px-3 font-semibold">Source</th>
                <th className="py-2.5 px-4 font-semibold text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {filteredLogs.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono whitespace-nowrap">{w.dateRecorded}</td>
                  <td className="py-2.5 px-3 font-medium text-slate-900">{w.category}</td>
                  <td className="py-2.5 px-3 text-slate-700">{w.facility}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {w.quantity.toLocaleString()} {w.unit}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{w.disposalMethod}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <SemanticStatusText
                      tone={w.measurementType === 'Measured' ? 'nominal' : 'warning'}
                      label={w.measurementType}
                    />
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <DataSourceTag source={w.dataSource} />
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteWaste(w.id)}
                      className="p-1 text-red-600 hover:bg-red-50 rounded"
                      aria-label="Delete waste log"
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
