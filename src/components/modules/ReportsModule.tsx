import React, { useMemo, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import {
  OperationalDataState,
  OrganiserDatasetState,
  PandemicPhase,
} from '../../types/nexora';
import {
  computeSummaryStats,
  exportRowsToCsv,
  formatCurrency,
  formatNumber,
} from '../../utils/statistics';
import { DataSourceTag } from '../SourceLabel';

interface Props {
  organiserDataset: OrganiserDatasetState | null;
  operational: OperationalDataState;
}

export const ReportsModule: React.FC<Props> = ({
  organiserDataset,
  operational,
}) => {
  // Section A Filters
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [phaseFilter, setPhaseFilter] = useState<'ALL' | PandemicPhase>('ALL');

  // Section B Filters
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [periodStart, setPeriodStart] = useState('2026-01');
  const [periodEnd, setPeriodEnd] = useState('2026-12');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'demonstration' | 'user'>('ALL');

  const countries = useMemo(() => {
    if (!organiserDataset) return [];
    return Array.from(new Set(organiserDataset.records.map((r) => r.countryName))).sort();
  }, [organiserDataset]);

  const facilities = useMemo(() => {
    const set = new Set<string>();
    operational.medicines.forEach((m) => set.add(m.facility));
    operational.wasteLogs.forEach((w) => set.add(w.facility));
    operational.utilityLogs.forEach((u) => set.add(u.facility));
    return Array.from(set).sort();
  }, [operational]);

  const filteredHealthRecords = useMemo(() => {
    if (!organiserDataset) return [];
    return organiserDataset.records.filter((r) => {
      if (countryFilter !== 'ALL' && r.countryName !== countryFilter) return false;
      if (phaseFilter !== 'ALL' && r.pandemicPhase !== phaseFilter) return false;
      return true;
    });
  }, [organiserDataset, countryFilter, phaseFilter]);

  const healthSummary = useMemo(() => {
    return {
      icu: computeSummaryStats(filteredHealthRecords.map((r) => r.icuOccupancyPct)),
      ed: computeSummaryStats(filteredHealthRecords.map((r) => r.ed4hrPerformancePct)),
      wait: computeSummaryStats(filteredHealthRecords.map((r) => r.electiveWaitDays)),
      alos: computeSummaryStats(filteredHealthRecords.map((r) => r.avgLengthOfStayDays)),
      spend: computeSummaryStats(filteredHealthRecords.map((r) => r.spendingPerCapita)),
    };
  }, [filteredHealthRecords]);

  const filteredMedicines = useMemo(() => {
    return operational.medicines.filter((m) => {
      if (facilityFilter !== 'ALL' && m.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && m.dataSource !== sourceFilter) return false;
      return true;
    });
  }, [operational.medicines, facilityFilter, sourceFilter]);

  const filteredWaste = useMemo(() => {
    return operational.wasteLogs.filter((w) => {
      if (facilityFilter !== 'ALL' && w.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && w.dataSource !== sourceFilter) return false;
      const ym = w.dateRecorded.slice(0, 7);
      if (periodStart && ym < periodStart) return false;
      if (periodEnd && ym > periodEnd) return false;
      return true;
    });
  }, [operational.wasteLogs, facilityFilter, sourceFilter, periodStart, periodEnd]);

  const filteredUtilities = useMemo(() => {
    return operational.utilityLogs.filter((u) => {
      if (facilityFilter !== 'ALL' && u.facility !== facilityFilter) return false;
      if (sourceFilter !== 'ALL' && u.dataSource !== sourceFilter) return false;
      if (periodStart && u.reportingPeriod < periodStart) return false;
      if (periodEnd && u.reportingPeriod > periodEnd) return false;
      return true;
    });
  }, [operational.utilityLogs, facilityFilter, sourceFilter, periodStart, periodEnd]);

  const handleExportSectionACsv = () => {
    if (!organiserDataset || filteredHealthRecords.length === 0) return;
    exportRowsToCsv(
      `nexora_health_system_report_${countryFilter.toLowerCase().replace(/\s+/g, '_')}.csv`,
      [
        'Data_Source_Origin',
        'Country',
        'ISO_Code',
        'Region',
        'Period',
        'Pandemic_Phase',
        'Spending_Per_Capita_USD',
        'Beds_Per_1000',
        'ICU_Occupancy_Pct',
        'ED_4Hr_Performance_Pct',
        'Elective_Wait_Days',
        'Avg_Length_Of_Stay_Days',
        'Doctors_Per_1000',
        'Nurses_Per_1000',
        'Vacancy_Rate_Pct',
        'Burnout_Index',
      ],
      filteredHealthRecords.map((r) => [
        organiserDataset.origin === 'organiser'
          ? 'Organiser CSV Dataset'
          : organiserDataset.origin === 'bundled_synthetic'
            ? 'Built-in Synthetic Dataset'
            : organiserDataset.origin === 'mixed'
              ? 'Mixed CSV + Synthetic Dataset'
              : 'Synthetic Practice Preview',
        r.countryName,
        r.isoCode,
        r.region,
        r.periodLabel,
        r.pandemicPhase,
        r.spendingPerCapita,
        r.bedsPer1000,
        r.icuOccupancyPct,
        r.ed4hrPerformancePct,
        r.electiveWaitDays,
        r.avgLengthOfStayDays,
        r.doctorsPer1000,
        r.nursesPer1000,
        r.vacancyRatePct,
        r.burnoutIndex,
      ])
    );
  };

  const handleExportMedicineCsv = () => {
    exportRowsToCsv(
      'nexora_medicine_inventory_report.csv',
      [
        'Data_Source',
        'Facility',
        'Medicine_Name',
        'Category',
        'Batch_Number',
        'Available_Quantity',
        'Min_Stock_Level',
        'Unit',
        'Expiry_Date',
        'Storage_Location',
        'Supplier',
      ],
      filteredMedicines.map((m) => [
        m.dataSource === 'demonstration' ? 'DEMONSTRATION DATA' : 'USER-ENTERED',
        m.facility,
        m.name,
        m.category,
        m.batchNumber,
        m.availableQuantity,
        m.minStockLevel,
        m.unit,
        m.expiryDate,
        m.storageLocation,
        m.supplier,
      ])
    );
  };

  const handleExportWasteCsv = () => {
    exportRowsToCsv(
      'nexora_clinical_waste_report.csv',
      [
        'Data_Source',
        'Date_Recorded',
        'Facility',
        'Waste_Category',
        'Quantity',
        'Unit',
        'Disposal_Method',
        'Measurement_Basis',
        'Notes',
      ],
      filteredWaste.map((w) => [
        w.dataSource === 'demonstration' ? 'DEMONSTRATION DATA' : 'USER-ENTERED',
        w.dateRecorded,
        w.facility,
        w.category,
        w.quantity,
        w.unit,
        w.disposalMethod,
        w.measurementType,
        w.notes,
      ])
    );
  };

  const handleExportUtilityCsv = () => {
    exportRowsToCsv(
      'nexora_water_energy_report.csv',
      [
        'Data_Source',
        'Reporting_Period',
        'Facility',
        'Resource_Type',
        'Quantity',
        'Unit',
        'Measurement_Basis',
        'Notes',
      ],
      filteredUtilities.map((u) => [
        u.dataSource === 'demonstration' ? 'DEMONSTRATION DATA' : 'USER-ENTERED',
        u.reportingPeriod,
        u.facility,
        u.resourceType,
        u.quantity,
        u.unit,
        u.measurementType,
        u.notes,
      ])
    );
  };

  const handleDownloadAnalyticalBrief = () => {
    const wasteTotalKg = filteredWaste.reduce(
      (s, w) => s + (w.unit === 'tonnes' ? w.quantity * 1000 : w.quantity),
      0
    );
    const elecTotalKwh = filteredUtilities
      .filter((u) => u.resourceType === 'Electricity')
      .reduce((s, u) => s + (u.unit === 'MWh' ? u.quantity * 1000 : u.quantity), 0);
    const waterTotalM3 = filteredUtilities
      .filter((u) => u.resourceType === 'Water')
      .reduce((s, u) => s + (u.unit === 'litres' ? u.quantity / 1000 : u.quantity), 0);

    const lines = [
      'NEXORA — ANALYTICAL SUMMARY REPORT',
      'Tagline: Understanding Health Systems. Optimising Resources. Reducing Waste.',
      `Generated: ${new Date().toISOString()}`,
      '',
      '====================================================================',
      'SECTION A: MACRO HEALTH SYSTEM INTELLIGENCE (COUNTRY LEVEL)',
      `Data Source: ${
        organiserDataset
          ? organiserDataset.origin === 'organiser'
            ? 'Supplied Organiser CSV Datasets'
            : organiserDataset.origin === 'bundled_synthetic'
              ? 'Built-in Synthetic Dataset (Not Real-World Evidence)'
              : organiserDataset.origin === 'mixed'
                ? 'Mixed uploaded CSV and built-in synthetic data'
                : 'Synthetic Practice CSV Preview (Not Organiser CSV)'
          : 'No CSV Dataset Loaded'
      }`,
      `Applied Filters: Country = ${countryFilter} | Phase = ${phaseFilter}`,
      `Matched Records: ${filteredHealthRecords.length}`,
      ...(filteredHealthRecords.length > 0
        ? [
            `- Mean ICU Occupancy: ${formatNumber(healthSummary.icu.mean, 1)}% (n=${healthSummary.icu.count})`,
            `- Mean ED 4-Hour Performance: ${formatNumber(healthSummary.ed.mean, 1)}% (n=${healthSummary.ed.count})`,
            `- Mean Elective Waiting Time: ${formatNumber(healthSummary.wait.mean, 1)} days (n=${healthSummary.wait.count})`,
            `- Mean Average Length of Stay: ${formatNumber(healthSummary.alos.mean, 2)} days (n=${healthSummary.alos.count})`,
            `- Mean Spending per Capita: ${formatCurrency(healthSummary.spend.mean, 0)} (n=${healthSummary.spend.count})`,
          ]
        : ['- No Section A observations available. Import a complete dataset in Settings.']),
      '',
      '====================================================================',
      'SECTION B: HOSPITAL RESOURCE INTELLIGENCE (FACILITY LEVEL)',
      `Data Source Scope: ${
        sourceFilter === 'ALL'
          ? 'Simulated Demonstration Data + User-Entered Records (tagged per row)'
          : sourceFilter === 'demonstration'
          ? 'Simulated Demonstration Data Only'
          : 'User-Entered Records Only'
      }`,
      `Applied Filters: Facility = ${facilityFilter} | Reporting Period = ${periodStart} to ${periodEnd}`,
      `- Filtered Medicine Batches: ${filteredMedicines.length}`,
      `- Filtered Clinical Waste Total: ${formatNumber(wasteTotalKg, 1)} kg across ${filteredWaste.length} entries`,
      `- Filtered Electricity Consumption: ${formatNumber(elecTotalKwh, 0)} kWh`,
      `- Filtered Water Consumption: ${formatNumber(waterTotalM3, 1)} m³`,
      '',
      'METHODOLOGICAL & GOVERNANCE NOTICE:',
      '- Country-level macro figures and facility-level operational records are reported separately.',
      '- Simulated demonstration records and estimated utility/waste logs do not constitute verified environmental impact savings.',
      '- Correlation statistics do not imply causation; procurement and transfer actions require human approval.',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nexora_analytical_summary_report.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Analytical Reporting & CSV Data Export
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Generate filtered analytical summaries and export structured CSV datasets with explicit data-source provenance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={handleDownloadAnalyticalBrief}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download Summary Report</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print View</span>
          </button>
        </div>
      </div>

      {/* SECTION A REPORT */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-3">
              <h3 className="text-base font-semibold text-slate-900">
                Report 1 · Macro Health System Summary (Section A)
              </h3>
              {organiserDataset && <DataSourceTag source={organiserDataset.origin} />}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Data Source Description: {organiserDataset?.origin === 'bundled_synthetic'
                ? 'Uses the built-in synthetic dataset; these figures are not real-world evidence.'
                : organiserDataset?.origin === 'mixed'
                  ? 'Combines uploaded CSV tables with bundled synthetic tables; interpret the provenance of each table carefully.'
                  : organiserDataset
                    ? 'Derived from the currently loaded multi-country CSV dataset.'
                    : 'No country dataset is currently loaded.'}
            </p>
          </div>
          <button
            type="button"
            disabled={!organiserDataset || filteredHealthRecords.length === 0}
            onClick={handleExportSectionACsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-40 whitespace-nowrap shrink-0 no-print"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Section A CSV ({filteredHealthRecords.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-3 no-print">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Filter by Country</label>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Filter by Pandemic Period</label>
            <select
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value as typeof phaseFilter)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Periods</option>
              <option value="Pre-pandemic">Pre-pandemic (2018 Q1–2020 Q1)</option>
              <option value="Acute pandemic">Acute pandemic (2020 Q2–2021 Q3)</option>
              <option value="Recovery">Recovery (2021 Q4–2022 Q4)</option>
              <option value="Post-pandemic">Post-pandemic (2023 Q1–2024 Q4)</option>
            </select>
          </div>
        </div>

        {filteredHealthRecords.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 tabular-nums">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs text-slate-500">Mean ICU Occupancy</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">
                {formatNumber(healthSummary.icu.mean, 1)}%
              </div>
              <div className="text-[11px] text-slate-500">n = {healthSummary.icu.count}</div>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs text-slate-500">Mean ED 4-Hr Perf.</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">
                {formatNumber(healthSummary.ed.mean, 1)}%
              </div>
              <div className="text-[11px] text-slate-500">n = {healthSummary.ed.count}</div>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs text-slate-500">Mean Elective Wait</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">
                {formatNumber(healthSummary.wait.mean, 0)} days
              </div>
              <div className="text-[11px] text-slate-500">n = {healthSummary.wait.count}</div>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs text-slate-500">Mean Length of Stay</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">
                {formatNumber(healthSummary.alos.mean, 2)} days
              </div>
              <div className="text-[11px] text-slate-500">n = {healthSummary.alos.count}</div>
            </div>
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
              <div className="text-xs text-slate-500">Mean Spend/Capita</div>
              <div className="text-lg font-semibold text-slate-900 mt-1">
                {formatCurrency(healthSummary.spend.mean, 0)}
              </div>
              <div className="text-[11px] text-slate-500">n = {healthSummary.spend.count}</div>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded text-xs text-slate-600">
            No dataset records match the current filter (or no CSV dataset has been uploaded yet).
          </div>
        )}
      </div>

      {/* SECTION B REPORT */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="pb-4 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-semibold text-slate-900">
              Report 2 · Facility Operational Resource Summary (Section B)
            </h3>
            <DataSourceTag source="demonstration" />
            <DataSourceTag source="user" />
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Data Source Description: Combines pre-loaded simulated demonstration records (tagged `DEMONSTRATION DATA`) and facility records created by users (tagged `USER-ENTERED`). Filter by source below to isolate user-entered operational data.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 no-print">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Filter by Facility</label>
            <select
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Facilities</option>
              {facilities.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Period Start</label>
            <input
              type="month"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Period End</label>
            <input
              type="month"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Data Source</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Sources (Tagged)</option>
              <option value="demonstration">Demonstration Data Only</option>
              <option value="user">User-Entered Only</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 border border-slate-200 rounded-md flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">Medicine Inventory Records</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredMedicines.length} batches
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportMedicineCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md no-print"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Inventory CSV</span>
            </button>
          </div>

          <div className="p-4 border border-slate-200 rounded-md flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">Clinical Waste Logs (Period)</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredWaste.length} entries
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportWasteCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md no-print"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Waste CSV</span>
            </button>
          </div>

          <div className="p-4 border border-slate-200 rounded-md flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500">Water & Energy Logs (Period)</div>
              <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
                {filteredUtilities.length} entries
              </div>
            </div>
            <button
              type="button"
              onClick={handleExportUtilityCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md no-print"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Utilities CSV</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
