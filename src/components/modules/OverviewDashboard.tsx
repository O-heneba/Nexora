import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, FlaskConical, Upload } from 'lucide-react';
import {
  ModuleId,
  OperationalDataState,
  OrganiserDatasetState,
} from '../../types/nexora';
import { formatNumber } from '../../utils/statistics';
import { evaluateMedicineStatus } from './MedicineInventory';
import { DataSourceTag, SemanticStatusText } from '../SourceLabel';
import { AiInsightPanel } from '../AiInsightPanel';
import { linearRegressionForecast, MlForecastPoint } from '../../utils/mlForecast';
import { useResearchModelResults } from '../../hooks/useResearchModelResults';

interface Props {
  organiserDataset: OrganiserDatasetState | null;
  operational: OperationalDataState;
  onNavigate: (id: ModuleId) => void;
}

export const OverviewDashboard: React.FC<Props> = ({
  organiserDataset,
  operational,
  onNavigate,
}) => {
  const { results: researchResults, error: researchError } = useResearchModelResults();

  // Section A KPIs are derived only from the loaded country-level dataset.
  const sectionAStats = useMemo(() => {
    if (!organiserDataset || organiserDataset.records.length === 0) {
      return null;
    }
    const records = organiserDataset.records;
    const countries = Array.from(new Set(records.map((r) => r.countryName)));
    const icuVals = records
      .map((r) => r.icuOccupancyPct)
      .filter((v): v is number => v !== null);
    const avgIcu = icuVals.length
      ? icuVals.reduce((a, b) => a + b, 0) / icuVals.length
      : null;
    const edVals = records
      .map((r) => r.ed4hrPerformancePct)
      .filter((v): v is number => v !== null);
    const avgEd = edVals.length
      ? edVals.reduce((a, b) => a + b, 0) / edVals.length
      : null;

    // Country latest ICU for chart
    const latestByCountry = new Map<string, { country: string; icu: number | null; sort: number }>();
    for (const r of records) {
      const prev = latestByCountry.get(r.countryName);
      if (!prev || r.sortOrder >= prev.sort) {
        latestByCountry.set(r.countryName, {
          country: r.countryName,
          icu: r.icuOccupancyPct,
          sort: r.sortOrder,
        });
      }
    }

    return {
      countryCount: countries.length,
      recordCount: records.length,
      avgIcu,
      avgEd,
      chartData: Array.from(latestByCountry.values())
        .filter((d) => d.icu !== null)
        .slice(0, 8),
    };
  }, [organiserDataset]);

  // Section B KPIs (strictly facility-level operational records)
  const sectionBStats = useMemo(() => {
    const facilitySet = new Set<string>();
    operational.medicines.forEach((m) => facilitySet.add(m.facility));
    operational.wasteLogs.forEach((w) => facilitySet.add(w.facility));
    operational.utilityLogs.forEach((u) => facilitySet.add(u.facility));
    operational.coordinationListings.forEach((c) => facilitySet.add(c.facilityName));

    let lowStockCount = 0;
    let expiringSoonCount = 0;
    for (const m of operational.medicines) {
      const st = evaluateMedicineStatus(m);
      if (st.isLowStock) lowStockCount++;
      if (st.isExpiringSoon) expiringSoonCount++;
    }

    const totalWasteKg = operational.wasteLogs.reduce(
      (s, w) => s + (w.unit === 'tonnes' ? w.quantity * 1000 : w.quantity),
      0
    );

    const totalElectricityKwh = operational.utilityLogs
      .filter((u) => u.resourceType === 'Electricity')
      .reduce((s, u) => s + (u.unit === 'MWh' ? u.quantity * 1000 : u.quantity), 0);

    const totalWaterM3 = operational.utilityLogs
      .filter((u) => u.resourceType === 'Water')
      .reduce((s, u) => s + (u.unit === 'litres' ? u.quantity / 1000 : u.quantity), 0);

    const pendingCoordinationRequests = operational.transferRequests.filter(
      (t) => t.approvalStatus === 'Awaiting Human Approval'
    ).length;

    const demoMedCount = operational.medicines.filter((m) => m.dataSource === 'demonstration').length;
    const userMedCount = operational.medicines.filter((m) => m.dataSource === 'user').length;

    const wasteByCat = new Map<string, number>();
    for (const w of operational.wasteLogs) {
      const label = w.category.replace(' healthcare waste', '').replace(' waste', '');
      const kg = w.unit === 'tonnes' ? w.quantity * 1000 : w.quantity;
      wasteByCat.set(label, (wasteByCat.get(label) ?? 0) + kg);
    }
    const wasteChartData = Array.from(wasteByCat.entries()).map(([category, kg]) => ({
      category,
      kg: Number(kg.toFixed(1)),
    }));

    return {
      facilitiesRepresented: facilitySet.size,
      totalMedicines: operational.medicines.length,
      lowStockCount,
      expiringSoonCount,
      totalWasteKg,
      totalElectricityKwh,
      totalWaterM3,
      pendingCoordinationRequests,
      demoMedCount,
      userMedCount,
      wasteChartData,
    };
  }, [operational]);

  const aiInsight = useMemo(() => {
    const periodValues = new Map<string, {
      sort: number;
      icu: number[];
      ed: number[];
      waste: number[];
    }>();

    organiserDataset?.records.forEach((record) => {
      const period = periodValues.get(record.periodLabel) ?? {
        sort: record.sortOrder,
        icu: [],
        ed: [],
        waste: [],
      };
      if (record.icuOccupancyPct !== null) period.icu.push(record.icuOccupancyPct);
      if (record.ed4hrPerformancePct !== null) period.ed.push(record.ed4hrPerformancePct);
      periodValues.set(record.periodLabel, period);
    });

    const periods = Array.from(periodValues.entries())
      .sort(([, a], [, b]) => a.sort - b.sort);
    const mean = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
    const icu = linearRegressionForecast(periods.map(([, period]) => mean(period.icu)));
    const ed = linearRegressionForecast(periods.map(([, period]) => mean(period.ed)));
    const wasteKg = operational.wasteLogs.reduce(
      (sum, record) => sum + (record.unit === 'tonnes' ? record.quantity * 1000 : record.quantity),
      0
    );
    const forecasts: MlForecastPoint[] = [{
      label: 'Macro ICU occupancy',
      unit: '%',
      forecast: icu.forecast,
      current: periods.at(-1) ? mean(periods.at(-1)![1].icu) ?? 0 : 0,
      change: icu.change,
      confidence: icu.confidence,
      direction: icu.direction,
      sufficientData: icu.sufficientData,
    }, {
      label: 'Macro ED performance',
      unit: '%',
      forecast: ed.forecast,
      current: periods.at(-1) ? mean(periods.at(-1)![1].ed) ?? 0 : 0,
      change: ed.change,
      confidence: ed.confidence,
      direction: ed.direction,
      sufficientData: ed.sufficientData,
    }, {
      label: 'Recorded facility waste',
      unit: ' kg',
      forecast: wasteKg,
      current: wasteKg,
      change: 0,
      confidence: operational.wasteLogs.length >= 5 ? 70 : 30,
      direction: 'stable',
      sufficientData: true,
    }];

    const riskCount =
      sectionBStats.lowStockCount +
      sectionBStats.expiringSoonCount +
      sectionBStats.pendingCoordinationRequests;
    return {
      forecasts,
      summary: riskCount > 0
        ? `The executive view identifies ${sectionBStats.lowStockCount} low-stock alert(s), ${sectionBStats.expiringSoonCount} near-expiry batch(es), and ${sectionBStats.pendingCoordinationRequests} transfer request(s) awaiting approval. Review operational risks separately from macro capacity trends.`
        : 'No immediate inventory or transfer alert is visible in the operational summary. Continue monitoring macro capacity and facility resource trends.',
    };
  }, [organiserDataset, operational, sectionBStats.lowStockCount, sectionBStats.expiringSoonCount, sectionBStats.pendingCoordinationRequests, sectionBStats.totalWasteKg]);

  return (
    <div className="space-y-8">
      {/* Executive Intro & Level-of-Analysis Separation Notice */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              NEXORA Executive Intelligence Overview
            </h2>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">
              Macro country-level health system analytics (Section A) and facility-level operational resource records (Section B) are maintained in separate analytical layers and never mixed into combined averages.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Manage CSV Imports</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <span>Open Reports</span>
            </button>
          </div>
        </div>
      </div>

      <AiInsightPanel
        title="Executive AI & ML Overview"
        scopeLabel="Macro health trends plus facility operational risk · separate analytical layers"
        forecasts={aiInsight.forecasts}
        summary={aiInsight.summary}
        factors={[
          'Latest country-level ICU and ED indicator trajectories',
          'Facility inventory, expiry, waste, and pending-transfer counts',
          'Explicit separation of synthetic, demonstration, and user-entered data',
        ]}
        recommendedActions={[
          'Open the relevant module for country or facility-level evidence.',
          'Validate operational risks against source records before acting.',
          'Keep procurement and transfer decisions under human approval.',
        ]}
        sourceLabel="Source: mixed macro health data and Section B operational records."
        limitations={[
          'Macro and facility metrics are deliberately not combined into one average.',
          'Linear trends do not capture sudden shocks, seasonality, or clinical causation.',
        ]}
      />

      <section className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-900">
                Research &amp; Model Lab Snapshot
              </h3>
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                Exploratory
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Saved notebook results, separate from live application data and forecasts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('research-model-lab')}
            className="inline-flex items-center gap-1 self-start text-xs font-medium text-teal-700 hover:text-teal-900 sm:self-center"
          >
            View full lab
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {researchError ? (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {researchError}
          </p>
        ) : researchResults ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-md bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Systems evaluated</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                {researchResults.dataset.totalSystems}
              </p>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Notebook test accuracy</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                {researchResults.evaluation.accuracyPct.toFixed(2)}%
              </p>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <p className="text-xs text-slate-500">High-strain recall</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-amber-700">
                {researchResults.evaluation.highStrainRecallPct}%
              </p>
            </div>
            <div className="rounded-md bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Model</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {researchResults.model.algorithm.replace('Classifier', '')} ·{' '}
                {researchResults.model.trees} trees
              </p>
            </div>
          </div>
        ) : (
          <p role="status" className="mt-4 text-sm text-slate-500">
            Loading saved research results…
          </p>
        )}

        <p className="mt-3 text-xs leading-5 text-amber-800">
          Snapshot only: the label was derived from the same five inputs, so these results do not demonstrate future prediction.
        </p>
      </section>

      {/* SECTION A SUMMARY */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Section A · Macro Health System Intelligence (Country Level)
            </h3>
            <p className="text-xs text-slate-500">
              {organiserDataset?.origin === 'bundled_synthetic'
                ? 'Source: Built-in synthetic dataset; not real-world evidence.'
                : organiserDataset?.origin === 'mixed'
                  ? 'Source: Mixed uploaded CSV and bundled synthetic data.'
                : organiserDataset?.origin === 'synthetic_preview'
                  ? 'Source: Synthetic practice dataset; not real-world evidence.'
                  : 'Source: Supplied CSV datasets.'}
            </p>
          </div>
          {organiserDataset && <DataSourceTag source={organiserDataset.origin} />}
        </div>

        {sectionAStats ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Countries Analysed</div>
                <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {sectionAStats.countryCount}
                </div>
                <div className="text-xs text-slate-500 mt-1 tabular-nums">
                  {sectionAStats.recordCount.toLocaleString()} joined rows
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500">Mean ICU Occupancy</div>
                <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                  {sectionAStats.avgIcu !== null
                    ? `${formatNumber(sectionAStats.avgIcu, 1)}%`
                    : '—'}
                </div>
                <div className="text-xs text-slate-500 mt-1">Across dataset observations</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4 col-span-2 flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500">Mean ED 4-Hour Performance</div>
                  <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                    {sectionAStats.avgEd !== null
                      ? `${formatNumber(sectionAStats.avgEd, 1)}%`
                      : '—'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('global-health')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
                >
                  <span>Explore Section A</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-slate-900">
                  Latest ICU Occupancy by Country (%)
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigate('capacity-strain')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-900"
                >
                  Open Strain Monitor
                </button>
              </div>
              <div className="h-48 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sectionAStats.chartData} margin={{ top: 6, right: 12, left: 0, bottom: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="country" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                    <Tooltip />
                    <Bar dataKey="icu" name="ICU Occupancy (%)" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                No country dataset is currently available
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Import the five CSV tables to activate country-level dashboards.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('global-health')}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap shrink-0"
            >
              Import CSV Dataset
            </button>
          </div>
        )}
      </section>

      {/* SECTION B SUMMARY */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Section B · Hospital Resource Intelligence (Facility Level)
            </h3>
            <p className="text-xs text-slate-500">
              Source: Simulated Demonstration Data ({sectionBStats.demoMedCount} medicine batches) + User-Entered Operational Records ({sectionBStats.userMedCount} medicine batches)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <DataSourceTag source="demonstration" />
            <DataSourceTag source="user" />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">Facilities Represented</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {sectionBStats.facilitiesRepresented}
            </div>
            <div className="text-xs text-slate-500 mt-1">Active operational sites</div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('medicine-inventory')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-teal-600 transition-colors"
          >
            <div className="text-xs text-slate-500">Total Medicines Recorded</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {sectionBStats.totalMedicines}
            </div>
            <div className="text-xs text-teal-700 mt-1 font-medium">View inventory →</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('medicine-inventory')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-red-400 transition-colors"
          >
            <div className="text-xs text-slate-500">Low-Stock Alerts</div>
            <div className="text-2xl font-semibold text-red-700 mt-1 tabular-nums">
              {sectionBStats.lowStockCount}
            </div>
            <div className="text-xs text-slate-600 mt-1">At or below min level</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('medicine-inventory')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-amber-400 transition-colors"
          >
            <div className="text-xs text-slate-500">Approaching Expiry (≤ 60d)</div>
            <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
              {sectionBStats.expiringSoonCount}
            </div>
            <div className="text-xs text-slate-600 mt-1">Prioritise rotation/transfer</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('clinical-waste')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-teal-600 transition-colors"
          >
            <div className="text-xs text-slate-500">Total Clinical Waste</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatNumber(sectionBStats.totalWasteKg, 0)} kg
            </div>
            <div className="text-xs text-slate-500 mt-1">Measured + estimated logs</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('water-energy')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-teal-600 transition-colors"
          >
            <div className="text-xs text-slate-500">Electricity Consumption</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatNumber(sectionBStats.totalElectricityKwh / 1000, 1)} MWh
            </div>
            <div className="text-xs text-slate-500 mt-1">
              ({formatNumber(sectionBStats.totalElectricityKwh, 0)} kWh)
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('water-energy')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-teal-600 transition-colors"
          >
            <div className="text-xs text-slate-500">Water Consumption</div>
            <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
              {formatNumber(sectionBStats.totalWaterM3, 0)} m³
            </div>
            <div className="text-xs text-slate-500 mt-1">Across logged periods</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('resource-coordination')}
            className="bg-white border border-slate-200 rounded-lg p-4 text-left hover:border-teal-600 transition-colors"
          >
            <div className="text-xs text-slate-500">Pending Coordination Requests</div>
            <div className="text-2xl font-semibold text-amber-700 mt-1 tabular-nums">
              {sectionBStats.pendingCoordinationRequests}
            </div>
            <div className="text-xs text-slate-600 mt-1">Awaiting human approval</div>
          </button>
        </div>

        {/* Facility Waste Chart & Recent Activity */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Facility Clinical Waste Breakdown (kg)
              </h4>
              <button
                type="button"
                onClick={() => onNavigate('clinical-waste')}
                className="text-xs font-medium text-teal-700 hover:text-teal-900"
              >
                Manage Waste Logs
              </button>
            </div>
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sectionBStats.wasteChartData} margin={{ top: 8, right: 12, left: 0, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="kg" name="Recorded Waste (kg)" fill="#0D9488" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Recent Operational Activity
              </h4>
              <button
                type="button"
                onClick={() => onNavigate('procurement')}
                className="text-xs font-medium text-teal-700 hover:text-teal-900"
              >
                Review Procurement
              </button>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {operational.transactions.slice(0, 4).map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      {tx.type === 'received' ? 'Received' : 'Issued'} {tx.quantity} · {tx.medicineName}
                    </div>
                    <div className="text-slate-500 mt-0.5 truncate">
                      {tx.facility} · {tx.date}
                    </div>
                  </div>
                  <DataSourceTag source={tx.dataSource} />
                </div>
              ))}
              {operational.transferRequests.slice(0, 2).map((trf) => (
                <div key={trf.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      Transfer: {trf.resourceName} ({trf.fromFacility} → {trf.toFacility})
                    </div>
                    <div className="mt-0.5">
                      <SemanticStatusText
                        tone={trf.approvalStatus === 'Awaiting Human Approval' ? 'warning' : 'nominal'}
                        label={trf.approvalStatus}
                      />
                    </div>
                  </div>
                  <DataSourceTag source={trf.dataSource} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
