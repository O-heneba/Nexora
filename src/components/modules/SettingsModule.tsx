import React, { useState } from 'react';
import { Database, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import { OperationalDataState, OrganiserDatasetState } from '../../types/nexora';
import { CsvImporterPanel } from '../CsvImporterPanel';

interface Props {
  organiserDataset: OrganiserDatasetState | null;
  onDatasetUpdate: (next: OrganiserDatasetState) => void;
  onDatasetClear: () => void;
  openImportMenuRequest: number;
  operational: OperationalDataState;
  onResetDemonstrationData: () => void;
  onClearDemonstrationData: () => void;
  onClearUserData: () => void;
}

export const SettingsModule: React.FC<Props> = ({
  organiserDataset,
  onDatasetUpdate,
  onDatasetClear,
  openImportMenuRequest,
  operational,
  onResetDemonstrationData,
  onClearDemonstrationData,
  onClearUserData,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  const demoCount =
    operational.medicines.filter((m) => m.dataSource === 'demonstration').length +
    operational.wasteLogs.filter((w) => w.dataSource === 'demonstration').length +
    operational.utilityLogs.filter((u) => u.dataSource === 'demonstration').length +
    operational.coordinationListings.filter((c) => c.dataSource === 'demonstration').length;

  const userCount =
    operational.medicines.filter((m) => m.dataSource === 'user').length +
    operational.transactions.filter((t) => t.dataSource === 'user').length +
    operational.procurements.filter((p) => p.dataSource === 'user').length +
    operational.wasteLogs.filter((w) => w.dataSource === 'user').length +
    operational.utilityLogs.filter((u) => u.dataSource === 'user').length +
    operational.coordinationListings.filter((c) => c.dataSource === 'user').length +
    operational.transferRequests.filter((t) => t.dataSource === 'user').length;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          Settings, Data Management & Governance
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          A bundled synthetic health-system dataset powers Section A by default. Section B demonstration data remains separate from user-entered operational records.
        </p>
        <a
          href={`${import.meta.env.BASE_URL}data/base-health-system/DATA_DICTIONARY.md`}
          target="_blank"
          rel="noreferrer"
          className="inline-block mt-2 text-sm font-medium text-teal-700 hover:text-teal-900 underline"
        >
          Review the dataset dictionary and limitations
        </a>
      </div>

      {feedback && (
        <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-teal-900">
          {feedback}
        </div>
      )}

      {/* 1. Organiser CSV Importer */}
      <CsvImporterPanel
        dataset={organiserDataset}
        onDatasetUpdate={onDatasetUpdate}
        onDatasetClear={onDatasetClear}
        openImportMenuRequest={openImportMenuRequest}
      />

      {/* 2. Section B Data Separation Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-700" />
          <h3 className="text-base font-semibold text-slate-900">
            Hospital Operational Data Controls (Section B)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 border border-slate-200 rounded-md flex flex-col justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Simulated Demonstration Data
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Currently holds <strong className="font-mono">{demoCount}</strong> pre-populated records across inventory, waste, utilities, and coordination—each labeled <span className="font-semibold">DEMONSTRATION DATA</span>.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetDemonstrationData();
                  setFeedback('Restored default demonstration records while preserving user-entered records.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Demo Seed</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearDemonstrationData();
                  setFeedback('Removed simulated demonstration records. User-entered records remain intact.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Demo Data</span>
              </button>
            </div>
          </div>

          <div className="p-4 border border-slate-200 rounded-md flex flex-col justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                User-Entered Operational Records
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Currently holds <strong className="font-mono">{userCount}</strong> records created or edited through the interface—each labeled <span className="font-semibold text-teal-800">USER-ENTERED</span>.
              </p>
            </div>
            <div>
              <button
                type="button"
                disabled={userCount === 0}
                onClick={() => {
                  onClearUserData();
                  setFeedback('Cleared all user-entered operational records.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 hover:bg-red-50 rounded-md disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear User-Entered Records</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Persistence & Responsible Data Use Documentation */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          <h3 className="text-base font-semibold text-slate-900">
            Persistence Architecture & Responsible Use Boundaries
          </h3>
        </div>
        <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
          <p>
            <strong>Local Persistence Scope & Limitations:</strong> The built-in synthetic dataset is shipped with the app. Replacement CSV datasets and operational records are persisted locally in your browser via <strong>IndexedDB</strong> (with `localStorage` fallback). User-entered and replacement data survive page reloads within the same browser profile, but are not shared across devices or users until connected to a central hospital or ministry database.
          </p>
          <p>
            <strong>SDG 12 & Clinical Governance:</strong> NEXORA supports Sustainable Development Goal 12 (Responsible Consumption and Production) as an administrative decision-support tool. It does not make clinical decisions, does not automatically approve purchases or stock transfers, does not present correlation as causation, and never represents simulated demonstration figures as verified real-world impact.
          </p>
        </div>
      </div>
    </div>
  );
};
